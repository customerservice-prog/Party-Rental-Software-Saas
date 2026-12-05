"use client";

import Link from "next/link";
import {useMemo,useState} from "react";
import {useRouter} from "next/navigation";
import {rentalCalendarPhase,calendarDayIsClosed} from "@/lib/homeCalendarDays";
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
  ["booked","Booked orders (active & completed)"],
  ["active","Active"],
  ["active_delivery","Active-Deliver"],
  ["active_pickup","Active-Customer Pickup"],
  ["incomplete","Incomplete"],
  ["quote","Sent Quotes"],
  ["completed","Completed"],
  ["cancelled","Canceled"],
  ["all","All saved records (audit)"],
] as const;
type Filter=typeof filters[number][0];
type JobFilter="all"|"delivery"|"event_pickup"|"pickup";

const months=["January","February","March","April","May","June","July","August","September","October","November","December"];

function matches(order:CalendarOrder,filter:Filter){
  const status=order.status.toLowerCase();
  if(filter==="all")return true;
  if(filter==="booked")return ["confirmed","active","completed"].includes(status);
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
  const filtered=useMemo(()=>orders.filter(order=>matches(order,filter)&&(jobFilter==="all"||(jobFilter==="pickup"?order.deliveryType==="pickup":order.deliveryType!=="pickup"))),[orders,filter,jobFilter]);
  const info=useMemo(()=>{
    const map=new Map<string,{delivery:number;eventPickup:number;counter:number;ongoing:number}>();
    // Bounded to the visible month, including orders that began last month.
    // Green: delivery starts. Blue: a delivered rental ends (pickup from event).
    // Red: customer pickup or return at the tenant's location.
    const daysInMonth=new Date(year,month+1,0).getDate();
    for(let day=1;day<=daysInMonth;day++){
      const key=monthKey+"-"+String(day).padStart(2,"0"),value={delivery:0,eventPickup:0,counter:0,ongoing:0};
      for(const order of filtered){
        const phase=rentalCalendarPhase(order,key);
        if(!phase)continue;
        if(phase==="continues"){value.ongoing++;continue;}
        if(order.deliveryType==="pickup"){if(jobFilter==="all"||jobFilter==="pickup")value.counter++;continue;}
        if(phase==="start"&&(jobFilter==="all"||jobFilter==="delivery"))value.delivery++;
        if(phase==="ends"&&(jobFilter==="all"||jobFilter==="event_pickup"))value.eventPickup++;
      }
      if(value.delivery||value.eventPickup||value.counter||value.ongoing)map.set(key,value);
    }
    return map;
  },[filtered,year,month,monthKey,jobFilter]);
  const dayOrders=useMemo(()=>selectedKey?filtered.filter(order=>rentalCalendarPhase(order,selectedKey)!==null):[],[filtered,selectedKey]);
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

  const jobLabel=jobFilter==="all"?"All jobs":jobFilter==="delivery"?"Delivery / drop-off":jobFilter==="event_pickup"?"Pickup from event":"Customer pickup / return";
  return <div className="bg-white">
    <div className="flex flex-wrap items-center gap-3 px-3 pt-3 sm:px-4">
      <label className="flex items-center gap-3 text-xs font-bold text-slate-700">Job type
        <select aria-label="Calendar job type" value={jobFilter} onChange={e=>setJobFilter(e.target.value as JobFilter)} className="min-w-[220px] rounded border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800">
          <option value="all">All jobs</option>
          <option value="delivery">Green · Delivery / drop-off</option>
          <option value="event_pickup">Blue · Pickup from event</option>
          <option value="pickup">Red · Customer pickup / return</option>
        </select>
      </label>
      <span className="ml-auto text-[11px] font-bold text-slate-500">{filtered.length} order{filtered.length===1?"":"s"}</span>
    </div>

    <div className="mt-3 flex items-center gap-2 border-y border-slate-100 bg-slate-50/70 px-3 py-3 sm:px-4">
      <button onClick={()=>go(year,month-1)} className="flex h-9 w-9 items-center justify-center rounded text-xl text-slate-500 hover:bg-white" aria-label="Previous month">‹</button>
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-2">
        <button type="button" className="rounded border-2 border-green-700 bg-white px-3 py-1.5 text-xs font-bold text-green-800" onClick={()=>{setFilter("active");setJobFilter("all");go(Number(today.slice(0,4)),Number(today.slice(5,7))-1)}}>Today</button>
        <select aria-label="Calendar month" value={month} onChange={e=>go(year,+e.target.value)} className="rounded border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800">{months.map((label,index)=><option key={label} value={index}>{label}</option>)}</select>
        <select aria-label="Calendar year" value={year} onChange={e=>go(+e.target.value,month)} className="rounded border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800">{Array.from({length:9},(_,index)=>year-4+index).map(value=><option key={value}>{value}</option>)}</select>
      </div>
      <button onClick={()=>go(year,month+1)} className="flex h-9 w-9 items-center justify-center rounded text-xl text-slate-500 hover:bg-white" aria-label="Next month">›</button>
    </div>

    <div className="border-b border-slate-100 px-3 py-2.5 sm:px-4">
      <select aria-label="Calendar order status" value={filter} onChange={e=>setFilter(e.target.value as Filter)} className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">{filters.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
    </div>

    <div className="grid grid-cols-7 border-b border-slate-200 bg-white text-center text-xs font-semibold text-slate-500">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(day=><div key={day} className="py-2.5">{day}</div>)}</div>
    <div className="grid grid-cols-7">{cells.map(cell=><button type="button" key={cell.key} disabled={!cell.inMonth} onClick={()=>cell.inMonth&&setSelectedKey(cell.key)} aria-label={cell.inMonth?"Open orders for "+cell.key:undefined} className={"relative min-h-[76px] border-b border-r border-slate-100 p-2 text-left transition hover:bg-green-50/50 disabled:cursor-default sm:min-h-[92px] "+(!cell.inMonth?"bg-slate-50/60 ":"")+(cell.isToday?"outline outline-2 -outline-offset-2 outline-blue-600":"")+(cell.isClosed?" tenant-calendar-closed":"")}>
      {cell.isClosed&&<span className="tenant-calendar-closed-label">Closed</span>}
      <div className="text-xs font-semibold text-slate-700">{cell.inMonth?cell.day:""}</div>
      {cell.inMonth&&cell.info&&<div className="mt-1.5 flex flex-wrap items-center gap-1">
        {cell.info.delivery>0&&<span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-green-500 px-1.5 text-[11px] font-bold text-white" aria-label={cell.info.delivery+" delivery / drop-off"}>{cell.info.delivery}</span>}
        {cell.info.eventPickup>0&&<span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-blue-600 px-1.5 text-[11px] font-bold text-white" aria-label={cell.info.eventPickup+" pickup from event"}>{cell.info.eventPickup}</span>}
        {cell.info.counter>0&&<span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white" aria-label={cell.info.counter+" customer pickup / return"}>{cell.info.counter}</span>}
        {cell.info.ongoing>0&&<span className="tenant-calendar-range" aria-label={cell.info.ongoing+" continuing rentals"}>{cell.info.ongoing}<span className="hidden sm:inline"> ongoing</span></span>}
      </div>}
    </button>)}</div>

    <div className="space-y-2 px-3 py-3 text-xs text-slate-600 sm:px-4">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex items-center gap-1.5"><i className="h-3 w-3 border-2 border-green-600"/>Delivery / drop-off</span>
        <span className="flex items-center gap-1.5"><i className="h-3 w-3 border-2 border-blue-600"/>Pickup from event</span>
        <span className="flex items-center gap-1.5"><i className="h-3 w-3 border-2 border-red-600"/>Customer pickup / return</span>
      </div>
      <p>Only booked deliveries, event pickups and customer pickups are colored. Multi-day rentals show as ongoing between their start and end dates. Quotes, unfinished checkouts and canceled records appear only when you choose that status.</p>
    </div>

    {selectedKey&&<div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/50 p-4" onClick={()=>setSelectedKey(null)}>
      <div className="my-8 w-full max-w-5xl overflow-hidden rounded-lg bg-slate-50 shadow-2xl" onClick={event=>event.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <div><h2 className="text-lg font-bold text-slate-900">Orders for {selectedDate?.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric"})}</h2><p className="mt-1 text-xs text-slate-500">{dayOrders.length} matching {dayOrders.length===1?"order":"orders"} · {filters.find(([key])=>key===filter)?.[1]} · {jobLabel}</p></div>
          <button onClick={()=>setSelectedKey(null)} className="px-2 text-2xl font-bold text-slate-400 hover:text-slate-700" aria-label="Close day orders">×</button>
        </div>
        <div className="p-4">
          {!dayOrders.length?<div className="rounded border border-slate-200 bg-white p-8 text-center text-sm text-slate-400">No orders match this date and filter.</div>:<div className="grid gap-4 lg:grid-cols-2">{dayOrders.map(order=>{
            const booked=["active","confirmed","completed"].includes(order.status.toLowerCase()),due=Math.max(0,order.totalAmount-order.amountPaid),paid=booked&&due<=0.01&&order.totalAmount>0;const phase=rentalCalendarPhase(order,selectedKey);
            return <article key={order.id} className={"overflow-hidden rounded-lg border-2 border-l-[6px] bg-white shadow-sm "+(order.deliveryType==="pickup"?"border-rose-300":"border-emerald-400")}>
              <div className={"flex items-center justify-between gap-3 px-4 py-2 "+(order.deliveryType==="pickup"?"bg-rose-50 text-rose-900":"bg-emerald-50 text-emerald-900")}>
                <Link href={"/dashboard/orders/"+order.id} className="font-bold hover:underline">Order #{order.orderNumber}</Link>
                <span className="rounded bg-white/70 px-2 py-1 text-[10px] font-bold uppercase">{phase==="ends"?"Rental ends":phase==="continues"?"Rental continues":order.deliveryType==="pickup"?"Customer Pickup":"Delivery"}</span>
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
