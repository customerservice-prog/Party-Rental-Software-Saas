"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type OrderLite = {
  id: string;
  orderNumber: string;
  status: string;
  deliveryType: string;
  eventDate: string;
  eventEndDate: string | null;
  createdAt: string;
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
  { key: "booked", label: "Booked orders (active & completed)" },
  { key: "active", label: "Active" },
  { key: "active-deliver", label: "Active-Deliver" },
  { key: "active-pickup", label: "Active-Customer Pickup" },
  { key: "incomplete", label: "Incomplete" },
  { key: "quote", label: "Sent Quotes" },
  { key: "canceled", label: "Canceled" },
  { key: "created", label: "Orders created (by date created)" },
  { key: "all", label: "All saved records (audit)" },
] as const;
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

type FilterKey = typeof FILTERS[number]["key"];
type JobFilter="all"|"delivery"|"event_pickup"|"pickup";

function matchesFilter(order: OrderLite, filter: FilterKey) {
  switch (filter) {
    case "booked":
      return ["active","confirmed","completed"].includes(order.status);
    case "all":
      return true;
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
  businessHours,
  closedDates,
  ordersByEventDate,
  ordersByCreatedAt,
}: {
  year: number;
  month: number;
  initialSelectedDay: string | null;
  businessHours: BusinessHour[];
  closedDates: string[];
  ordersByEventDate: OrderLite[];
  ordersByCreatedAt: OrderLite[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterKey>("booked");
  const [jobFilter,setJobFilter]=useState<JobFilter>("all");
  const [selectedDay, setSelectedDay] = useState<string | null>(initialSelectedDay);
  const [taskDrafts, setTaskDrafts] = useState<Record<string, string>>({});
  const [savingTaskFor, setSavingTaskFor] = useState<string | null>(null);

  const todayKey = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const closedSet = useMemo(() => new Set(closedDates.map(dateKey)), [closedDates]);
  const businessHoursByDay = useMemo(() => {
    const map = new Map<number, BusinessHour>();
    businessHours.forEach((bh) => map.set(bh.dayOfWeek, bh));
    return map;
  }, [businessHours]);

  const activeOrders = filter === "created" ? ordersByCreatedAt : ordersByEventDate;
  const groupField = filter === "created" ? "createdAt" : "eventDate";

  const ordersByDay = useMemo(() => {
    const map = new Map<string, OrderLite[]>();
    activeOrders
      .filter((order) => matchesFilter(order, filter))
      .filter((order)=>jobFilter==="all"||(jobFilter==="pickup"?order.deliveryType==="pickup":order.deliveryType!=="pickup"))
      .forEach((order) => {
        const keys:string[]=[];
        if(groupField==="createdAt"){
          keys.push(dateKey(order.createdAt));
        }else{
          const startKey=dateKey(order.eventDate),endKey=dateKey(order.eventEndDate||order.eventDate);
          let cursor=new Date(startKey+"T12:00:00Z"),guard=0;
          const endDate=new Date(endKey+"T12:00:00Z");
          while(cursor<=endDate&&guard<370){
            keys.push(cursor.toISOString().slice(0,10));
            cursor=new Date(cursor.getTime()+86400000);
            guard++;
          }
        }
        for(const key of keys){
          const list = map.get(key) || [];
          list.push(order);
          map.set(key, list);
        }
      });
    return map;
  }, [activeOrders, filter, groupField, jobFilter]);

  const firstOfMonth = new Date(year, month, 1);
  const startWeekday = firstOfMonth.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

  const cells = Array.from({ length: totalCells }, (_, i) => {
    const dayNum = i - startWeekday + 1;
    const cellDate = new Date(year, month, dayNum);
    const inMonth = dayNum >= 1 && dayNum <= daysInMonth;
    const key = cellDate.toISOString().slice(0, 10);
    const dow = cellDate.getDay();
    const bh = businessHoursByDay.get(dow);
    const isClosed = closedSet.has(key) || (bh ? bh.isClosed : false);
    const isWeekend = dow === 0 || dow === 6;
    const isToday = key === todayKey;
    const dayOrders = ordersByDay.get(key) || [];
    // Friendly colors: green delivery starts, blue delivered rental ends
    // (pickup from event), red customer pickup / return. Created-date view
    // and in-between rental days fall back to a neutral count.
    const counts = { delivery: 0, eventPickup: 0, counter: 0, other: 0 };
    for (const o of dayOrders) {
      const first = dateKey(o.eventDate), last = dateKey(o.eventEndDate || o.eventDate);
      if (groupField === "createdAt") { counts.other++; continue; }
      if (o.deliveryType === "pickup") { if (key === first || key === last) { if (jobFilter === "all" || jobFilter === "pickup") counts.counter++; } else counts.other++; continue; }
      if (key === first) { if (jobFilter === "all" || jobFilter === "delivery") counts.delivery++; }
      else if (key === last) { if (jobFilter === "all" || jobFilter === "event_pickup") counts.eventPickup++; }
      else counts.other++;
    }
    return { key, cellDate, inMonth, isClosed, isWeekend, isToday, dayOrders, counts };
  });

  function goTo(nextYear: number, nextMonth: number) {
    const next = new Date(nextYear, nextMonth, 1);
    router.push("/dashboard/scheduling?year=" + next.getFullYear() + "&month=" + next.getMonth());
  }
  function goToMonth(delta: number) { goTo(year, month + delta); }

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
  const monthLabel = firstOfMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <div>
      <label className="mb-3 flex items-center gap-3 text-sm font-semibold text-gray-700">Job type
        <select data-coach="calendar-filter" aria-label="Scheduling job type" value={jobFilter} onChange={e=>setJobFilter(e.target.value as JobFilter)} className="min-w-[240px] rounded border bg-white px-3 py-2 text-sm">
          <option value="all">All jobs</option>
          <option value="delivery">Green · Delivery / drop-off</option>
          <option value="event_pickup">Blue · Pickup from event</option>
          <option value="pickup">Red · Customer pickup / return</option>
        </select>
      </label>

      <div className="overflow-hidden rounded-lg border bg-white shadow-sm">
        <div className="flex items-center gap-2 border-b bg-gray-50 px-3 py-3">
          <button onClick={() => goToMonth(-1)} aria-label="Previous month" className="flex h-9 w-9 items-center justify-center rounded text-xl text-gray-500 hover:bg-white">‹</button>
          <div className="flex flex-1 flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={() => { const t = new Date(); goTo(t.getFullYear(), t.getMonth()); }} className="rounded border-2 border-[#2d6a2d] bg-white px-3 py-1.5 text-sm font-bold text-[#2d6a2d]">Today</button>
            <select aria-label="Scheduling month" value={month} onChange={e=>goTo(year, Number(e.target.value))} className="rounded border bg-white px-3 py-2 text-sm">{MONTHS.map((label, index) => <option key={label} value={index}>{label}</option>)}</select>
            <select aria-label="Scheduling year" value={year} onChange={e=>goTo(Number(e.target.value), month)} className="rounded border bg-white px-3 py-2 text-sm">{Array.from({ length: 9 }, (_, i) => year - 4 + i).map(v => <option key={v} value={v}>{v}</option>)}</select>
          </div>
          <button onClick={() => goToMonth(1)} aria-label="Next month" className="flex h-9 w-9 items-center justify-center rounded text-xl text-gray-500 hover:bg-white">›</button>
        </div>
        <div className="border-b px-3 py-2.5">
          <select aria-label="Scheduling order status" value={filter} onChange={e=>setFilter(e.target.value as FilterKey)} className="w-full rounded border bg-white px-3 py-2 text-sm">{FILTERS.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}</select>
        </div>

        <div className="grid grid-cols-7">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="border-b p-2 text-center text-sm text-gray-600">{d}</div>
          ))}
          {cells.map((cell) => (
            <button
              key={cell.key}
              onClick={() => setSelectedDay(cell.key)}
              aria-label={"Open orders for " + cell.key}
              className={
                "relative h-24 border-b border-r p-2 text-left align-top text-xs sm:h-28 " +
                (cell.inMonth ? "bg-white" : "bg-gray-50 text-gray-400") +
                (cell.isClosed ? " bg-red-50" : "") +
                (cell.isToday || selectedDay === cell.key ? " outline outline-2 -outline-offset-2 outline-blue-600" : "")
              }
            >
              <div className="text-sm font-medium text-gray-700">{cell.inMonth ? cell.cellDate.getDate() : ""}</div>
              {cell.isClosed && <div className="mt-1 text-red-500">Closed</div>}
              {cell.inMonth && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  {cell.counts.delivery > 0 && <span aria-label={cell.counts.delivery + " delivery / drop-off"} className="flex h-6 min-w-6 items-center justify-center rounded-full bg-green-500 px-1.5 text-[11px] font-bold text-white">{cell.counts.delivery}</span>}
                  {cell.counts.eventPickup > 0 && <span aria-label={cell.counts.eventPickup + " pickup from event"} className="flex h-6 min-w-6 items-center justify-center rounded-full bg-blue-600 px-1.5 text-[11px] font-bold text-white">{cell.counts.eventPickup}</span>}
                  {cell.counts.counter > 0 && <span aria-label={cell.counts.counter + " customer pickup / return"} className="flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white">{cell.counts.counter}</span>}
                  {cell.counts.other > 0 && <span aria-label={cell.counts.other + (groupField === "createdAt" ? " orders created" : " ongoing rentals")} className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">{cell.counts.other}{groupField === "createdAt" ? " created" : " ongoing"}</span>}
                </div>
              )}
            </button>
          ))}
        </div>

        <div className="space-y-2 px-3 py-3 text-sm text-gray-600">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5"><i className="h-3.5 w-3.5 border-2 border-green-600" />Delivery / drop-off</span>
            <span className="flex items-center gap-1.5"><i className="h-3.5 w-3.5 border-2 border-blue-600" />Pickup from event</span>
            <span className="flex items-center gap-1.5"><i className="h-3.5 w-3.5 border-2 border-red-600" />Customer pickup / return</span>
          </div>
          <p>Only booked deliveries, event pickups and customer pickups are colored. Quotes, unfinished checkouts and canceled records appear only when you choose that status.</p>
        </div>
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
              <Link href={`/dashboard/orders/new?date=${selectedDay}`} className="friendly-admin-primary">+ BOOK</Link>
              <button onClick={() => setSelectedDay(null)} className="text-sm text-gray-500 hover:underline">
                Close
              </button>
            </div>
          </div>

          {selectedOrders.length === 0 && (
            <p className="text-sm text-gray-500">No orders match the current filter for this day.</p>
          )}

          <div className="space-y-4">
            {selectedOrders.map((order) => {
              const balanceDue = order.totalAmount - order.amountPaid;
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
                      <span className="capitalize text-gray-500">{order.deliveryType}</span>
                    </div>
                    <div className="text-xs text-gray-500">
                      {new Date(order.eventDate).toLocaleString()}
                      {order.eventEndDate ? " - " + new Date(order.eventEndDate).toLocaleString() : ""}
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
