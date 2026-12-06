import Link from "next/link";
import type {ReactNode} from "react";
import {requireCurrentOrganization} from "@/lib/tenant";
import {prisma} from "@/lib/prisma";
import {requirePermission,AuthzError,readTenantPageAccess} from "@/lib/authz";
import {tenantToolVisible} from "@/lib/tenantNavigation";
import {dashboardDates} from "@/lib/dashboardDates";
import {reportingDayStart} from "@/lib/reportingDates";
import {bookedStatuses,bookedBalance,ledgerTotals,percentageChange,deliveryZip,rankRentalLines} from "@/lib/tenantAnalytics";
import AnalyticsTrend,{AnalyticsExport} from "./AnalyticsTrend";

const money=(value:number)=>value.toLocaleString("en-US",{style:"currency",currency:"USD"});
const dayMs=86400000;
const key=(date:Date)=>date.toISOString().slice(0,10);
const dateOffset=(date:Date,days:number)=>new Date(+date+days*dayMs);
const sum=(rows:readonly {totalAmount:number}[])=>rows.reduce((n,r)=>n+r.totalAmount,0);
const tabs=[["overview","Overview"],["revenue","Revenue"],["orders","Orders"],["inventory","Inventory"],["customers","Customers"],["website","Website"],["tips","Tips"],["seo","SEO"]];
function Stat({label,value,detail}:{label:string;value:ReactNode;detail?:ReactNode}){return <div className="analytics-pulse-stat"><small>{label}</small><strong>{value}</strong>{detail&&<p>{detail}</p>}</div>}
function Change({value,label}:{value:number|null;label:string}){return value===null?<span className="text-slate-500">No prior-period baseline</span>:<span className={value>=0?"text-green-700":"text-red-700"}>{value>=0?"↑":"↓"} {Math.abs(value).toFixed(0)}% vs {label}</span>}
function Card({title,description,children,className=""}:{title:string;description?:string;children:ReactNode;className?:string}){return <section className={"analytics-reference-card "+className}><h3>{title}</h3>{description&&<p className="analytics-card-description">{description}</p>}{children}</section>}
function Ranked({rows,format}:{rows:{name:string;amount:number;detail?:string}[];format:(value:number)=>string}){const max=Math.max(1,...rows.map(r=>r.amount));return <div className="analytics-ranked-list">{rows.length?rows.slice(0,5).map((row,i)=><div className="analytics-ranked-row" key={row.name}><span className="analytics-rank">{i+1}</span><div><div className="analytics-ranked-label"><span>{row.name}</span><b>{format(row.amount)}</b></div><div className="analytics-rank-track"><span style={{width:Math.max(0,row.amount/max*100)+"%"}}/></div>{row.detail&&<p>{row.detail}</p>}</div></div>):<p className="analytics-empty">No matching records for this period.</p>}</div>}

