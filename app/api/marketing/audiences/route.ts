import {NextResponse} from "next/server";
import {z} from "zod";
import {getCurrentOrganization} from "@/lib/tenant";
import {requirePermission,requireOwnerSession,authzErrorResponse} from "@/lib/authz";
import {prisma} from "@/lib/prisma";
import {normalizeMarketingEmail} from "@/lib/marketingAudience";
import {marketingAudiencePreview} from "@/lib/marketingData";

const schema=z.object({email:z.string().max(254).refine(v=>!!normalizeMarketingEmail(v)),status:z.enum(["opted_in","opted_out","excluded"]),evidence:z.string().trim().min(5).max(2000)});
export async function GET(req:Request){
 const org=await getCurrentOrganization();if(!org)return NextResponse.json({error:"Sign in first."},{status:401});
 try{await requirePermission(org.id,"customers.message")}catch(error){return authzErrorResponse(error)}
 const q=new URL(req.url).searchParams.get("q")?.trim().slice(0,150)||"";
 const [records,customers,preview]=await Promise.all([
  prisma.marketingConsent.findMany({where:{organizationId:org.id,...(q?{email:{contains:q,mode:"insensitive" as const}}:{})},select:{email:true,status:true,evidence:true,updatedAt:true},orderBy:{updatedAt:"desc"},take:100}),
  prisma.customer.findMany({where:{organizationId:org.id,...(q?{OR:[{email:{contains:q,mode:"insensitive" as const}},{firstName:{contains:q,mode:"insensitive" as const}},{lastName:{contains:q,mode:"insensitive" as const}}]}:{})},select:{firstName:true,lastName:true,email:true},orderBy:{createdAt:"desc"},take:100}),
  marketingAudiencePreview(org.id,{excludeUpcoming:false,excludedEmails:[]}),
 ]);
 return NextResponse.json({records,customers,preview});
}
export async function POST(req:Request){
 const org=await getCurrentOrganization();if(!org)return NextResponse.json({error:"Sign in first."},{status:401});
 let actor;try{actor=await requireOwnerSession(org.id)}catch(error){return authzErrorResponse(error)}
 const parsed=schema.safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:"Enter a valid email, choice and evidence or reason."},{status:400});
 const email=normalizeMarketingEmail(parsed.data.email),{status,evidence}=parsed.data;
 if(status==="opted_in"&&!await prisma.customer.findFirst({where:{organizationId:org.id,email:{equals:email,mode:"insensitive"}},select:{id:true}}))return NextResponse.json({error:"Add this contact to your customer directory before recording consent."},{status:400});
 const saved=await prisma.$transaction(async tx=>{
  const previous=await tx.marketingConsent.findUnique({where:{organizationId_email:{organizationId:org.id,email}}});
  const row=await tx.marketingConsent.upsert({where:{organizationId_email:{organizationId:org.id,email}},create:{organizationId:org.id,email,status,evidence,recordedBy:actor.id},update:{status,evidence,recordedBy:actor.id}});
  await tx.auditLog.create({data:{organizationId:org.id,performedBy:actor.id,action:"marketing.consent.changed",details:JSON.stringify({consentId:row.id,previous:previous?.status||null,status})}});
  return {email:row.email,status:row.status,evidence:row.evidence,updatedAt:row.updatedAt};
 });
 return NextResponse.json({record:saved});
}
