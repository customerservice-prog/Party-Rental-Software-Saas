import {NextResponse} from "next/server";
import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {getCurrentOrganization} from "@/lib/tenant";
import {resolveTenantViewer} from "@/lib/tenantViewer";
import {prisma} from "@/lib/prisma";
import topics from "../../../dashboard/coach-topics.json";
import {z} from "zod";

async function viewerContext(){
 const session=await getServerSession(authOptions);
 const viewer=await resolveTenantViewer(session?.user as any);
 if(!viewer||viewer.forcePasswordReset||viewer.organization.status==="suspended")return null;
 const organization=await getCurrentOrganization();
 if(!organization||viewer.organizationId!==organization.id)return null;
 return {viewer,organizationId:organization.id,allowed:topics.filter(t=>viewer.role==="owner"||!t.owner)};
}
export async function GET(){
 const context=await viewerContext();
 if(!context)return NextResponse.json({error:"Sign in to your own company to see training."},{status:401});
 const {viewer,organizationId,allowed}=context;
 const progress=viewer.support?[]:await prisma.tenantTrainingProgress.findMany({where:{organizationId,userId:viewer.id,topicId:{in:allowed.map(t=>t.id)}},select:{topicId:true,completedAt:true}});
 return NextResponse.json({topics:allowed,progress,owner:viewer.role==="owner",readOnly:Boolean(viewer.support)});
}
export async function POST(req:Request){
 const context=await viewerContext();
 if(!context)return NextResponse.json({error:"Sign in to your own company to save training."},{status:401});
 const {viewer,organizationId,allowed}=context;
 if(viewer.support)return NextResponse.json({error:"Support viewing cannot change an employee's training record."},{status:403});
 const parsed=z.object({topicId:z.string().max(100),completed:z.boolean()}).strict().safeParse(await req.json().catch(()=>null));
 if(!parsed.success||!allowed.some(t=>t.id===parsed.data.topicId))return NextResponse.json({error:"This lesson is unavailable."},{status:400});
 const {topicId,completed}=parsed.data;
 if(completed){
  const result=await prisma.tenantTrainingProgress.upsert({where:{organizationId_userId_topicId:{organizationId,userId:viewer.id,topicId}},update:{},create:{organizationId,userId:viewer.id,topicId},select:{topicId:true,completedAt:true}});
  return NextResponse.json({completed:true,progress:result});
 }
 await prisma.tenantTrainingProgress.deleteMany({where:{organizationId,userId:viewer.id,topicId}});
 return NextResponse.json({completed:false});
}
