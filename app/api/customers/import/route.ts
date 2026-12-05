import {NextResponse} from "next/server";
import {createHash} from "node:crypto";
import {Prisma} from "@prisma/client";
import {z} from "zod";
import {getCurrentOrganization} from "@/lib/tenant";
import {requireOwnerSession,authzErrorResponse} from "@/lib/authz";
import {prisma} from "@/lib/prisma";
import {buildImportPlan,MAX_CSV_LENGTH,type ImportPlan} from "@/lib/customerImport";

const schema=z.object({action:z.enum(["preview","import"]),csv:z.string().min(1).max(MAX_CSV_LENGTH),token:z.string().regex(/^[a-f0-9]{64}$/).optional()}).strict();
class Changed extends Error {}
type Db=typeof prisma|Prisma.TransactionClient;
async function planFor(db:Db,organizationId:string,csv:string){
 const first=buildImportPlan(csv,[]);
 const emails=first.rows.flatMap(row=>row.customer?[row.email]:[]);
 if(!emails.length)return first;
 const existing=await db.$queryRaw<{email:string}[]>(Prisma.sql`SELECT "email" FROM "Customer" WHERE "organizationId"=${organizationId} AND LOWER(BTRIM("email")) IN (${Prisma.join(emails)})`);
 return buildImportPlan(csv,existing.map(row=>row.email));
}
function digest(org:string,actor:string,csv:string,plan:ImportPlan){return createHash("sha256").update(JSON.stringify({org,actor,csv,plan})).digest("hex")}
function publicPlan(plan:ImportPlan){return {...plan,rows:plan.rows.map(({customer,...row})=>row)}}
export async function POST(req:Request){
 const org=await getCurrentOrganization();if(!org)return NextResponse.json({error:"Sign in first."},{status:401});
 let actor;try{actor=await requireOwnerSession(org.id)}catch(err){return authzErrorResponse(err)}
 const parsed=schema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return NextResponse.json({error:"Choose a valid CSV and preview it first."},{status:400});
 const {action,csv,token}=parsed.data;
 try{buildImportPlan(csv,[])}catch(err){return NextResponse.json({error:err instanceof Error?err.message:"Invalid CSV."},{status:400})}
 try{
  if(action==="preview"){const plan=await planFor(prisma,org.id,csv);return NextResponse.json({...publicPlan(plan),token:digest(org.id,actor.id,csv,plan)})}
  if(!token)return NextResponse.json({error:"Preview the file before importing."},{status:400});
  const result=await prisma.$transaction(async tx=>{
   await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))',"customer-import:"+org.id);
   const plan=await planFor(tx,org.id,csv);
   if(token!==digest(org.id,actor.id,csv,plan))throw new Changed();
   const data=plan.rows.flatMap(row=>row.customer?[{...row.customer,organizationId:org.id,leadSource:"imported"}]:[]);
   const created=data.length?await tx.customer.createMany({data}):{count:0};
   if(created.count!==plan.ready)throw Error("Unexpected import count");
   if(created.count)await tx.auditLog.create({data:{organizationId:org.id,performedBy:actor.id,action:"customers.csv_import.completed",details:JSON.stringify({created:created.count,duplicates:plan.duplicates,invalid:plan.invalid})}});
   // Contact import never creates orders, payments or marketing consent.
   return {created:created.count,duplicates:plan.duplicates,invalid:plan.invalid};
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,timeout:15000});
  return NextResponse.json(result);
 }catch(err){
  if(err instanceof Changed||err instanceof Prisma.PrismaClientKnownRequestError&&err.code==="P2034")return NextResponse.json({error:"Customer records changed. No import was committed; preview again."},{status:409});
  console.error("Customer import failed",err instanceof Error?err.name:"Unknown");
  return NextResponse.json({error:"Import could not be confirmed. Reload and preview again."},{status:500});
 }
}
