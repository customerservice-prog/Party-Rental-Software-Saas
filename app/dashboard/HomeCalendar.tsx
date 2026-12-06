"use client";

import Link from "next/link";
import {useMemo,useState} from "react";
import {useRouter} from "next/navigation";
import {rentalCalendarPhase,calendarDayIsClosed,rentalCalendarMovements,matchesRentalJob} from "@/lib/homeCalendarDays";
import {useTenantNavigation} from "./TenantNavigationContext";
import {tenantToolVisible} from "@/lib/tenantNavigation";

type CalendarItem={id:string;name:string;quantity:number;price:number};
type CalendarOrder={
  id:string;
  orderNumber:string;
  status:string;
  deliveryType:string;
  eventDate:string;
  eventEndDate:string|null;
  totalAmount:number;
  amountPaid:number;
  deliveryAddress:string|null;
  customerName:string;
  customerEmail:string;
  customerPhone:string|null;
  items:CalendarItem[];
};

const filters=[
  ["active","Active"],
  ["active_delivery","Active · Delivery"],
  ["active_pickup","Active · Pickup"],
  ["incomplete","Incomplete"],
  ["quote","Sent Quotes"],
  ["completed","Completed"],
  ["cancelled","Cancelled"],
  ["all","Booked orders (active & completed)"],
  ["audit","All saved records (audit)"],
] as const;
type Filter=typeof filters[number][0];
type JobFilter="all"|"delivery"|"pickup"|"collection";

const months=["January","February","March","April","May","June","July","August","September","October","November","December"];

function matches(order:CalendarOrder,filter:Filter){
  const status=order.status.toLowerCase();
  if(filter==="audit")return true;
  if(filter==="all")return ["active","confirmed","completed"].includes(status);
  if(filter==="active")return ["confirmed","active"].includes(status);
  if(filter==="active_delivery")return ["confirmed","active"].includes(status)&&order.deliveryType!=="pickup";
  if(filter==="active_pickup")return ["confirmed","active"].includes(status)&&order.deliveryType==="pickup";
  if(filter==="incomplete")return status==="pending"||status==="incomplete";
  if(filter==="quote")return status==="quote";
  if(filter==="completed")return status==="completed";
  return status==="cancelled"||status==="canceled";
}
function money(value:number){return new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(value);}
function statusLabel(status:string){return status==="pending"?"Incomplete":status==="canceled"?"Cancelled":status.replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());}

