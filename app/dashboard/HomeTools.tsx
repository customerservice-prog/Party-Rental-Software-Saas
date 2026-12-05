"use client";
import Link from "next/link";
import {useState} from "react";
import Icon,{type IconName} from "./components/Icon";
import {useTenantNavigation} from "./TenantNavigationContext";
import {tenantToolVisible} from "@/lib/tenantNavigation";
type Tool={href:string;label:string;icon:IconName;description?:string;owner?:boolean};
const groups:{title:string;links:Tool[]}[]=[
 {title:"Orders & Customers",links:[{href:"/dashboard/orders",label:"Orders",icon:"orders"},{href:"/dashboard/orders/new",label:"New Order",icon:"plus"},{href:"/dashboard/orders/new?mode=price",label:"Quick Price",icon:"wallet"},{href:"/dashboard/orders/new?mode=walk-in",label:"Walk-in Order",icon:"orders"},{href:"/dashboard/customers",label:"Customers",icon:"users"},{href:"/dashboard/customers/new",label:"New Customer",icon:"plus"},{href:"/dashboard/customers/import",label:"Import Customers",icon:"users",owner:true},{href:"/dashboard/do-not-rent",label:"Do Not Rent",icon:"shield"},{href:"/dashboard/rainchecks",label:"Rainchecks",icon:"wallet"}]},
 {title:"Scheduling & Delivery",links:[{href:"/dashboard/scheduling",label:"Scheduling",icon:"calendar"},{href:"/dashboard/deliveries",label:"Delivery",icon:"truck"},{href:"/dashboard/settings/service-areas",label:"Service Areas",icon:"settings",owner:true},{href:"/dashboard/dispatch",label:"Dispatch",icon:"calendar"},{href:"/dashboard/drivers",label:"Drivers",icon:"truck",owner:true},{href:"/dashboard/deliveries/packing-list",label:"Packing Lists",icon:"box"},{href:"/dashboard/deliveries/print-contracts",label:"Print Contracts",icon:"orders"},{href:"/dashboard/deliveries/print-invoices",label:"Print Invoices",icon:"orders"},{href:"/dashboard/deliveries/truck-tracker",label:"Truck Tracker",icon:"truck"}]},
 {title:"Products & Warehouse",links:[{href:"/dashboard/inventory",label:"Items",icon:"box"},{href:"/dashboard/inventory/new",label:"Add Item",icon:"plus"},{href:"/dashboard/categories",label:"Categories",icon:"box"},{href:"/dashboard/inventory/packages",label:"Packages",icon:"box"},{href:"/dashboard/inventory/bulk-pricing",label:"Bulk Pricing",icon:"wallet"},{href:"/dashboard/warehouse",label:"Warehouse",icon:"box"},{href:"/dashboard/returns",label:"Returns & Damage",icon:"shield"},{href:"/dashboard/deliveries/product-attention-report",label:"Equipment Attention",icon:"shield"}]},
 {title:"Business",links:[{href:"/dashboard/reports",label:"Reports",icon:"chart"},{href:"/dashboard/analytics",label:"Analytics",icon:"chart"},{href:"/dashboard/marketing",label:"Marketing",icon:"sparkle"},{href:"/dashboard/marketing/campaigns",label:"Campaign Drafts",icon:"mail"},{href:"/dashboard/marketing/audiences",label:"Consent & Exclusions",icon:"shield"},{href:"/dashboard/messages",label:"Messages",icon:"mail",owner:true},{href:"/dashboard/automations",label:"Automations",icon:"clock"},{href:"/dashboard/coupons",label:"Coupons",icon:"wallet"}]},
 {title:"Website & Admin",links:[{href:"/dashboard/website",label:"Edit Website",icon:"globe"},{href:"/dashboard/pages",label:"Website Pages",icon:"orders"},{href:"/dashboard/tasks",label:"Tasks",icon:"check"},{href:"/dashboard/workforce",label:"Workforce",icon:"users"},{href:"/dashboard/training",label:"Training Academy",icon:"sparkle"},{href:"/dashboard/settings",label:"Settings",icon:"settings",owner:true},{href:"/dashboard/launch",label:"Setup Center",icon:"check",owner:true},{href:"/dashboard/staff",label:"Staff Accounts",icon:"users",owner:true},{href:"/dashboard/roles",label:"Roles & Permissions",icon:"shield",owner:true}]},
];
const quick:Tool[]=[
 {href:"/dashboard/orders/new",label:"New Order / Quote",icon:"plus",description:"Start a reservation or prepare a quote."},
 {href:"/dashboard/orders/new?mode=price",label:"Quick Price",icon:"wallet",description:"Check rental prices without saving a booking."},
 {href:"/dashboard/orders/new?mode=walk-in",label:"Walk-in Order",icon:"orders",description:"Create a counter booking and review payments."},
 {href:"/dashboard/scheduling",label:"Event Calendar",icon:"calendar",description:"Review bookings and plan upcoming work."},
 {href:"/dashboard/deliveries",label:"Delivery Schedule",icon:"truck",description:"Review drop-offs and pickups."},
 {href:"/dashboard/workforce",label:"Open Employee Hub",icon:"users",description:"Coordinate the team and its responsibilities."},
];
export default function HomeTools(){
 const access=useTenantNavigation(),[search,setSearch]=useState(""),allowed=(tool:Tool)=>tenantToolVisible(tool.href,access,tool.owner);
 const needle=search.trim().toLowerCase();
 const visible=groups.map(group=>({...group,links:group.links.filter(link=>allowed(link)&&(!needle||(link.label+" "+group.title).toLowerCase().includes(needle)))})).filter(group=>group.links.length);
 const shortcuts=quick.filter(allowed);
 return <div className="space-y-3"><section className="tenant-home-shortcuts" aria-label="Daily rental tools">{shortcuts.map((tool,i)=><Link key={tool.href} href={tool.href} aria-label={"Daily shortcut: "+tool.label} className={"tenant-home-shortcut "+(i===0&&tool.href==="/dashboard/orders/new"?"is-primary":"")}><span className="tenant-home-shortcut-icon"><Icon name={tool.icon}/></span><div><b>{tool.label}</b><small>{tool.description}</small></div><Icon name="arrow" className="tenant-home-shortcut-arrow"/></Link>)}</section>
 <details className="friendly-admin-card !mb-0 !p-0 overflow-hidden">
  <summary data-coach="home-all-tools" className="cursor-pointer px-4 py-3 text-sm font-extrabold text-green-800">All tools</summary>
  <div className="border-t border-slate-100 p-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-bold">Rental business tools</h2><p className="mt-1 text-xs text-slate-500">Find the tools available for your role.</p></div><label className="w-full max-w-xs text-xs font-semibold text-slate-600">Search all tools<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Orders, inventory, deliveries…" className="mt-1 block w-full rounded-md border p-2.5 text-sm"/></label></div>
  <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
   {visible.map(group=><section key={group.title} className="tenant-home-tool-group"><h3>{group.title}</h3><div className="space-y-1">{group.links.map(link=><Link key={link.href} href={link.href} className="flex items-center gap-2 rounded px-2 py-2 text-xs font-semibold text-slate-700 hover:bg-green-50 hover:text-green-900"><Icon name={link.icon} className="h-4 w-4 text-slate-400"/><span>{link.label}</span></Link>)}</div></section>)}{!visible.length&&<p className="text-sm text-slate-500">No available tools match this search.</p>}
  </div></div>
 </details></div>;
}
