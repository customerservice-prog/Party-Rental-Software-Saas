"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {matchesRentalJob,rentalCalendarMovements} from "@/lib/homeCalendarDays";

type OrderLite = {
  id: string;
  orderNumber: string;
  status: string;
  deliveryType: string;
  eventDate: string;
  eventEndDate: string | null;
  createdAt: string;
  createdDay: string;
  customerName: string;
  customerId: string;
  customerEmail: string | null;
  customerPhone: string | null;
  subtotal: number;
  deliveryFee: number;
  taxAmount: number;
  totalAmount: number;
  amountPaid: number;
  deliveryAddress: string | null;
  internalNotes: string | null;
  items: Array<{ name: string; quantity: number; price: number }>;
  contractSigned: boolean;
};

type BusinessHour = {
  dayOfWeek: number;
  isClosed: boolean;
  openTime: string | null;
  closeTime: string | null;
};

const FILTERS = [
  { key: "all", label: "Booked orders (active & completed)" },
  { key: "active", label: "Active" },
  { key: "active-deliver", label: "Active - Deliver" },
  { key: "active-pickup", label: "Active - Customer Pickup" },
  { key: "incomplete", label: "Incomplete" },
  { key: "quote", label: "Sent Quotes" },
  { key: "canceled", label: "Canceled" },
  { key: "created", label: "Orders created (by date created)" },
  { key: "audit", label: "All saved records (audit)" },
] as const;

type FilterKey = typeof FILTERS[number]["key"];
type JobFilter="all"|"delivery"|"pickup"|"collection";

function matchesFilter(order: OrderLite, filter: FilterKey) {
  switch (filter) {
    case "all":
      return ["active","confirmed","completed"].includes(order.status.toLowerCase());
    case "active":
      return order.status === "active" || order.status === "confirmed";
    case "active-deliver":
      return (order.status === "active" || order.status === "confirmed") && order.deliveryType === "delivery";
    case "active-pickup":
      return (order.status === "active" || order.status === "confirmed") && order.deliveryType === "pickup";
    case "incomplete":
      return order.status === "pending" || order.status === "incomplete";
    case "quote":
      return order.status === "quote";
    case "canceled":
      return order.status === "canceled" || order.status === "cancelled";
    case "created":
    case "audit":
      return true;
    default:
      return false;
  }
}

function dateKey(iso: string) {
  return iso.slice(0, 10);
}

function currency(amount: number) {
  return "$" + amount.toFixed(2);
}

