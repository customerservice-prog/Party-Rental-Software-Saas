import Link from "next/link";
import {getCurrentOrganization} from "@/lib/tenant";
import {readTenantPageAccess,allowsTenantPage} from "@/lib/authz";
import {prisma} from "@/lib/prisma";
import {reportingDateKey} from "@/lib/reportingDates";
import {ORDER_REVIEW_REPORTS,parseOrderReview,orderReviewWhere,orderReviewSelect,orderReviewOrderBy,orderReviewQuery,REVIEW_PAGE_SIZE} from "@/lib/orderReviewReports";
import TenantPageDenied from "../../components/TenantPageDenied";

const money=(value:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(value);

export default async function OrderReviewPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const org=await getCurrentOrganization();
  if(!org)return <TenantPageDenied/>;
  const access=await readTenantPageAccess(org.id);
  if(!allowsTenantPage(access,"reports.view","orders.view"))return <TenantPageDenied/>;
  const parsed=parseOrderReview(await searchParams);
  if(!parsed.ok)return <div className="friendly-admin-page space-y-4"><h1 className="text-xl font-bold">Order Review Reports</h1><p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{parsed.error}</p><Link href="/dashboard/reports/order-review" className="friendly-admin-secondary">Reset filters</Link></div>;
  const filters=parsed.filters,report=ORDER_REVIEW_REPORTS.find(r=>r.key===filters.kind)!;
  const where=orderReviewWhere(org.id,org.timezone,filters);
  const {count,page,rows}=await prisma.$transaction(async tx=>{
    const count=await tx.order.count({where});
    const page=Math.min(filters.page,Math.max(1,Math.ceil(count/REVIEW_PAGE_SIZE)));
    const rows=await tx.order.findMany({where,select:orderReviewSelect,orderBy:orderReviewOrderBy,skip:(page-1)*REVIEW_PAGE_SIZE,take:REVIEW_PAGE_SIZE});
    return {count,page,rows};
  },{isolationLevel:"RepeatableRead"});
  const pages=Math.max(1,Math.ceil(count/REVIEW_PAGE_SIZE)),path="/dashboard/reports/order-review";
  return <div className="friendly-admin-page is-wide space-y-5">
    <div className="friendly-admin-head"><div><Link href="/dashboard/reports" className="text-xs font-bold text-blue-700">← Report Library</Link><h1 className="mt-2">Order Review Reports</h1><p>Follow up on quotes, canceled orders and rental agreement status using your own recorded orders.</p></div></div>
    <nav aria-label="Order review reports" className="flex flex-wrap gap-2">{ORDER_REVIEW_REPORTS.map(r=><Link key={r.key} href={path+"?"+orderReviewQuery({...filters,kind:r.key})} aria-current={r.key===filters.kind?"page":undefined} className={"rounded-lg border px-3 py-2 text-sm font-semibold "+(r.key===filters.kind?"bg-[#1f6b35] border-[#1f6b35] text-white":"bg-white text-slate-700")}>{r.title}</Link>)}</nav>
    <section className="friendly-admin-card space-y-4">
      <div><h2 className="text-lg font-bold">{report.title}</h2><p className="mt-1 text-sm text-slate-600">{report.description}</p></div>
      <form method="get" className="flex flex-wrap items-end gap-3"><input type="hidden" name="kind" value={filters.kind}/><label className="text-xs font-bold">Created from<input type="date" name="from" defaultValue={filters.from} className="mt-1 block rounded-md border p-2 text-sm"/></label><label className="text-xs font-bold">Created through<input type="date" name="to" defaultValue={filters.to} className="mt-1 block rounded-md border p-2 text-sm"/></label><button className="friendly-admin-primary" type="submit">Apply dates</button><Link href={path+"?kind="+filters.kind} className="friendly-admin-secondary">Clear</Link></form>
      <p className="text-xs leading-5 text-slate-600">Date filters use the order creation date in the business timezone. Current status is not a historical status as of that date. Order value is not recognized revenue; recorded paid is the saved order payment total, not a verified bank settlement.</p>
    </section>
    <section className="friendly-admin-card !p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4"><div><h2 className="font-bold">Matching orders</h2><p data-testid="order-review-count" className="text-sm text-slate-600">{count} {count===1?"order":"orders"}</p></div>{allowsTenantPage(access,"orders.export")&&<a href={"/api/reports/order-review/export?"+orderReviewQuery(filters)} className="friendly-admin-secondary">Export CSV</a>}</div>
      <div className="overflow-x-auto"><table className="tenant-table"><thead><tr>{["Order","Status","Event date","Created date","Fulfillment","Order value","Recorded paid"].map(label=><th key={label} className={label==="Order value"||label==="Recorded paid"?"text-right":""}>{label}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id}><td><Link className="font-semibold text-blue-700 hover:underline" href={"/dashboard/orders/"+encodeURIComponent(row.id)}>{row.orderNumber}</Link></td><td className="capitalize">{row.status}</td><td>{row.eventDate.toISOString().slice(0,10)}</td><td>{reportingDateKey(row.createdAt,org.timezone)}</td><td className="capitalize">{row.deliveryType}</td><td className="text-right tabular-nums">{money(row.totalAmount)}</td><td className="text-right tabular-nums">{money(row.amountPaid)}</td></tr>)}{!rows.length&&<tr><td colSpan={7} className="p-5 text-sm text-slate-500">No orders match these filters.</td></tr>}</tbody></table></div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4 text-sm"><span>Page {page} of {pages}</span><div className="flex gap-2">{page>1&&<Link href={path+"?"+orderReviewQuery(filters,page-1)} className="friendly-admin-secondary">Previous</Link>}{page<pages&&<Link href={path+"?"+orderReviewQuery(filters,page+1)} className="friendly-admin-secondary">Next</Link>}</div></div>
    </section>
  </div>;
}
