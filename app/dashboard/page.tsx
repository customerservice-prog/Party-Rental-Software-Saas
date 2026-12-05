import {readTenantPageAccess,allowsTenantPage} from "@/lib/authz";
import TenantPageDenied from "./components/TenantPageDenied";
import {requireCurrentOrganization} from "@/lib/tenant";
import {redirect} from "next/navigation";
import {prisma} from "@/lib/prisma";
import {dashboardDates} from "@/lib/dashboardDates";
import {getOrganizationWeather} from "@/lib/weather";
import Link from "next/link";
import HomeCalendar from "./HomeCalendar";
import HomeTasks from "./HomeTasks";
import HomeWeather from "./HomeWeather";
import HomeScreen from "./HomeScreen";
import HomeMeetings from "./HomeMeetings";
import HomeTools from "./HomeTools";
import TenantSetupEntry from "./TenantSetupEntry";
import BestSellersChart from "./BestSellersChart";
import MonthlyPaymentsChart from "./MonthlyPaymentsChart";
import Icon from "./components/Icon";
import {SectionHeading,money} from "./components/TenantUI";

export default async function DashboardHomePage({searchParams:searchParamsPromise}:{searchParams:Promise<{year?:string;month?:string}>}){
 const searchParams=await searchParamsPromise;
 let org;
 try{org=await requireCurrentOrganization();}
 catch(error){
  if(error instanceof Error&&error.message==="No tenant could be resolved for this request")redirect("/login");
  throw error;
 }

 const access=await readTenantPageAccess(org.id);
 if(!access)return <TenantPageDenied/>;
 const canOrders=allowsTenantPage(access,"orders.view"),canInventory=allowsTenantPage(access,"inventory.view"),canReports=allowsTenantPage(access,"reports.view"),canMeetings=allowsTenantPage(access,"orders.manage");
 const now=new Date(),dates=dashboardDates(now,org.timezone,searchParams);
 const historyStart=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-12,1));
 const [
  itemCount,monthOrders,quoteCount,incompleteCount,todayPaymentGroups,balances,recentItems,paymentHistory,weather,closedDates,businessHours
 ]=await Promise.all([
  canInventory?prisma.item.count({where:{organizationId:org.id}}):0,
  canOrders?prisma.order.findMany({where:{organizationId:org.id,eventDate:{lt:dates.monthEnd},OR:[{eventEndDate:{gte:dates.monthStart}},{eventEndDate:null,eventDate:{gte:dates.monthStart}}]},select:{id:true,orderNumber:true,status:true,deliveryType:true,eventDate:true,eventEndDate:true,totalAmount:true,amountPaid:true,deliveryAddress:true,customer:{select:{firstName:true,lastName:true,email:true,phone:true}},items:{select:{id:true,quantity:true,price:true,item:{select:{name:true}}}}},orderBy:{eventDate:"asc"}}):[],
  canOrders?prisma.order.count({where:{organizationId:org.id,status:"quote"}}):0,
  canOrders?prisma.order.count({where:{organizationId:org.id,status:{in:["incomplete","pending"]}}}):0,
  canReports?prisma.payment.groupBy({by:["type"],where:{organizationId:org.id,createdAt:{gte:dates.today,lt:dates.tomorrow}},_sum:{amount:true}}):[],
  canReports?prisma.order.aggregate({where:{organizationId:org.id,status:{in:["active","confirmed","completed"]},amountPaid:{lt:prisma.order.fields.totalAmount}},_sum:{totalAmount:true,amountPaid:true}}):null,
  canReports&&canInventory?prisma.orderItem.findMany({where:{order:{organizationId:org.id,status:{in:["active","confirmed","completed"]},createdAt:{gte:new Date(+now-60*86400000)}}},select:{quantity:true,item:{select:{name:true}}}}):[],
  canReports?prisma.payment.findMany({where:{organizationId:org.id,createdAt:{gte:historyStart,lte:now}},select:{amount:true,type:true,createdAt:true},orderBy:{createdAt:"asc"}}):[],
  getOrganizationWeather(org).catch(()=>null),
  canOrders?prisma.closedDate.findMany({where:{organizationId:org.id,date:{gte:dates.monthStart,lt:dates.monthEnd}},select:{date:true}}):[],
  canOrders?prisma.businessHours.findMany({where:{organizationId:org.id},select:{dayOfWeek:true,isClosed:true}}):[],
 ]);

 const collectedToday=todayPaymentGroups.reduce((sum,p)=>sum+(p.type==="refund"?-1:p.type==="payment"?1:0)*(p._sum.amount||0),0);
 const balance=(balances?._sum.totalAmount||0)-(balances?._sum.amountPaid||0);
 const popularity=new Map<string,number>();
 for(const line of recentItems){const name=line.item?.name||"Unnamed item";popularity.set(name,(popularity.get(name)||0)+line.quantity);}
 const best=Array.from(popularity,([name,qty])=>({name,qty})).sort((a,b)=>b.qty-a.qty).slice(0,6);
 const monthBuckets=new Map<string,number>();
 for(let i=12;i>=0;i--){const d=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-i,1));monthBuckets.set(`${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,"0")}`,0);}
 for(const p of paymentHistory){const key=`${p.createdAt.getUTCFullYear()}-${String(p.createdAt.getUTCMonth()+1).padStart(2,"0")}`;if(monthBuckets.has(key)){const signed=p.type==="refund"?-p.amount:p.type==="payment"?p.amount:0;monthBuckets.set(key,(monthBuckets.get(key)||0)+signed);}}
 const monthlyPayments=Array.from(monthBuckets,([key,total])=>{const[y,m]=key.split("-").map(Number);return{label:new Date(Date.UTC(y,m-1,1)).toLocaleDateString("en-US",{month:"short",year:"2-digit",timeZone:"UTC"}),total:Math.max(0,total)};});

 return <div className="phase3-dashboard">
  <div className="tenant-home-welcome"><div><p>YOUR RENTAL BUSINESS</p><h1>{org.name}</h1><span>Manage bookings, inventory and daily operations.</span></div><div className="tenant-home-date"><Icon name="calendar" className="h-5 w-5"/><span>{dates.today.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",timeZone:"UTC"})}</span></div></div>

  <HomeTools/>

  {access.owner&&<TenantSetupEntry organizationId={org.id} emptyCatalog={itemCount===0}/>}
  {!access.owner&&<div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-xs text-green-900" data-testid="staff-home-scope">Your workspace shows the tools and summaries permitted by your company role. Ask your owner about additional access.</div>}

  <div className="phase3-main">
   <div className="phase3-primary-column">
    {canOrders?<section data-coach="home-calendar" className="tenant-panel phase3-calendar">
     <HomeCalendar year={dates.year} month={dates.month} todayKey={dates.today.toISOString().slice(0,10)} closedDates={closedDates.map(d=>d.date.toISOString().slice(0,10))} closedWeekdays={businessHours.filter(h=>h.isClosed).map(h=>h.dayOfWeek)} orders={monthOrders.map(o=>({id:o.id,orderNumber:o.orderNumber,status:o.status,deliveryType:o.deliveryType,eventDate:o.eventDate.toISOString(),eventEndDate:o.eventEndDate?.toISOString()||null,totalAmount:o.totalAmount,amountPaid:o.amountPaid,deliveryAddress:o.deliveryAddress,customerName:(o.customer.firstName+" "+o.customer.lastName).trim(),customerEmail:o.customer.email,customerPhone:o.customer.phone,items:o.items.map(line=>({id:line.id,name:line.item.name,quantity:line.quantity,price:line.price}))}))}/>
    </section>:<section className="tenant-panel p-5"><h2 className="font-bold">Your daily workspace</h2><p className="mt-2 text-sm text-slate-600">Use the tools above that your company has made available to you.</p><Link href="/dashboard/training" className="mt-3 inline-block text-sm font-bold text-green-800 underline">Open Training Academy →</Link></section>}

    <HomeScreen/>
    {canMeetings&&<HomeMeetings contactEmail={org.contactEmail}/>}
   </div>

   <aside className="phase3-rail">
    {canReports&&<Link href="/dashboard/reports" className="phase3-kpi phase3-kpi-green">
     <span>Collected Today</span><strong>{money(collectedToday)}</strong><small>Payments less refunds</small>
    </Link>}

    {canInventory&&<Link href="/dashboard/inventory" className="phase3-kpi phase3-kpi-blue">
     <span>Inventory Count</span><strong>{itemCount}</strong><small>Rental catalog items</small>
    </Link>}

    {canOrders&&<HomeTasks/>}

    {canReports&&canInventory&&<section className="tenant-panel">
     <SectionHeading title="Best Sellers" description="Last 60 days" href="/dashboard/reports" label="Report"/>
     <div className="phase3-best">{best.length?<BestSellersChart data={best}/>:<p className="phase3-empty">No booked-item history yet.</p>}</div>
    </section>}

    <HomeWeather weather={weather}/>

    {canOrders&&<section data-coach="home-followups" className="tenant-panel phase3-followups">
     <SectionHeading title="Office Follow-ups" href="/dashboard/orders" label="Orders"/>
     <div>
      <Link href="/dashboard/orders?status=quote"><span>Open quotes</span><b>{quoteCount}</b></Link>
      <Link href="/dashboard/orders?status=incomplete"><span>Incomplete orders</span><b>{incompleteCount}</b></Link>
      {canReports&&<Link href="/dashboard/orders?balance=unpaid"><span>Balance to collect</span><b>{money(balance)}</b></Link>}
     </div>
    </section>}

    {canReports&&<Link href="/dashboard/reports" className="phase3-report-link">Month to Date → Go to report</Link>}
   </aside>
  </div>

  {canReports&&<section className="tenant-panel phase3-payments">
   <SectionHeading title="Monthly Payments Received" description="Recorded payments less refunds over the last 13 months" href="/dashboard/reports/overview?tab=payments" label="Open payments report"/>
   <div className="phase3-payments-chart"><MonthlyPaymentsChart data={monthlyPayments}/></div>
  </section>}
 </div>;
}
