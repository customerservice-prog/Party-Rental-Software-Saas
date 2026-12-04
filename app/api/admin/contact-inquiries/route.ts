import {NextResponse} from "next/server";
import {requirePlatformAdmin} from "@/lib/admin";
import {isAdminRequestOriginAllowed} from "@/lib/adminRequest";
import {prisma} from "@/lib/prisma";
import {z} from "zod";
export async function GET(req:Request){
 await requirePlatformAdmin("communications");
 const params=new URL(req.url).searchParams;
 const status=params.get("status"),where=status==="new"||status==="reviewing"||status==="closed"?{status}:{};
 const page=Math.max(1,Math.min(1000,Math.floor(Number(params.get("page"))||1)));
 const [rows,total,unreviewed]=await Promise.all([prisma.platformContactInquiry.findMany({where,orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*50,take:50}),prisma.platformContactInquiry.count({where}),prisma.platformContactInquiry.count({where:{status:"new"}})]);
 return NextResponse.json({rows,total,unreviewed,page,pageSize:50},{headers:{"Cache-Control":"private, no-store"}});
}
export async function PATCH(req:Request){
 const session=await requirePlatformAdmin("communications");
 if(!isAdminRequestOriginAllowed(req))return NextResponse.json({error:"Invalid request origin."},{status:403});
 const input=z.object({id:z.string().uuid(),status:z.enum(["new","reviewing","closed"]),revision:z.string().datetime()}).strict().safeParse(await req.json().catch(()=>null));
 if(!input.success)return NextResponse.json({error:"Invalid inquiry update."},{status:400});
 const actor=(session.user as {id:string}).id;
 const {id,status,revision}=input.data;
 const updated=await prisma.$transaction(async tx=>{
  const changed=await tx.platformContactInquiry.updateMany({where:{id,updatedAt:new Date(revision)},data:{status}});
  if(changed.count!==1)return null;
  await tx.auditLog.create({data:{organizationId:null,performedBy:actor,action:"platform.contact_inquiry.status_changed",details:JSON.stringify({inquiryId:id,status})}});
  return tx.platformContactInquiry.findUnique({where:{id}});
 });
 if(!updated)return NextResponse.json({error:"This inquiry changed or is unavailable. Reload the inbox."},{status:409});
 return NextResponse.json({inquiry:updated});
}