export default function SchedulingCalendar({
  year,
  month,
  initialSelectedDay,
  todayKey,
  canBook,
  businessHours,
  closedDates,
  ordersByEventDate,
  ordersByCreatedAt,
}: {
  year: number;
  month: number;
  initialSelectedDay: string | null;
  todayKey: string;
  canBook: boolean;
  businessHours: BusinessHour[];
  closedDates: string[];
  ordersByEventDate: OrderLite[];
  ordersByCreatedAt: OrderLite[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterKey>("all");
  const [jobFilter,setJobFilter]=useState<JobFilter>("all");
  const [selectedDay, setSelectedDay] = useState<string | null>(initialSelectedDay);
  const [taskDrafts, setTaskDrafts] = useState<Record<string, string>>({});
  const [savingTaskFor, setSavingTaskFor] = useState<string | null>(null);


  const closedSet = useMemo(() => new Set(closedDates.map(dateKey)), [closedDates]);
  const businessHoursByDay = useMemo(() => {
    const map = new Map<number, BusinessHour>();
    businessHours.forEach((bh) => map.set(bh.dayOfWeek, bh));
    return map;
  }, [businessHours]);

  const activeOrders = filter === "created" ? ordersByCreatedAt : ordersByEventDate;
  const groupField = filter === "created" ? "createdAt" : "eventDate";
  const recordFilter=["created","incomplete","quote","canceled","audit"].includes(filter);

  const ordersByDay = useMemo(() => {
    const map = new Map<string, OrderLite[]>();
    activeOrders
      .filter((order) => matchesFilter(order, filter))
      .forEach((order) => {
        const keys:string[]=[];
        if(recordFilter){
          keys.push(groupField==="createdAt"?order.createdDay:dateKey(order.eventDate));
        }else{
          const startKey=dateKey(order.eventDate),endKey=dateKey(order.eventEndDate||order.eventDate);
          const visibleStart=new Date(Date.UTC(year,month,1)),visibleEnd=new Date(Date.UTC(year,month+1,0,23,59,59));
          let cursor=new Date(Math.max(+new Date(startKey+"T12:00:00Z"),+visibleStart+12*3600000)),guard=0;
          const endDate=new Date(Math.min(+new Date((endKey<startKey?startKey:endKey)+"T12:00:00Z"),+visibleEnd));
          while(cursor<=endDate&&guard<370){
            keys.push(cursor.toISOString().slice(0,10));
            cursor=new Date(cursor.getTime()+86400000);
            guard++;
          }
        }
        for(const key of keys){
          if(recordFilter){if(jobFilter!=="all")continue;}else{
            if(!matchesRentalJob(order,key,jobFilter))continue;
            const movement=rentalCalendarMovements(order,key);
            if(!movement.delivery&&!movement.collection&&!movement.pickup&&!(movement.ongoing&&jobFilter==="all"))continue;
          }
          const list = map.get(key) || [];
          list.push(order);
          map.set(key, list);
        }
      });
    return map;
  }, [activeOrders, filter, groupField, jobFilter,recordFilter,year,month]);

  const firstOfMonth = new Date(Date.UTC(year, month, 1));
  const startWeekday = firstOfMonth.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

  const cells = Array.from({ length: totalCells }, (_, i) => {
    const dayNum = i - startWeekday + 1;
    const cellDate = new Date(Date.UTC(year, month, dayNum));
    const inMonth = dayNum >= 1 && dayNum <= daysInMonth;
    const key = cellDate.toISOString().slice(0, 10);
    const dow = cellDate.getUTCDay();
    const bh = businessHoursByDay.get(dow);
    const isClosed = closedSet.has(key) || (bh ? bh.isClosed : false);
    const isWeekend = dow === 0 || dow === 6;
    const isToday = key === todayKey;
    const dayOrders = ordersByDay.get(key) || [];
    const counts={delivery:0,collection:0,pickup:0,records:0,ongoing:0};
    for(const order of dayOrders){if(recordFilter){counts.records++;continue;}const m=rentalCalendarMovements(order,key);if(m.delivery&&(jobFilter==="all"||jobFilter==="delivery"))counts.delivery++;if(m.collection&&(jobFilter==="all"||jobFilter==="collection"))counts.collection++;if(m.pickup&&(jobFilter==="all"||jobFilter==="pickup"))counts.pickup++;if(m.ongoing&&jobFilter==="all")counts.ongoing++;}
    return { key, cellDate, inMonth, isClosed, isWeekend, isToday, dayOrders, counts };
  });

  function goToMonth(nextYear:number,nextMonth:number) {
    const next = new Date(Date.UTC(nextYear,nextMonth,1));
    const y=next.getUTCFullYear(),m=next.getUTCMonth();
    if(y<2000||y>2100)return;
    setSelectedDay(null);
    router.push("/dashboard/scheduling?year=" + y + "&month=" + m);
  }

  async function addTask(order: OrderLite) {
    const title = taskDrafts[order.id];
    if (!title || !title.trim()) return;
    setSavingTaskFor(order.id);
    try {
      await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          orderId: order.id,
          customerId: order.customerId,
        }),
      });
      setTaskDrafts((prev) => ({ ...prev, [order.id]: "" }));
    } finally {
      setSavingTaskFor(null);
    }
  }

  const selectedOrders = selectedDay ? ordersByDay.get(selectedDay) || [] : [];
  const monthNames=Array.from({length:12},(_,m)=>new Date(Date.UTC(2026,m,1)).toLocaleDateString("en-US",{month:"long",timeZone:"UTC"}));
  const years=Array.from({length:Math.min(2100,Math.max(year,Number(todayKey.slice(0,4))+2))-2000+1},(_,i)=>2000+i);

  return (
    <div className="tenant-reference-calendar tenant-scheduling-calendar">
      <label className="tenant-calendar-job-filter">Job type
        <select aria-label="Calendar job type" data-coach="calendar-filter" value={jobFilter} onChange={e=>setJobFilter(e.target.value as JobFilter)}>
          <option value="all">All jobs</option><option value="delivery">Delivery / drop-off</option><option value="collection">Pickup from event</option><option value="pickup">Customer pickup / return</option>
        </select>
      </label>
      <div className="tenant-calendar-body">
        <div className="tenant-calendar-toolbar">
          <button type="button" aria-label="Previous month" className="tenant-calendar-arrow" onClick={()=>goToMonth(year,month-1)}>‹</button>
          <div className="tenant-calendar-month-controls">
            <button type="button" className="tenant-calendar-today" onClick={()=>goToMonth(Number(todayKey.slice(0,4)),Number(todayKey.slice(5,7))-1)}>Today</button>
            <select aria-label="Calendar month" value={month} onChange={e=>goToMonth(year,+e.target.value)}>{monthNames.map((label,i)=><option key={i} value={i}>{label}</option>)}</select>
            <select aria-label="Calendar year" value={year} onChange={e=>goToMonth(+e.target.value,month)}>{years.map(y=><option key={y} value={y}>{y}</option>)}</select>
          </div>
          <button type="button" aria-label="Next month" className="tenant-calendar-arrow" onClick={()=>goToMonth(year,month+1)}>›</button>
        </div>
        <div className="tenant-calendar-status-row"><select aria-label="Calendar order status" value={filter} onChange={e=>{setFilter(e.target.value as FilterKey);setSelectedDay(null);if(["created","incomplete","quote","canceled","audit"].includes(e.target.value))setJobFilter("all");}}>{FILTERS.map(f=><option key={f.key} value={f.key}>{f.label}</option>)}</select></div>
        <div className="tenant-calendar-weekdays">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d=><div key={d}>{d}</div>)}</div>
        <div className="tenant-calendar-grid">{cells.map(cell=><button type="button" key={cell.key} disabled={!cell.inMonth} onClick={()=>setSelectedDay(cell.key)} data-calendar-date={cell.inMonth?cell.key:undefined} aria-current={cell.isToday?"date":undefined} aria-label={cell.inMonth?"Open orders for "+cell.key:undefined} className={"tenant-calendar-cell "+(!cell.inMonth?"is-outside ":"")+(cell.isToday?"is-today ":"")+(cell.isClosed?"tenant-calendar-closed ":"")+(selectedDay===cell.key?"is-selected":"")}>
          <div className="tenant-calendar-cell-heading"><span className="tenant-calendar-day-number">{cell.inMonth?cell.cellDate.getUTCDate():""}</span>{cell.inMonth&&cell.isClosed&&<span className="tenant-calendar-closed-label">Closed</span>}</div>
          {cell.inMonth&&<div className="tenant-calendar-counts">
            {cell.counts.delivery>0&&<span data-job-kind="delivery" className="tenant-calendar-dot is-delivery" title={cell.counts.delivery+" deliveries"}>{cell.counts.delivery}</span>}
            {cell.counts.collection>0&&<span data-job-kind="collection" className="tenant-calendar-dot is-collection" title={cell.counts.collection+" pickups from event"}>{cell.counts.collection}</span>}
            {cell.counts.pickup>0&&<span data-job-kind="counter" className="tenant-calendar-dot is-counter" title={cell.counts.pickup+" customer pickup / return"}>{cell.counts.pickup}</span>}
            {cell.counts.ongoing>0&&<span data-job-kind="ongoing" className="tenant-calendar-dot is-ongoing" title={cell.counts.ongoing+" rentals in progress"}>{cell.counts.ongoing}</span>}
            {cell.counts.records>0&&<span data-job-kind="record" className="tenant-calendar-dot is-record" title={cell.counts.records+" saved records"}>{cell.counts.records}</span>}
          </div>}
        </button>)}</div>
        <div className="tenant-calendar-legend"><span><i className="tenant-calendar-dot is-delivery"/>Delivery / drop-off</span><span><i className="tenant-calendar-dot is-collection"/>Pickup from event</span><span><i className="tenant-calendar-dot is-counter"/>Customer pickup / return</span><span><i className="tenant-calendar-dot is-ongoing"/>Rental in progress</span><span><i className="tenant-calendar-dot is-record"/>Saved records (audit)</span><p>Only booked delivery, pickup and customer counter movements are colored. Unfinished checkouts, quotes and canceled records require an explicit audit filter.</p></div>
      </div>

      {selectedDay && (
        <div className="mt-4 border rounded-lg p-4 bg-white shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">
              Orders on{" "}
              {new Date(selectedDay + "T00:00:00").toLocaleDateString("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </h2>
            <div className="flex items-center gap-2">
              {canBook&&<Link href={`/dashboard/orders/new?date=${selectedDay}`} className="friendly-admin-primary">+ BOOK</Link>}
              <button onClick={() => setSelectedDay(null)} className="text-sm text-gray-500 hover:underline">
                Close
              </button>
            </div>
          </div>

          {selectedOrders.length === 0 && (
            <p className="text-sm text-gray-500">No orders match the current filter for this day.</p>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {selectedOrders.map((order) => {
              const balanceDue = order.totalAmount - order.amountPaid;
              const movement=selectedDay?rentalCalendarMovements(order,selectedDay):null;
              return (
                <div key={order.id} className="border rounded-md overflow-hidden">
                  <div className="bg-[#2d6a2d] text-white text-sm px-3 py-2 flex items-center justify-between">
                    <span className="font-medium">Order #{order.orderNumber}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-white/20">
                      {order.contractSigned ? "Signed" : "Unsigned"}
                    </span>
                  </div>
                  <div className="p-3 text-sm space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{order.customerName}</span>
                      <span className="font-semibold text-gray-500">{recordFilter?"Order record":movement?.pickup?"Customer counter":movement?.collection&&(!movement.delivery||jobFilter==="collection")?"Pickup from event":movement?.delivery?"Delivery / drop-off":"Rental in progress"}</span>
                    </div>
                    <div className="text-xs text-gray-500">
                      {new Date(order.eventDate).toLocaleDateString("en-US",{timeZone:"UTC"})}
                      {order.eventEndDate ? " – " + new Date(order.eventEndDate).toLocaleDateString("en-US",{timeZone:"UTC"}) : ""} · Time not confirmed
                    </div>
                    {order.deliveryAddress && order.deliveryType!=="pickup" && <div className="rounded-md bg-slate-50 px-2 py-1.5 text-xs text-slate-600"><b>Delivery:</b> {order.deliveryAddress}</div>}
                    {order.items.length>0 && <ul className="space-y-1 rounded-md border border-slate-100 bg-white p-2 text-xs text-slate-700">
                      {order.items.map((item,index)=><li key={index} className="flex items-center justify-between gap-3"><span>{item.name} × {item.quantity}</span><span className="text-slate-400">{currency(item.price*item.quantity)}</span></li>)}
                    </ul>}
                    {order.internalNotes && <div className="whitespace-pre-wrap rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900"><b>Internal notes:</b> {order.internalNotes}</div>}

                    <div className="flex gap-3 text-xs">
                      {order.customerPhone && (
                        <a href={"tel:" + order.customerPhone} className="text-[#1a6fd4] hover:underline">
                          Call
                        </a>
                      )}
                      {order.customerEmail && (
                        <a href={"mailto:" + order.customerEmail} className="text-[#1a6fd4] hover:underline">
                          Email
                        </a>
                      )}
                      <Link href={`/dashboard/orders/${order.id}`} className="text-[#1a6fd4] hover:underline">
                        View order
                      </Link>
                    </div>

                    <div className="grid grid-cols-2 gap-y-1 text-xs border-t pt-2">
                      <span className="text-gray-500">Subtotal</span>
                      <span className="text-right">{currency(order.subtotal)}</span>
                      <span className="text-gray-500">Delivery fee</span>
                      <span className="text-right">{currency(order.deliveryFee)}</span>
                      <span className="text-gray-500">Tax</span>
                      <span className="text-right">{currency(order.taxAmount)}</span>
                      <span className="text-gray-500 font-medium">Total</span>
                      <span className="text-right font-medium">{currency(order.totalAmount)}</span>
                      <span className="text-gray-500">Paid</span>
                      <span className="text-right">{currency(order.amountPaid)}</span>
                      <span className={balanceDue > 0 ? "text-red-600 font-medium" : "text-green-600 font-medium"}>
                        {balanceDue > 0 ? "Balance due" : "Paid in full"}
                      </span>
                      <span
                        className={
                          "text-right font-medium " + (balanceDue > 0 ? "text-red-600" : "text-green-600")
                        }
                      >
                        {currency(balanceDue > 0 ? balanceDue : 0)}
                      </span>
                    </div>

                    <div className="flex gap-2 pt-2">
                      <input
                        value={taskDrafts[order.id] || ""}
                        onChange={(e) =>
                          setTaskDrafts((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        placeholder="Add a task for this order..."
                        className="flex-1 text-xs rounded border-gray-300 shadow-sm"
                      />
                      <button
                        onClick={() => addTask(order)}
                        disabled={savingTaskFor === order.id}
                        className="text-xs bg-gray-800 text-white px-3 py-1 rounded disabled:opacity-50"
                      >
                        {savingTaskFor === order.id ? "Saving..." : "Add Task"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