export default async function AnalyticsPage({searchParams:paramsPromise}:{searchParams:Promise<{tab?:string;range?:string;compare?:string}>}){
 const params=await paramsPromise,organization=await requireCurrentOrganization();
 try{await requirePermission(organization.id,"reports.view")}catch(err){
  if(err instanceof AuthzError)return <div className="friendly-admin-page"><h1>Analytics</h1><p>You don&apos;t have permission to view analytics for this organization.</p></div>;
  throw err;
 }
 const access=await readTenantPageAccess(organization.id);
 const allowed=(href:string)=>!!access&&tenantToolVisible(href,access);
 const tab=tabs.some(([k])=>k===params.tab)?String(params.tab):"overview";
 const range=[30,60,90].includes(Number(params.range))?Number(params.range):30;
 const compare=params.compare==="previous"?"previous":"year";
 const now=new Date(),dates=dashboardDates(now,organization.timezone),today=dates.today;
 const startDay=dateOffset(today,1-range);
 const instant=(date:Date)=>reportingDayStart(key(date),organization.timezone)||date;
 const start=instant(startDay);
 const previousStartDay=compare==="previous"?dateOffset(startDay,-range):new Date(Date.UTC(startDay.getUTCFullYear()-1,startDay.getUTCMonth(),Math.min(startDay.getUTCDate(),new Date(Date.UTC(startDay.getUTCFullYear()-1,startDay.getUTCMonth()+1,0)).getUTCDate())));
 const previousStart=instant(previousStartDay),previousEnd=compare==="previous"?start:instant(dateOffset(previousStartDay,range));
 const compareLabel=compare==="previous"?"previous period":"same period last year";
 const trendStartDay=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth()-11,1));
 let displayZone=organization.timezone;try{new Intl.DateTimeFormat("en-US",{timeZone:displayZone});}catch{displayZone="UTC";}
 const orgId=organization.id;
 const period={gte:start,lte:now};
 const booked={organizationId:orgId,status:{in:bookedStatuses}};
 const [current,previous,ledger,trendRows,upcoming,allDue,topLines,statusGroups,customerCount,newCustomerCount,pagesCount]=await Promise.all([
  prisma.order.findMany({where:{...booked,createdAt:period},select:{id:true,totalAmount:true,amountPaid:true,customerId:true,deliveryType:true,deliveryAddress:true}}),
  prisma.order.aggregate({where:{...booked,createdAt:{gte:previousStart,lt:previousEnd}},_sum:{totalAmount:true},_count:{_all:true}}),
  prisma.payment.findMany({where:{organizationId:orgId,createdAt:period},select:{type:true,amount:true,tip:true}}),
  prisma.order.findMany({where:{...booked,createdAt:{gte:instant(trendStartDay),lte:now}},select:{createdAt:true,totalAmount:true}}),
  prisma.order.findMany({where:{organizationId:orgId,status:{in:["active","confirmed"]},eventDate:{gte:today,lt:dateOffset(today,30)}},select:{eventDate:true,totalAmount:true,amountPaid:true,deliveryType:true}}),
  prisma.order.aggregate({where:{...booked,amountPaid:{lt:prisma.order.fields.totalAmount}},_sum:{totalAmount:true,amountPaid:true}}),
  prisma.orderItem.findMany({where:{order:{...booked,createdAt:period},item:{organizationId:orgId}},select:{itemId:true,quantity:true,price:true,item:{select:{name:true}}}}),
  prisma.order.groupBy({by:["status"],where:{organizationId:orgId,createdAt:period},_count:{_all:true},orderBy:{status:"asc"}}),
  prisma.customer.count({where:{organizationId:orgId}}),
  prisma.customer.count({where:{organizationId:orgId,createdAt:period}}),
  prisma.page.count({where:{organizationId:orgId}}),
 ]);
 const gross=sum(current),payments=ledgerTotals(ledger),net=gross-payments.refunds;
 const avg=current.length?gross/current.length:0,prevAvg=previous._count._all?(previous._sum.totalAmount||0)/previous._count._all:0;
 const revenueChange=percentageChange(gross,previous._sum.totalAmount||0),avgChange=percentageChange(avg,prevAvg);
 const outstanding=Math.max(0,(allDue._sum.totalAmount||0)-(allDue._sum.amountPaid||0));
 const paidCustomers=new Set(current.filter(row=>row.amountPaid>0).map(row=>row.customerId)).size;
 const overpaid=current.filter(row=>row.amountPaid-row.totalAmount>0.009),overpaidAmount=overpaid.reduce((n,row)=>n+row.amountPaid-row.totalAmount,0);
 const missingAddress=current.filter(row=>row.deliveryType!=="pickup"&&!row.deliveryAddress?.trim()).length;
 const upcomingDelivery=upcoming.filter(row=>row.deliveryType!=="pickup").length,upcomingPickup=upcoming.length-upcomingDelivery;
 const dayCounts=new Map<string,number>();for(const row of upcoming){const k=key(row.eventDate);dayCounts.set(k,(dayCounts.get(k)||0)+1)}
 const busiest=[...dayCounts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0];
 const rentals=rankRentalLines(topLines);
 const areas=new Map<string,{name:string;amount:number;count:number}>();for(const row of current){if(row.deliveryType==="pickup")continue;const zip=deliveryZip(row.deliveryAddress);if(!zip)continue;const v=areas.get(zip)||{name:"ZIP "+zip,amount:0,count:0};v.amount+=row.totalAmount;v.count++;areas.set(zip,v);}
 const serviceAreas=[...areas.values()].sort((a,b)=>b.amount-a.amount).map(row=>({...row,detail:row.count+" order"+(row.count===1?"":"s")}));
 const buckets=new Map<string,{label:string;revenue:number;orders:number}>();for(let i=0;i<12;i++){const d=new Date(Date.UTC(trendStartDay.getUTCFullYear(),trendStartDay.getUTCMonth()+i,1));buckets.set(key(d).slice(0,7),{label:d.toLocaleDateString("en-US",{month:"short",timeZone:"UTC"}),revenue:0,orders:0});}
 for(const row of trendRows){const k=key(dashboardDates(row.createdAt,organization.timezone).today).slice(0,7),bucket=buckets.get(k);if(bucket){bucket.revenue+=row.totalAmount;bucket.orders++;}}
 const chart=[...buckets.values()];
 const quoteCount=statusGroups.filter(r=>r.status==="quote").reduce((n,r)=>n+r._count._all,0),canceledCount=statusGroups.filter(r=>["canceled","cancelled"].includes(r.status)).reduce((n,r)=>n+r._count._all,0);
 const href=(t:string)=>"/dashboard/analytics?"+new URLSearchParams({tab:t,range:String(range),compare});
 const exportRows=[{label:"Period (days)",value:range},{label:"Gross booked sales",value:gross},{label:"Refunds in period",value:payments.refunds},{label:"Booked sales less period refunds",value:net},{label:"Net payments received",value:payments.net},{label:"All outstanding booked balances",value:outstanding},{label:"Booked orders",value:current.length},{label:"Average booked order",value:avg},{label:"Paying customers",value:paidCustomers}];
 const pulse=<><div className="analytics-section-title"><h2>Business Pulse</h2><p>Where the business stands right now.</p></div><div className="analytics-pulse-grid">
  <section className="analytics-reference-card analytics-net-card"><small>NET REVENUE</small><strong>{money(net)}</strong><p><Change value={revenueChange} label={compareLabel}/> <span className="text-slate-500">(gross booked sales)</span></p><div className="analytics-net-breakdown"><div><span>Gross booked</span><b>{money(gross)}</b></div><div><span>Refunds in period</span><b className="text-red-700">−{money(payments.refunds)}</b></div></div></section>
  <div className="analytics-reference-card analytics-pulse-stats"><Stat label="NET PAYMENTS RECEIVED" value={money(payments.net)} detail="Payments less refunds by ledger entry date"/><Stat label="OUTSTANDING" value={money(outstanding)} detail="All booked unpaid balances"/><Stat label="ORDERS" value={current.length} detail={quoteCount+" quotes, "+canceledCount+" canceled excluded"}/><Stat label="AVERAGE ORDER" value={money(avg)} detail={<Change value={avgChange} label={compareLabel}/>}/><Stat label="CUSTOMERS" value={paidCustomers} detail="Unique paying customers in booked orders"/><Stat label="UPCOMING" value={upcoming.length} detail="Next 30 days"/></div>
 </div></>;
 const performance=<><div className="analytics-section-title"><h2>Performance</h2><p>Revenue trend and what&apos;s coming up.</p></div><div className="analytics-performance-grid"><Card title="Revenue Performance" description="Booked sales and order volume over the last 12 months."><AnalyticsTrend data={chart}/></Card><Card title="Upcoming Business" description="Next 30 days"><div className="analytics-upcoming-grid"><Stat label="Bookings" value={upcoming.length}/><Stat label="Booked Revenue" value={money(sum(upcoming))}/><Stat label="Collected" value={money(upcoming.reduce((n,r)=>n+r.amountPaid,0))}/><Stat label="Outstanding" value={money(bookedBalance(upcoming))}/></div><p className="analytics-muted">{upcomingDelivery} deliveries · {upcomingPickup} customer pickups</p><div className="analytics-busiest"><small>BUSIEST DATE</small><b>{busiest?new Date(busiest[0]+"T12:00:00Z").toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",timeZone:"UTC"}):"No upcoming bookings"}</b>{busiest&&<p>{busiest[1]} orders</p>}</div>{allowed("/dashboard/scheduling")&&<Link className="analytics-link" href="/dashboard/scheduling">View upcoming orders →</Link>}</Card></div></>;
 const attention=<><div className="analytics-section-title"><h2>Needs Attention</h2></div><section className="analytics-reference-card analytics-attention"><div><span className="analytics-info-dot">i</span><div><b>Orders with overpayments</b><p>{overpaid.length?overpaid.length+" orders show payments exceeding the order total ("+money(overpaidAmount)+").":"No booked overpayments in this period."}</p></div>{allowed("/dashboard/orders")&&<Link className="analytics-link" href="/dashboard/orders">View orders →</Link>}</div><div><span className="analytics-info-dot">i</span><div><b>Orders missing a delivery address</b><p>{missingAddress?missingAddress+" booked deliveries have no recorded address.":"No booked deliveries missing an address in this period."}</p></div>{allowed("/dashboard/orders")&&<Link className="analytics-link" href="/dashboard/orders">View orders →</Link>}</div></section></>;
 const rankings=<div className="analytics-ranking-grid"><Card title="Top Rentals" description={"By booked rental line revenue, last "+range+" days."}><Ranked rows={rentals.map(r=>({name:r.name,amount:r.amount,detail:r.units+" units"}))} format={money}/><Link className="analytics-link" href={href("inventory")}>View Inventory Analytics →</Link></Card><Card title="Top Service Areas" description={"By recorded delivery ZIP, last "+range+" days."}><Ranked rows={serviceAreas} format={money}/>{allowed("/dashboard/orders")&&<Link className="analytics-link" href="/dashboard/orders">View Orders →</Link>}</Card><Card title="Business Insights"><div className="analytics-insights"><p>↑ <Change value={revenueChange} label={compareLabel}/> — gross booked sales.</p><p>↗ <Change value={avgChange} label={compareLabel}/> — average order value.</p><p>{rentals[0]?"★ "+rentals[0].name+" generated the most rental line revenue.":"No booked rental lines for this period."}</p></div></Card></div>;
 const traffic=<div className="analytics-performance-grid equal"><Card title="Website Performance" description={"Last "+range+" days"}><p className="analytics-empty">Visitor tracking is not connected for this CRM. {pagesCount} website pages are saved.</p><Link href={href("website")} className="analytics-link">View Website Analytics →</Link></Card><Card title="Search Visibility" description={"Last "+range+" days"}><p className="analytics-empty">Search Console metrics are not collected here yet. No estimated visits or rankings are shown.</p><Link href={href("seo")} className="analytics-link">View SEO Analytics →</Link></Card></div>;
 return <div className="analytics-reference-page">
  <div className="analytics-reference-heading"><div><h1>Analytics</h1><p>Business performance, bookings and operational insights.</p><small>Business data updated {now.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:displayZone})}</small></div><div className="analytics-reference-actions"><form method="get"><input type="hidden" name="tab" value={tab}/><select aria-label="Analytics date range" name="range" defaultValue={range}><option value="30">Last 30 Days</option><option value="60">Last 60 Days</option><option value="90">Last 90 Days</option></select><select aria-label="Comparison period" name="compare" defaultValue={compare}><option value="year">Compare: Last Year</option><option value="previous">Compare: Prior Period</option></select><button type="submit" className="analytics-reference-button">↻ Refresh</button></form><AnalyticsExport rows={exportRows}/></div></div>
  <nav className="analytics-reference-tabs" aria-label="Analytics sections">{tabs.map(([k,label])=><Link key={k} href={href(k)} aria-current={tab===k?"page":undefined} className={tab===k?"is-active":""}>{label}</Link>)}</nav>
  {tab==="overview"&&<><section className="analytics-glance"><b>TODAY AT A GLANCE</b><span><strong>{upcomingDelivery}</strong> deliveries (next 30d)</span><span><strong>{upcomingPickup}</strong> pickups (next 30d)</span><span><strong>{overpaid.length+missingAddress}</strong> issues (selected period)</span></section>{pulse}{performance}{attention}{rankings}{traffic}</>}
  {tab==="revenue"&&<>{pulse}{performance}</>}
  {tab==="orders"&&<>{pulse}<Card title="Orders by Status" description="Recorded order population in the selected period"><div className="analytics-status-list">{statusGroups.map(row=><div key={row.status}><span>{row.status}</span><b>{row._count._all}</b></div>)}{!statusGroups.length&&<p className="analytics-empty">No orders yet.</p>}</div>{allowed("/dashboard/orders")&&<Link href="/dashboard/orders" className="analytics-link">Open Orders →</Link>}</Card>{attention}</>}
  {tab==="inventory"&&<Card title="Top Rentals by Revenue" description="Real booked rental lines in this period"><div className="friendly-admin-table-wrap"><table className="friendly-admin-table"><thead><tr><th>Item</th><th className="numeric">Units Booked</th><th className="numeric">Recorded Line Revenue</th></tr></thead><tbody>{rentals.map(row=><tr key={row.id}><td>{row.name}</td><td className="numeric">{row.units}</td><td className="numeric">{money(row.amount)}</td></tr>)}{!rentals.length&&<tr><td colSpan={3} className="friendly-admin-empty">No bookings yet.</td></tr>}</tbody></table></div>{allowed("/dashboard/inventory")&&<Link className="analytics-link" href="/dashboard/inventory">Open Items →</Link>}</Card>}
  {tab==="customers"&&<Card title="Customer activity"><div className="analytics-upcoming-grid"><Stat label="Total Customers" value={customerCount}/><Stat label={"New ("+range+"d)"} value={newCustomerCount}/><Stat label="Paying customers" value={paidCustomers}/></div>{allowed("/dashboard/customers")&&<Link href="/dashboard/customers" className="analytics-link">Open Customers →</Link>}</Card>}
  {tab==="website"&&<Card title="Website Performance"><p className="analytics-empty">Traffic measurement is not configured here. {pagesCount} saved website pages.</p>{allowed("/dashboard/website")&&<Link href="/dashboard/website" className="analytics-link">Edit Website →</Link>}</Card>}
  {tab==="tips"&&<Card title="Tip Performance" description="Recorded payment entries, not checkout-session conversion."><div className="analytics-upcoming-grid"><Stat label="Recorded tips" value={money(payments.tips)}/><Stat label="Payments with a tip" value={payments.tippedPayments}/><Stat label="Recorded payment entries" value={payments.payments}/><Stat label="Share with tips" value={payments.payments?(payments.tippedPayments/payments.payments*100).toFixed(1)+"%":"—"}/></div><p className="analytics-muted">First-party checkout conversion tracking is not yet available. No fabricated conversion rate.</p><Link className="analytics-link" href="/dashboard/reports/overview?tab=payments">Open Payment Report →</Link></Card>}
  {tab==="seo"&&<Card title="Search Visibility"><p className="analytics-muted">Search Console reporting is not configured. Saved SEO settings:</p><dl className="analytics-seo-settings"><dt>SEO title</dt><dd>{organization.seoTitle||"Not set"}</dd><dt>SEO description</dt><dd>{organization.seoDescription||"Not set"}</dd><dt>Public domain</dt><dd>{organization.customDomain||organization.slug+".partyrentalcrm.com"}</dd></dl>{allowed("/dashboard/settings")&&<Link className="analytics-link" href="/dashboard/settings/business#seo">Edit SEO →</Link>}</Card>}
 </div>;
}