export default function HomeCalendar({year,month,orders,todayKey,closedDates=[],closedWeekdays=[]}:{year:number;month:number;orders:CalendarOrder[];todayKey?:string;closedDates?:string[];closedWeekdays?:number[]}){
  const router=useRouter(),access=useTenantNavigation();
  const monthKey=year+"-"+String(month+1).padStart(2,"0");
  const[filter,setFilter]=useState<Filter>(todayKey&&monthKey<todayKey.slice(0,7)?"all":"active");
  const[jobFilter,setJobFilter]=useState<JobFilter>("all");
  const[selectedKey,setSelectedKey]=useState<string|null>(null);
  const recordFilter=["incomplete","quote","cancelled","audit"].includes(filter);
  const filtered=useMemo(()=>orders.filter(order=>matches(order,filter)),[orders,filter]);
  const info=useMemo(()=>{
    const map=new Map<string,{delivery:number;pickup:number;collection:number;records:number;ongoing:number}>();
    // Bounded to the visible month, including orders that began last month.
    const daysInMonth=new Date(year,month+1,0).getDate();
    for(let day=1;day<=daysInMonth;day++){
      const key=monthKey+"-"+String(day).padStart(2,"0"),value={delivery:0,pickup:0,collection:0,records:0,ongoing:0};
      for(const order of filtered){
        if(recordFilter){if(jobFilter==="all"&&order.eventDate.slice(0,10)===key)value.records++;continue;}
        if(!matchesRentalJob(order,key,jobFilter))continue;
        const movement=rentalCalendarMovements(order,key);
        if(movement.delivery&&(jobFilter==="all"||jobFilter==="delivery"))value.delivery++;
        if(movement.collection&&(jobFilter==="all"||jobFilter==="collection"))value.collection++;
        if(movement.pickup&&(jobFilter==="all"||jobFilter==="pickup"))value.pickup++;
        if(movement.ongoing&&jobFilter==="all")value.ongoing++;
      }
      if(value.delivery||value.pickup||value.collection||value.records||value.ongoing)map.set(key,value);
    }
    return map;
  },[filtered,year,month,monthKey,jobFilter,recordFilter]);
  const dayOrders=useMemo(()=>selectedKey?filtered.filter(order=>{if(recordFilter)return jobFilter==="all"&&order.eventDate.slice(0,10)===selectedKey;if(rentalCalendarPhase(order,selectedKey)===null||!matchesRentalJob(order,selectedKey,jobFilter))return false;const m=rentalCalendarMovements(order,selectedKey);return m.delivery||m.collection||m.pickup||m.ongoing&&jobFilter==="all";}):[],[filtered,selectedKey,jobFilter,recordFilter]);
  const first=new Date(year,month,1),start=first.getDay(),days=new Date(year,month+1,0).getDate(),count=Math.ceil((start+days)/7)*7;
  const localToday=new Date();
  const today=todayKey||localToday.getFullYear()+"-"+String(localToday.getMonth()+1).padStart(2,"0")+"-"+String(localToday.getDate()).padStart(2,"0");
  const cells=Array.from({length:count},(_,index)=>{
    const day=index-start+1,inMonth=day>=1&&day<=days,key=year+"-"+String(month+1).padStart(2,"0")+"-"+String(day).padStart(2,"0");
    return{day,inMonth,key,isToday:key===today,isClosed:inMonth&&calendarDayIsClosed(key,closedDates,closedWeekdays),info:info.get(key)};
  });
  function go(nextYear:number,nextMonth:number){
    if(nextMonth<0){nextMonth=11;nextYear--;}
    if(nextMonth>11){nextMonth=0;nextYear++;}
    setSelectedKey(null);
    const key=nextYear+"-"+String(nextMonth+1).padStart(2,"0");if(key<today.slice(0,7))setFilter("all");
    router.push("/dashboard?year="+nextYear+"&month="+nextMonth);
  }
  const selectedDate=selectedKey?new Date(selectedKey+"T12:00:00"):null;

  return <div className="tenant-reference-calendar">
    <label className="tenant-calendar-job-filter">Job type
      <select aria-label="Calendar job type" value={jobFilter} onChange={e=>setJobFilter(e.target.value as JobFilter)}>
        <option value="all">All jobs</option>
        <option value="delivery">Delivery / drop-off</option>
        <option value="collection">Pickup from event</option>
        <option value="pickup">Customer pickup / return</option>
      </select>
    </label>
    <div className="tenant-calendar-body">
      <div className="tenant-calendar-toolbar">
        <button type="button" onClick={()=>go(year,month-1)} className="tenant-calendar-arrow" aria-label="Previous month">‹</button>
        <div className="tenant-calendar-month-controls">
          <button type="button" className="tenant-calendar-today" onClick={()=>{setFilter("active");setJobFilter("all");go(Number(today.slice(0,4)),Number(today.slice(5,7))-1)}}>Today</button>
          <select aria-label="Calendar month" value={month} onChange={e=>go(year,+e.target.value)}>{months.map((label,index)=><option key={label} value={index}>{label}</option>)}</select>
          <select aria-label="Calendar year" value={year} onChange={e=>go(+e.target.value,month)}>{Array.from({length:9},(_,index)=>year-4+index).map(value=><option key={value}>{value}</option>)}</select>
        </div>
        <button type="button" onClick={()=>go(year,month+1)} className="tenant-calendar-arrow" aria-label="Next month">›</button>
      </div>
      <div className="tenant-calendar-status-row"><select aria-label="Calendar order status" value={filter} onChange={e=>{setFilter(e.target.value as Filter);setSelectedKey(null);if(["incomplete","quote","cancelled","audit"].includes(e.target.value))setJobFilter("all");}}>{filters.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div>
      <div className="tenant-calendar-weekdays">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(day=><div key={day}>{day}</div>)}</div>
      <div className="tenant-calendar-grid">{cells.map(cell=><button type="button" key={cell.key} disabled={!cell.inMonth} onClick={()=>cell.inMonth&&setSelectedKey(cell.key)} data-calendar-date={cell.inMonth?cell.key:undefined} aria-current={cell.isToday?"date":undefined} aria-label={cell.inMonth?"Open orders for "+cell.key:undefined} className={"tenant-calendar-cell "+(!cell.inMonth?"is-outside ":"")+(cell.isToday?"is-today ":"")+(cell.isClosed?"tenant-calendar-closed":"")}>
        <div className="tenant-calendar-cell-heading"><span className="tenant-calendar-day-number">{cell.inMonth?cell.day:""}</span>{cell.isClosed&&<span className="tenant-calendar-closed-label">Closed</span>}</div>
        {cell.inMonth&&cell.info&&<div className="tenant-calendar-counts">
          {cell.info.collection>0&&<span data-job-kind="collection" className="tenant-calendar-dot is-collection" title={cell.info.collection+" pickups from event"} aria-label={cell.info.collection+" pickups from event"}>{cell.info.collection}</span>}
          {cell.info.delivery>0&&<span data-job-kind="delivery" className="tenant-calendar-dot is-delivery" title={cell.info.delivery+" deliveries"} aria-label={cell.info.delivery+" deliveries"}>{cell.info.delivery}</span>}
          {cell.info.pickup>0&&<span data-job-kind="counter" className="tenant-calendar-dot is-counter" title={cell.info.pickup+" customer counter pickups / returns"} aria-label={cell.info.pickup+" customer counter pickups / returns"}>{cell.info.pickup}</span>}
          {cell.info.ongoing>0&&<span data-job-kind="ongoing" className="tenant-calendar-dot is-ongoing" title={cell.info.ongoing+" rentals in progress"} aria-label={cell.info.ongoing+" rentals in progress"}>{cell.info.ongoing}</span>}
          {cell.info.records>0&&<span data-job-kind="record" className="tenant-calendar-dot is-record" title={cell.info.records+" saved records"} aria-label={cell.info.records+" saved records"}>{cell.info.records}</span>}
        </div>}
      </button>)}</div>
      <div className="tenant-calendar-legend"><span><i className="tenant-calendar-dot is-delivery"/>Delivery</span><span><i className="tenant-calendar-dot is-collection"/>Pickup from event</span><span><i className="tenant-calendar-dot is-counter"/>Customer pickup / return</span><span><i className="tenant-calendar-dot is-ongoing"/>Rental in progress</span><span><i className="tenant-calendar-dot is-record"/>Saved records (audit)</span></div>
    </div>

    {selectedKey&&<div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/50 p-4" onClick={()=>setSelectedKey(null)}>
      <div className="my-8 w-full max-w-5xl overflow-hidden rounded-lg bg-slate-50 shadow-2xl" onClick={event=>event.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div><h2 className="text-lg font-bold text-slate-900">Orders for {selectedDate?.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric"})}</h2><p className="mt-1 text-xs text-slate-500">{dayOrders.length} matching {dayOrders.length===1?"order":"orders"} · {filters.find(([key])=>key===filter)?.[1]} · {jobFilter==="all"?"All jobs":jobFilter==="pickup"?"Customer pickup / return":jobFilter==="collection"?"Pickup from event":"Delivery / drop-off"}</p></div>
          <button onClick={()=>setSelectedKey(null)} className="px-2 text-2xl font-bold text-slate-400 hover:text-slate-700" aria-label="Close day orders">×</button>
        </div>
        <div className="p-4">
          {!dayOrders.length?<div className="rounded border border-slate-200 bg-white p-8 text-center text-sm text-slate-400">No orders match this date and filter.</div>:<div className="grid gap-4 lg:grid-cols-2">{dayOrders.map(order=>{
            const booked=["active","confirmed","completed"].includes(order.status.toLowerCase()),due=Math.max(0,order.totalAmount-order.amountPaid),paid=booked&&due<=0.01&&order.totalAmount>0;const phase=rentalCalendarPhase(order,selectedKey);const movement=rentalCalendarMovements(order,selectedKey);const collection=movement.collection&&(jobFilter==="collection"||!movement.delivery);
            return <article key={order.id} className={"overflow-hidden rounded-lg border-2 border-l-[6px] bg-white shadow-sm "+(!booked?"border-slate-400":order.deliveryType==="pickup"?"border-rose-300":collection?"border-blue-400":"border-emerald-400")}>
              <div className={"flex items-center justify-between gap-3 px-4 py-2 "+(!booked?"bg-slate-100 text-slate-700":order.deliveryType==="pickup"?"bg-rose-50 text-rose-900":collection?"bg-blue-50 text-blue-900":"bg-emerald-50 text-emerald-900")}>
                <Link href={"/dashboard/orders/"+order.id} className="font-bold hover:underline">Order #{order.orderNumber}</Link>
                <span className="rounded bg-white/70 px-2 py-1 text-[10px] font-bold uppercase">{!booked?"Saved record — not a scheduled job":phase==="continues"?"Rental continues":order.deliveryType==="pickup"?(phase==="ends"?"Customer return":order.eventEndDate?.slice(0,10)===order.eventDate.slice(0,10)||!order.eventEndDate?"Customer pickup & return":"Customer pickup"):collection?"Pickup from event":movement.delivery&&movement.collection&&jobFilter==="all"?"Delivery & pickup":"Delivery"}</span>
              </div>
              <div className="p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div><Link href={"/dashboard/orders/"+order.id} className="font-semibold text-[#1a6fd4] hover:underline">{order.customerName}</Link><div className="mt-1 text-[10px] font-bold uppercase text-slate-400">{statusLabel(order.status)}</div></div>
                  <span className={"rounded px-2 py-1 text-xs font-bold "+(paid?"bg-green-100 text-green-700":"bg-amber-100 text-amber-800")}>{paid?"Paid in full":!booked?"Not a confirmed booking":order.totalAmount<=0?"No balance": "Paid "+money(order.amountPaid)+" / "+money(order.totalAmount)}</span>
                </div>
                {order.items.length>0&&<ul className="mb-3 space-y-1 text-sm text-slate-700">{order.items.slice(0,6).map(item=><li key={item.id}>{item.name} × {item.quantity}{item.price>0&&<span className="text-slate-400"> · {money(item.price*item.quantity)}</span>}</li>)}{order.items.length>6&&<li className="text-xs text-slate-400">+ {order.items.length-6} more line items</li>}</ul>}
                <div className="space-y-1 text-xs text-slate-500">
                  {order.deliveryAddress&&<div>{order.deliveryAddress}</div>}
                  {order.customerPhone&&<div><a href={"tel:"+order.customerPhone} className="hover:underline">{order.customerPhone}</a></div>}
                  {order.customerEmail&&<div><a href={"mailto:"+order.customerEmail} className="hover:underline">{order.customerEmail}</a></div>}
                </div>
                {booked&&due>0.01&&<p className="mt-3 text-sm font-bold text-red-600">Due: {money(due)}</p>}
                <div className="mt-4 flex flex-wrap gap-2"><Link href={"/dashboard/orders/"+order.id} className="friendly-admin-primary">Open Order</Link><Link href={"/dashboard/orders/"+order.id+"/fulfillment"} className="friendly-admin-secondary">Fulfillment</Link></div>
              </div>
            </article>;
          })}</div>}
          <div className="flex flex-wrap items-center gap-4 pt-4">{tenantToolVisible("/dashboard/orders/new",access)&&<Link href={"/dashboard/orders/new?date="+selectedKey} className="friendly-admin-primary">+ New order / quote for this date</Link>}<Link href={"/dashboard/scheduling?year="+year+"&month="+month+"&date="+selectedKey} className="text-sm font-semibold text-[#1a6fd4] hover:underline">Open full Scheduling page →</Link></div>
        </div>
      </div>
    </div>}
  </div>;
}
