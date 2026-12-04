"use client";
import Link from "next/link";
import {useRef,useState} from "react";
import Icon,{type IconName} from "./components/Icon";
type Item={href:string;label:string;icon:IconName;owner?:boolean};
type Group={label:string;items:Item[]};
const access:Record<string,string>={
 "/dashboard/orders/new":"orders.manage","/dashboard/orders":"orders.view","/dashboard/scheduling":"orders.view","/dashboard/operations":"orders.view",
 "/dashboard/dispatch":"drivers.manage","/dashboard/deliveries":"drivers.view","/dashboard/warehouse":"inventory.manage","/dashboard/returns":"inventory.manage",
 "/dashboard/inventory":"inventory.view","/dashboard/inventory/packages":"inventory.view","/dashboard/inventory/bulk-pricing":"inventory.manage","/dashboard/categories":"inventory.view",
 "/dashboard/customers":"customers.view","/dashboard/do-not-rent":"do_not_rent.manage","/dashboard/rainchecks":"customers.manage","/dashboard/coupons":"coupons.manage",
 "/dashboard/website":"pages.manage","/dashboard/pages":"pages.manage","/dashboard/reports":"reports.view","/dashboard/analytics":"reports.view",
 "/dashboard/marketing":"customers.message","/dashboard/marketing/campaigns":"customers.message","/dashboard/marketing/audiences":"customers.message","/dashboard/automations":"customers.message",
 "/dashboard/tasks":"orders.view","/dashboard/workforce":"staff.manage",
};
export default function TenantQuickTools({primary,groups,owner,permissions}:{primary:Item[];groups:Group[];owner:boolean;permissions:string[]}){
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),searchRef=useRef<HTMLInputElement>(null);
 const [query,setQuery]=useState("");
 const allowed=(item:Item)=>owner||(!item.owner&&(["/dashboard","/dashboard/training","/dashboard/sessions"].includes(item.href)||Boolean(access[item.href]&&permissions.includes(access[item.href]))));
 const seen=new Set<string>();
 const sections=[{label:"Main departments",items:primary},...groups].map(g=>({label:g.label,items:g.items.filter(i=>{if(!allowed(i)||seen.has(i.href))return false;seen.add(i.href);return true;})})).filter(g=>g.items.length);
 const all=sections.flatMap(g=>g.items);
 const quick=["/dashboard/orders/new","/dashboard/orders","/dashboard/inventory","/dashboard/training"].map(h=>all.find(i=>i.href===h)).filter((i):i is Item=>Boolean(i));
 const needle=query.trim().toLowerCase(),visible=sections.map(g=>({...g,items:g.items.filter(i=>(i.label+" "+g.label).toLowerCase().includes(needle))})).filter(g=>g.items.length);
 function open(){setQuery("");dialog.current?.showModal();searchRef.current?.focus()}
 function close(){dialog.current?.close()}
 return <div className="tenant-quick-tools flex flex-wrap items-center gap-2 border-b border-green-100 bg-white px-3 py-2 shadow-sm sm:px-6">
  <span className="hidden text-xs font-bold uppercase tracking-wide text-slate-500 lg:inline">Quick actions</span>
  {quick.map(item=><Link key={item.href} href={item.href} aria-label={"Quick access: "+(item.href==="/dashboard/orders/new"?"New booking":item.href==="/dashboard/training"?"Training":item.label)} className={"flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold "+(item.href.endsWith("/new")?"bg-green-800 text-white":"border border-slate-200 bg-white text-slate-700 hover:bg-green-50")}><Icon name={item.icon} className="h-4 w-4"/><span>{item.href==="/dashboard/orders/new"?"New booking":item.href==="/dashboard/training"?"Training":item.label}</span></Link>)}
  <button type="button" ref={trigger} onClick={open} aria-haspopup="dialog" className="ml-auto flex items-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs font-bold text-green-900"><Icon name="search" className="h-4 w-4"/> Find a tool</button>
  <dialog ref={dialog} aria-labelledby="tool-directory-title" onClose={()=>trigger.current?.focus()} className="m-auto max-h-[85dvh] w-[min(94vw,760px)] max-w-none overflow-auto rounded-xl border bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50">
   <header className="flex items-start justify-between gap-3 border-b p-5"><div><h2 id="tool-directory-title" className="text-xl font-black">Find a tool</h2><p className="mt-1 text-sm text-slate-600">Search the tools available to your role.</p></div><button type="button" aria-label="Close tool directory" onClick={close} className="rounded border px-3 py-2 font-bold">×</button></header>
   <div className="p-5"><label className="block text-sm font-bold">Search tools<input ref={searchRef} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Orders, inventory, campaigns…" className="mt-2 block w-full rounded-lg border p-3 font-normal"/></label>
   <div className="mt-4 grid gap-4 sm:grid-cols-2">{visible.map(g=><section key={g.label}><h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-green-800">{g.label}</h3>{g.items.map(i=><Link key={i.href} href={i.href} onClick={close} className="mb-1 flex items-center gap-2 rounded-lg border border-slate-100 p-3 text-sm font-semibold hover:bg-green-50"><Icon name={i.icon} className="h-4 w-4"/>{i.label}</Link>)}</section>)}</div>{!visible.length&&<p className="mt-3 text-sm text-slate-500">No matching permitted tools.</p>}</div>
  </dialog>
 </div>;
}
