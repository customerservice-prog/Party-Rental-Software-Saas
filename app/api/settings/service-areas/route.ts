import {NextResponse} from "next/server";
import {getCurrentOrganization} from "@/lib/tenant";
import {requireOwnerSession,authzErrorResponse} from "@/lib/authz";
import {prisma} from "@/lib/prisma";
import {parseDeliveryPolicy} from "@/lib/deliveryZones";
export async function GET(){
 const org=await getCurrentOrganization();if(!org)return NextResponse.json({error:"Sign in to your rental company."},{status:401});
 try{await requireOwnerSession(org.id)}catch(err){return authzErrorResponse(err)}
 return NextResponse.json({policy:parseDeliveryPolicy(org.deliveryPolicy),flatDeliveryFee:org.flatDeliveryFee,revision:org.updatedAt.toISOString()});
}
export async function PUT(req:Request){
 const org=await getCurrentOrganization();if(!org)return NextResponse.json({error:"Sign in first."},{status:401});
 let actor;try{actor=await requireOwnerSession(org.id)}catch(err){return authzErrorResponse(err)}
 const body=await req.json().catch(()=>null);
 const policy=body?.policy&&parseDeliveryPolicy(body.policy),revision=typeof body?.revision==="string"?new Date(body.revision):null;
 if(!policy||!revision||!Number.isFinite(+revision))return NextResponse.json({error:"Review the zone names, ZIP codes, prices and outside-area choice."},{status:400});
 const saved=await prisma.$transaction(async tx=>{
  const changed=await tx.organization.updateMany({where:{id:org.id,updatedAt:revision},data:{deliveryPolicy:policy}});
  if(changed.count!==1)return null;
  await tx.auditLog.create({data:{organizationId:org.id,performedBy:actor.id,action:"delivery.service_areas.updated",details:JSON.stringify({enabled:policy.enabled,zoneCount:policy.zones.length,outside:policy.outside})}});
  return tx.organization.findUnique({where:{id:org.id},select:{deliveryPolicy:true,flatDeliveryFee:true,updatedAt:true}});
 });
 if(!saved)return NextResponse.json({error:"Business settings changed since you opened this page. Reload and review before saving again."},{status:409});
 return NextResponse.json({policy:parseDeliveryPolicy(saved.deliveryPolicy),flatDeliveryFee:saved.flatDeliveryFee,revision:saved.updatedAt.toISOString()});
}
