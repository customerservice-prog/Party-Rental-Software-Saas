import {readTenantPageAccess,allowsTenantPage} from "@/lib/authz";
import TenantPageDenied from "../components/TenantPageDenied";
import Link from "next/link";
import {requireCurrentOrganization} from "@/lib/tenant";
import {prisma} from "@/lib/prisma";
import AssignDriverSelect from "./assign-driver-select";
import {rentalCalendarMovements,filterAssignedDriverMovements} from "@/lib/homeCalendarDays";
import {dashboardDates} from "@/lib/dashboardDates";
import {tenantToolVisible} from "@/lib/tenantNavigation";
import DriverInvite from "./DriverInvite";
import DeliveryFilter from "./DeliveryFilter";

const MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
const WEEKDAYS=["S","M","T","W","T","F","S"];

function dayKey(date:Date,timeZone:string){
  const parts=new Intl.DateTimeFormat("en-US",{timeZone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
  const map=Object.fromEntries(parts.map(part=>[part.type,part.value]));
  return map.year+"-"+map.month+"-"+map.day;
}
function pad(n:number){return String(n).padStart(2,"0");}
function money(n:number){return new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n);}
function queryHref(month:number,year:number,date?:string,type="all",status="active",driver="all"){
  const params=new URLSearchParams({month:String(month),year:String(year),type,status});
  if(date)params.set("date",date);
  if(driver!=="all")params.set("driver",driver);
  return "/dashboard/deliveries?"+params.toString();
}

export default async function DeliveriesPage({searchParams:searchParamsPromise}:{searchParams:Promise<{month?:string;year?:string;date?:string;type?:string;status?:string;driver?:string}>}){
  const searchParams=await searchParamsPromise;
  const organization=await requireCurrentOrganization();
  const access=await readTenantPageAccess(organization.id);
  if(!access||!allowsTenantPage(access,"drivers.view"))return <TenantPageDenied/>;
  const allowed=(href:string)=>tenantToolVisible(href,access);
  const now=new Date();
  const dates=dashboardDates(now,organization.timezone,searchParams),{month,year}=dates;
  const type=["all","delivery","pickup","collection"].includes(searchParams.type||"")?String(searchParams.type):"all";
  const status=["active","all","cancelled"].includes(searchParams.status||"")?String(searchParams.status):"active";
  const selectedDate=/^\d{4}-\d{2}-\d{2}$/.test(searchParams.date||"")?String(searchParams.date):undefined;

  const monthStart=dates.monthStart,monthEnd=dates.monthEnd;
  const [monthOrders,drivers,closedDates]=await Promise.all([
    prisma.order.findMany({
      where:{organizationId:organization.id,eventDate:{lt:monthEnd},OR:[{eventEndDate:{gte:monthStart}},{eventEndDate:null,eventDate:{gte:monthStart}}]},
      orderBy:{eventDate:"asc"},
      include:{customer:true,deliveryDriver:true,pickupDriver:true,driverRunStops:{include:{driverRun:{include:{driver:true}}},orderBy:{stopOrder:"asc"}}},
    }),
    prisma.driver.findMany({where:{organizationId:organization.id,isActive:true},select:{id:true,name:true},orderBy:{name:"asc"}}),
    prisma.closedDate.findMany({where:{organizationId:organization.id,date:{gte:monthStart,lt:monthEnd}},orderBy:{date:"asc"}}),
  ]);

  // Only current tenant roster IDs may be selected. Unknown or foreign IDs match no jobs.
  const requestedDriver=searchParams.driver||"all";
  const driver=requestedDriver==="all"||drivers.some(row=>row.id===requestedDriver)?requestedDriver:"__unavailable";
  const normalized=monthOrders.map(order=>({...order,range:{eventDate:order.eventDate.toISOString(),eventEndDate:order.eventEndDate?.toISOString()||null,deliveryType:order.deliveryType}}));
  const isBooked=(status:string)=>["active","confirmed","completed"].includes(status.toLowerCase());
  const activeOrders=normalized.filter(order=>isBooked(order.status));
  const visibleByStatus=normalized.filter(order=>{
    const canceled=order.status==="cancelled"||order.status==="canceled";
    if(status==="all")return true;
    if(status==="cancelled")return canceled;
    return isBooked(order.status);
  });
  const jobsFor=(order:typeof normalized[number],key:string)=>{const m=filterAssignedDriverMovements(rentalCalendarMovements(order.range,key),order.deliveryDriverId,order.pickupDriverId,driver);return {delivery:m.delivery&&(type==="all"||type==="delivery"),collection:m.collection&&(type==="all"||type==="collection"),pickup:m.pickup&&(type==="all"||type==="pickup")};};
  const hasJob=(order:typeof normalized[number],key:string)=>{if(!isBooked(order.status))return driver==="all"&&type==="all"&&order.range.eventDate.slice(0,10)===key;const m=jobsFor(order,key);return m.delivery||m.collection||m.pickup;};
  const selectedOrders=selectedDate?visibleByStatus.filter(order=>hasJob(order,selectedDate)):[];
  const calByDate=new Map<string,{delivery:number;pickup:number;collection:number;records:number;total:number}>();
  for(let day=1;day<=new Date(Date.UTC(year,month+1,0)).getUTCDate();day++){
    const key=year+"-"+pad(month+1)+"-"+pad(day),current={delivery:0,pickup:0,collection:0,records:0,total:0};
    for(const order of visibleByStatus){if(!isBooked(order.status)){if(hasJob(order,key)){current.records++;current.total++;}continue;}const m=jobsFor(order,key);current.delivery+=Number(m.delivery);current.collection+=Number(m.collection);current.pickup+=Number(m.pickup);current.total+=Number(m.delivery||m.collection||m.pickup);}
    if(current.total)calByDate.set(key,current);
  }
  const closedSet=new Set(closedDates.map(row=>row.date.toISOString().slice(0,10)));

  const firstWeekday=new Date(Date.UTC(year,month,1)).getUTCDay();
  const daysInMonth=new Date(Date.UTC(year,month+1,0)).getUTCDate();
  const cells:Array<{day:number;dateKey:string}|null>=[];
  for(let i=0;i<firstWeekday;i++)cells.push(null);
  for(let day=1;day<=daysInMonth;day++)cells.push({day,dateKey:year+"-"+pad(month+1)+"-"+pad(day)});
  while(cells.length%7)cells.push(null);

  const prevMonth=month===0?11:month-1,prevYear=month===0?year-1:year;
  const nextMonth=month===11?0:month+1,nextYear=month===11?year+1:year;
  const totals={delivery:0,collection:0,pickup:0};
  for(let day=1;day<=daysInMonth;day++){const key=year+"-"+pad(month+1)+"-"+pad(day);for(const order of activeOrders){const m=rentalCalendarMovements(order.range,key);totals.delivery+=Number(m.delivery);totals.collection+=Number(m.collection);totals.pickup+=Number(m.pickup);}}

  return <div className="friendly-admin-page is-wide delivery-reference-page">
    <div className="friendly-admin-head"><div><h1>Delivery Schedule</h1><p>Click a day to view and manage its deliveries and pickups.</p></div></div>
    <details className="delivery-pickup-planning"><summary>Pickup planning · {totals.collection} event pickups this month (all drivers)</summary><p>{totals.pickup} customer counter movements and {totals.delivery} deliveries are recorded for this month. Select a calendar day to plan assignments. Time-slot capacity is not configured yet.</p>{allowed("/dashboard/dispatch")&&<Link href="/dashboard/dispatch">Open dispatch planning →</Link>}</details>
    <DriverInvite slug={organization.slug} canManage={allowed("/dashboard/drivers")}/>
    <div className="delivery-reference-actions">
      {allowed("/dashboard/dispatch")&&<Link href="/dashboard/dispatch" className="friendly-admin-secondary">Assign Drivers</Link>}
      {allowed("/dashboard/deliveries/print-contracts")&&<Link href="/dashboard/deliveries/print-contracts" target="_blank" className="friendly-admin-secondary">Print Contracts</Link>}
      {allowed("/dashboard/deliveries/print-invoices")&&<Link href="/dashboard/deliveries/print-invoices" target="_blank" className="friendly-admin-secondary">Print Invoices</Link>}
      {allowed("/dashboard/deliveries/packing-list")&&<Link href="/dashboard/deliveries/packing-list" target="_blank" className="friendly-admin-secondary">Packing List</Link>}
      {allowed("/dashboard/deliveries/product-status-report")&&<Link href="/dashboard/deliveries/product-status-report" className="friendly-admin-secondary">Product Status Report</Link>}
      {allowed("/dashboard/deliveries/product-attention-report")&&<Link href="/dashboard/deliveries/product-attention-report" className="friendly-admin-secondary">Product Attention Report</Link>}
      {allowed("/dashboard/deliveries/truck-tracker")&&<Link href={selectedDate?"/dashboard/deliveries/truck-tracker?date="+selectedDate:"/dashboard/deliveries/truck-tracker"} className="friendly-admin-secondary">Truck Tracker</Link>}
      {allowed("/dashboard/drivers")&&<Link href="/dashboard/drivers" className="friendly-admin-secondary">Manage Drivers</Link>}
    </div>
    <div className="delivery-reference-toolbar">
      {allowed("/dashboard/orders")&&<details className="delivery-search"><summary>Search &gt;&gt;</summary><form action="/dashboard/orders" method="get"><input name="q" aria-label="Search orders or customers" placeholder="Name, phone, email, or order #"/><button className="friendly-admin-secondary" type="submit">Search</button></form></details>}
      <Link href={queryHref(prevMonth,prevYear,undefined,type,status,driver)} className="friendly-admin-secondary">Prev</Link>
      <strong>{MONTHS[month]} {year}</strong>
      <Link href={queryHref(nextMonth,nextYear,undefined,type,status,driver)} className="friendly-admin-secondary">Next</Link>
      <Link href={queryHref(dates.today.getUTCMonth(),dates.today.getUTCFullYear(),undefined,type,status,driver)} className="friendly-admin-secondary">This Month</Link>
      <DeliveryFilter month={month} year={year} date={selectedDate} type={type} status={status} driver={driver} drivers={drivers}/>
    </div>
    {driver!=="all"&&<p className="friendly-admin-info">{driver==="__unavailable"?"This driver is not available in this tenant. No matching jobs are shown.":"Showing order-assigned delivery and pickup legs for the selected driver; dispatch route assignments are separate."}</p>}
    <section className="delivery-reference-calendar">
      <div className="grid grid-cols-7 border-b border-green-800 bg-[#2d6a2d]">{WEEKDAYS.map((label,index)=><div key={index} className="py-2.5 text-center text-xs font-bold text-white">{label}</div>)}</div>
      <div className="grid grid-cols-7">{cells.map((cell,index)=>{
        if(!cell)return <div key={"blank-"+index} className="delivery-reference-day is-outside"/>;
        const summary=calByDate.get(cell.dateKey),closed=closedSet.has(cell.dateKey),selected=selectedDate===cell.dateKey,today=cell.dateKey===dates.today.toISOString().slice(0,10);
        return <Link key={cell.dateKey} href={queryHref(month,year,cell.dateKey,type,status,driver)} aria-label={"Open deliveries for "+cell.dateKey} aria-current={today?"date":undefined} className={"delivery-reference-day "+(today?"is-today ":"")+(selected?"is-selected ":"")+(closed?"tenant-calendar-closed":"")}>
          <div className="tenant-calendar-cell-heading"><span>{cell.day}</span>{closed&&<span className="tenant-calendar-closed-label">Closed</span>}</div>
          {summary&&<div className="tenant-calendar-counts">{summary.delivery>0&&<span data-job-kind="delivery" className="tenant-calendar-dot is-delivery" title={summary.delivery+" deliveries"}>{summary.delivery}</span>}{summary.collection>0&&<span data-job-kind="collection" className="tenant-calendar-dot is-collection" title={summary.collection+" event pickups"}>{summary.collection}</span>}{summary.pickup>0&&<span data-job-kind="counter" className="tenant-calendar-dot is-counter" title={summary.pickup+" counter movements"}>{summary.pickup}</span>}{summary.records>0&&<span data-job-kind="record" className="tenant-calendar-dot is-record" title={summary.records+" unscheduled records"}>{summary.records}</span>}</div>}
        </Link>;
      })}</div>
    </section>
    <div className="tenant-calendar-legend"><span><i className="tenant-calendar-dot is-delivery"/>Delivery / drop-off</span><span><i className="tenant-calendar-dot is-collection"/>Pickup from event</span><span><i className="tenant-calendar-dot is-counter"/>Customer pickup / return</span><span><i className="tenant-calendar-dot is-record"/>Unscheduled records</span></div>

    {selectedDate?<section className="friendly-admin-card !p-0 overflow-hidden">
      <div className="friendly-admin-subhead"><div><h2>{new Date(selectedDate+"T12:00:00").toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric"})}</h2><p>{selectedOrders.length} scheduled order{selectedOrders.length===1?"":"s"}</p></div>{allowed("/dashboard/dispatch")&&<Link href={"/dashboard/dispatch?date="+selectedDate} className="friendly-admin-secondary !min-h-0 !px-3 !py-1">Work Route / Dispatch →</Link>}</div>
      {selectedOrders.length?<div className="divide-y divide-slate-100">{selectedOrders.map(order=>{
        const due=Math.max(0,order.totalAmount-order.amountPaid),canceled=order.status==="cancelled"||order.status==="canceled";
        const bookedOrder=isBooked(order.status),movement=bookedOrder?jobsFor(order,selectedDate):{delivery:false,collection:false,pickup:false},isCollection=movement.collection&&!movement.delivery;
        const dispatchStop=order.driverRunStops.find(stop=>dayKey(stop.driverRun.runDate,organization.timezone||"America/New_York")===selectedDate)||null;
        const dispatchStatus=dispatchStop?.status?dispatchStop.status.replaceAll("_"," "):"not started";
        return <div key={order.id} className={"p-4 "+(canceled?"opacity-60":"")}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><span className={"friendly-admin-badge "+(order.deliveryType==="pickup"?"yellow":"blue")}>{!bookedOrder?"Saved record":movement.pickup?"Customer counter":movement.delivery&&movement.collection?"Delivery & pickup":isCollection?"Pickup from event":"Delivery / drop-off"}</span>{canceled&&<span className="friendly-admin-badge gray">Canceled</span>}<Link href={"/dashboard/orders/"+order.id} className="font-bold text-[#1a6fd4] hover:underline">#{order.orderNumber}</Link><span className="font-semibold">{order.customer.firstName} {order.customer.lastName}</span></div>
              <p className="mt-2 text-xs text-slate-500">{order.deliveryAddress||order.customer.address||"No delivery address on file"}</p>
              <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-slate-500">
                <span>Status: <b className="capitalize text-slate-700">{order.status}</b></span>
                {movement.delivery&&<span>Delivery driver: <b className="text-slate-700">{order.deliveryDriver?.name||"Unassigned"}</b></span>}{movement.collection&&<span>Pickup driver: <b className="text-slate-700">{order.pickupDriver?.name||"Unassigned"}</b></span>}{dispatchStop&&<span>Route driver: <b className="text-slate-700">{dispatchStop.driverRun.driver.name}</b></span>}
                <span>Route: <b className="text-slate-700">{dispatchStop?"Stop "+dispatchStop.stopOrder:"Not assigned"}</b></span>
                <span>Route status: <b className="capitalize text-slate-700">{dispatchStatus}</b></span>
                {dispatchStop?.attentionStatus&&<span>Attention: <b className="capitalize text-amber-700">{dispatchStop.attentionStatus.replaceAll("_"," ")}</b></span>}
              </div>
            </div>
            <div className="text-right"><div className="text-sm font-extrabold">{money(order.totalAmount)}</div><div className={"text-[10px] font-bold "+(due>0?"text-red-600":"text-green-700")}>{due>0?money(due)+" due":"Paid in full"}</div><Link href={"/dashboard/orders/"+order.id} className="mt-2 inline-flex text-xs font-semibold text-[#1a6fd4] hover:underline">Open order →</Link></div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">{allowed("/dashboard/dispatch")&&movement.delivery&&!canceled&&<><AssignDriverSelect key={order.id+"-delivery-"+order.deliveryDriverId} orderId={order.id} drivers={drivers} currentDriverId={order.deliveryDriverId}/></>}{allowed("/dashboard/dispatch")&&movement.collection&&!canceled&&<AssignDriverSelect key={order.id+"-collection-"+order.pickupDriverId} orderId={order.id} drivers={drivers} currentDriverId={order.pickupDriverId} leg="collection"/>}{allowed("/dashboard/dispatch")&&bookedOrder&&<Link href={"/dashboard/dispatch?date="+selectedDate} className="text-[10px] font-bold text-[#1a6fd4] hover:underline">Route order & live status →</Link>}</div>
        </div>;
      })}</div>:<div className="friendly-admin-empty">No orders match this day and filter.</div>}
    </section>:<div className="friendly-admin-info">Choose a date on the calendar to open that day&apos;s delivery and pickup schedule.</div>}
  </div>;
}
