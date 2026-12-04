import {NextResponse} from "next/server";
import {z} from "zod";
import {Prisma} from "@prisma/client";
import {getCurrentOrganization} from "@/lib/tenant";
import {requirePermission,authzErrorResponse} from "@/lib/authz";
import {prisma} from "@/lib/prisma";
import {MAX_RENTAL_PRICE} from "@/lib/bulkPricing";

const schema=z.object({changes:z.array(z.object({
 id:z.string().min(1).max(120),
 expectedPrice:z.number().finite().min(0).max(MAX_RENTAL_PRICE),
 newPrice:z.number().finite().min(0).max(MAX_RENTAL_PRICE).refine(n=>Math.abs(n*100-Math.round(n*100))<0.00001,"Use no more than two decimal places"),
})).min(1).max(200)}).strict();
class StalePrice extends Error {}
export async function POST(req:Request){
 const org=await getCurrentOrganization();
 if(!org)return NextResponse.json({error:"Sign in to your rental company first."},{status:401});
 let actor;
 try{actor=await requirePermission(org.id,"inventory.manage")}catch(error){return authzErrorResponse(error)}
 const parsed=schema.safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:"Select up to 200 items and enter valid prices."},{status:400});
 const changes=parsed.data.changes;
 if(new Set(changes.map(c=>c.id)).size!==changes.length)return NextResponse.json({error:"Select each item only once."},{status:400});
 try{
  await prisma.$transaction(async tx=>{
   // The expected saved price and tenant ID are part of EVERY write.
   // Any stale or foreign item aborts the entire change set.
   for(const change of changes){
    const result=await tx.item.updateMany({where:{id:change.id,organizationId:org.id,cost:change.expectedPrice},data:{cost:change.newPrice}});
    if(result.count!==1)throw new StalePrice("Inventory changed or an item is unavailable. Reload prices and try again.");
   }
   await tx.auditLog.create({data:{organizationId:org.id,performedBy:actor.id,action:"inventory.bulk_price.updated",details:JSON.stringify(changes)}});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
  return NextResponse.json({updated:changes.length});
 }catch(error){
  if(error instanceof StalePrice||error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2034")return NextResponse.json({error:"Prices changed or one item is no longer available. No changes were saved. Reload and review."},{status:409});
  console.error("Bulk pricing transaction failed",error instanceof Error?error.name:"Unknown error");
  return NextResponse.json({error:"Could not save the prices. No changes were confirmed."},{status:500});
 }
}
