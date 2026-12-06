import {NextResponse} from "next/server";
import {getCurrentOrganization} from "@/lib/tenant";
import {requirePermission,authzErrorResponse} from "@/lib/authz";
import {prisma} from "@/lib/prisma";
import {parseOrderReview,orderReviewWhere,orderReviewSelect,orderReviewOrderBy,orderReviewCsv,REVIEW_EXPORT_LIMIT} from "@/lib/orderReviewReports";

const headers={"Cache-Control":"private, no-store"};
const reply=(body:object,status:number)=>NextResponse.json(body,{status,headers});

export async function GET(request:Request){
  const org=await getCurrentOrganization();
  if(!org||org.status==="suspended"||org.slug==="_platform_internal")return reply({error:"Sign in to your rental business."},401);
  let actor;
  try{
    actor=await requirePermission(org.id,"reports.view");
    await requirePermission(org.id,"orders.view");
    await requirePermission(org.id,"orders.export");
  }catch(error){const denied=authzErrorResponse(error);denied.headers.set("Cache-Control",headers["Cache-Control"]);return denied;}
  const q=new URL(request.url).searchParams;
  if(["kind","from","to"].some(key=>q.getAll(key).length>1))return reply({error:"Choose one value per report filter."},400);
  const parsed=parseOrderReview({kind:q.get("kind"),from:q.get("from"),to:q.get("to")});
  if(!parsed.ok)return reply({error:parsed.error},400);
  const filters=parsed.filters;
  const rows=await prisma.order.findMany({where:orderReviewWhere(org.id,org.timezone,filters),select:orderReviewSelect,orderBy:orderReviewOrderBy,take:REVIEW_EXPORT_LIMIT+1});
  if(rows.length>REVIEW_EXPORT_LIMIT)return reply({error:"Narrow the creation date range to export at most "+REVIEW_EXPORT_LIMIT+" orders at a time."},413);
  const csv=orderReviewCsv(rows,org.timezone);
  await prisma.auditLog.create({data:{organizationId:org.id,performedBy:actor.id,action:"reports.order_review.exported",details:JSON.stringify({kind:filters.kind,from:filters.from,to:filters.to,count:rows.length})}});
  return new NextResponse(csv,{status:200,headers:{...headers,"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="order-review-'+filters.kind+'.csv"'}});
}
