import {NextResponse} from "next/server";
import {z} from "zod";
import {getCurrentOrganization} from "@/lib/tenant";
import {requirePermission,authzErrorResponse} from "@/lib/authz";
import {prisma} from "@/lib/prisma";
import {normalizeMarketingEmail} from "@/lib/marketingAudience";
import {marketingAudiencePreview} from "@/lib/marketingData";

const rules=z.object({leadSource:z.string().trim().max(100).nullable().optional(),excludeUpcoming:z.boolean().default(true),excludedEmails:z.array(z.string().max(254).refine(v=>!!normalizeMarketingEmail(v))).max(1000).default([])});
const draft=rules.extend({id:z.string().min(1).max(120).optional(),name:z.string().trim().min(1).max(120),subject:z.string().trim().min(1).max(200),body:z.string().trim().min(1).max(20000),expectedUpdatedAt:z.string().datetime().optional()});
export async function GET(){
 const org=await getCurrentOrganization();if(!org)return NextResponse.json({error:"Sign in first."},{status:401});
 try{await requirePermission(org.id,"customers.message")}catch(error){return authzErrorResponse(error)}
 const campaigns=await prisma.marketingCampaign.findMany({where:{organizationId:org.id},orderBy:{updatedAt:"desc"},take:100});
 return NextResponse.json({campaigns});
}
export async function POST(req:Request){
 const org=await getCurrentOrganization();if(!org)return NextResponse.json({error:"Sign in first."},{status:401});
 let actor;try{actor=await requirePermission(org.id,"customers.message")}catch(error){return authzErrorResponse(error)}
 const body=await req.json().catch(()=>null);
 if(body?.action==="preview"){
  const parsed=rules.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Review audience settings and exclusion emails."},{status:400});
  return NextResponse.json(await marketingAudiencePreview(org.id,{...parsed.data,leadSource:parsed.data.leadSource||null}));
 }
 if(body?.action==="save"){
  const parsed=draft.safeParse(body);if(!parsed.success)return NextResponse.json({error:"Enter a campaign name, subject, message and valid exclusions."},{status:400});
  const {id,expectedUpdatedAt,...data}=parsed.data;
  const update={...data,leadSource:data.leadSource||null,excludedEmails:Array.from(new Set(data.excludedEmails.map(normalizeMarketingEmail)))};
  const saved=await prisma.$transaction(async tx=>{
   if(id){
    if(!expectedUpdatedAt)return null;
    const changed=await tx.marketingCampaign.updateMany({where:{id,organizationId:org.id,updatedAt:new Date(expectedUpdatedAt)},data:update});
    if(changed.count!==1)return null;
   }
   const campaign=id?await tx.marketingCampaign.findFirst({where:{id,organizationId:org.id}}):await tx.marketingCampaign.create({data:{...update,organizationId:org.id,createdBy:actor.id}});
   if(!campaign)return null;
   await tx.auditLog.create({data:{organizationId:org.id,performedBy:actor.id,action:id?"marketing.campaign.updated":"marketing.campaign.created",details:JSON.stringify({campaignId:campaign.id})}});
   return campaign;
  });
  if(!saved)return NextResponse.json({error:"This draft changed or is unavailable. Reload and try again."},{status:409});
  return NextResponse.json({campaign:saved});
 }
 if(body?.action==="delete"&&typeof body.id==="string"){
  const deleted=await prisma.$transaction(async tx=>{
   const r=await tx.marketingCampaign.deleteMany({where:{id:body.id,organizationId:org.id}});
   if(r.count)await tx.auditLog.create({data:{organizationId:org.id,performedBy:actor.id,action:"marketing.campaign.deleted",details:JSON.stringify({campaignId:body.id})}});
   return r.count;
  });
  return deleted?NextResponse.json({deleted:true}):NextResponse.json({error:"Draft not found."},{status:404});
 }
 return NextResponse.json({error:"Unsupported action. Campaign sending is not enabled."},{status:400});
}
