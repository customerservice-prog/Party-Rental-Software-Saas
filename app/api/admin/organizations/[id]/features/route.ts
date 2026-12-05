import {NextResponse} from "next/server";
import {z} from "zod";
import {prisma} from "@/lib/prisma";
import {requirePlatformAdmin} from "@/lib/admin";
import {flagTargets,setDirectTenantGrant,tenantFlagState} from "@/lib/tenantFlagTarget";
type Flag={key:string;label:string;description:string|null;enabledGlobally:boolean;planTiers:unknown;organizationIds:unknown};
const bodySchema=z.object({key:z.string().min(1).max(200),enabled:z.boolean(),expectedDirect:z.boolean()});
export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
 const session=await requirePlatformAdmin("platform"),actor=(session.user as {id:string}).id;
 const {id}=await params;
 const parsed=bodySchema.safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:"Invalid feature assignment."},{status:400});
 const {key,enabled,expectedDirect}=parsed.data;
 const result=await prisma.$transaction(async tx=>{
  const org=await tx.organization.findFirst({where:{id,slug:{not:"_platform_internal"}},select:{id:true,planTier:true}});
  if(!org)return {status:404,error:"Tenant not found."};
  const rows=await tx.$queryRawUnsafe<Flag[]>(`SELECT "key","label","description","enabledGlobally","planTiers","organizationIds" FROM "PlatformFeatureFlag" WHERE "key"=$1 FOR UPDATE`,key);
  const flag=rows[0];if(!flag)return {status:404,error:"Feature flag not found."};
  if(!Array.isArray(flag.organizationIds)||!flag.organizationIds.every(x=>typeof x==="string"))return {status:409,error:"Existing feature targets need review before editing."};
  const before=flagTargets(flag.organizationIds).includes(id);
  if(before!==expectedDirect)return {status:409,error:"Feature access changed. Reload before retrying."};
  const targets=setDirectTenantGrant(flag.organizationIds,id,enabled);
  if(before!==enabled){
   await tx.$executeRawUnsafe(`UPDATE "PlatformFeatureFlag" SET "organizationIds"=$2::jsonb,"updatedAt"=CURRENT_TIMESTAMP WHERE "key"=$1`,key,JSON.stringify(targets));
   await tx.auditLog.create({data:{organizationId:id,performedBy:actor,action:"platform.tenant_feature.updated",details:JSON.stringify({key,before,direct:enabled})}});
  }
  return {status:200,state:tenantFlagState({...flag,organizationIds:targets},id,org.planTier)};
 });
 return NextResponse.json(result.status===200?{success:true,state:result.state}:{error:result.error},{status:result.status});
}
