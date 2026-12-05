"use client";
import {useState} from "react";
import Link from "next/link";

type SettingEntry={label:string;href?:string};
type SettingSection={title:string;items:SettingEntry[]};

const sections:SettingSection[]=[
  {title:"General Config",items:[
    {label:"Company Info",href:"/dashboard/settings/business#company-info"},
    {label:"Time Zone",href:"/dashboard/settings/business#company-info"},
    {label:"Routing Settings",href:"/dashboard/settings/service-areas"},
    {label:"Google Integration",href:"/dashboard/settings/google-integration"},
    {label:"QuickBooks Online",href:"/dashboard/settings/quickbooks-online"},
    {label:"Mailchimp",href:"/dashboard/settings/mailchimp"},
    {label:"AWeber",href:"/dashboard/settings/aweber"},
    {label:"Constant Contact",href:"/dashboard/settings/constant-contact"},
    {label:"Text Messaging",href:"/dashboard/settings/business#sms"},
    {label:"Text Logs",href:"/dashboard/messages"},
    {label:"Tax Rate",href:"/dashboard/settings/business#order-pricing"},
    {label:"Misc Settings",href:"/dashboard/settings/business"},
    {label:"API Info",href:"/dashboard/settings/api-info"},
    {label:"Payment Processing",href:"/dashboard/settings/business#payments"},
    {label:"Payments Center",href:"/dashboard/payments"},
    {label:"Users",href:"/dashboard/staff"},
    {label:"System Setup",href:"/dashboard/settings/business"},
    {label:"System Settings",href:"/dashboard/settings/business"},
    {label:"Locations",href:"/dashboard/settings/business#company-info"},
    {label:"Company Types",href:"/dashboard/settings/company-types"},
    {label:"Company Roles",href:"/dashboard/roles"},
    {label:"HighLevel Connect",href:"/dashboard/settings/highlevel-connect"},
  ]},
  {title:"Order Config",items:[
    {label:"Reminders",href:"/dashboard/automations"},
    {label:"Order Options",href:"/dashboard/settings/business#order-pricing"},
    {label:"References",href:"/dashboard/settings/references"},
    {label:"Setup Surfaces",href:"/dashboard/settings/setup-surfaces"},
    {label:"Coupons",href:"/dashboard/coupons"},
    {label:"Service Areas",href:"/dashboard/settings/service-areas"},
    {label:"Closed Dates",href:"/dashboard/settings/business#closed-dates"},
    {label:"Misc Order Settings",href:"/dashboard/settings/business#order-pricing"},
    {label:"Loyalty & Credit Types",href:"/dashboard/settings/loyalty-credit-types"},
  ]},
  {title:"Documents",items:[
    {label:"General Documents",href:"/dashboard/settings/general-documents"},
    {label:"Source Code",href:"/dashboard/settings/source-code"},
    {label:"Setup Surveys",href:"/dashboard/settings/setup-surveys"},
    {label:"Automatic Messages",href:"/dashboard/automations"},
    {label:"Automatic Text Messaging",href:"/dashboard/automations"},
    {label:"Text Message Templates",href:"/dashboard/message-templates"},
    {label:"Email Templates for Orders",href:"/dashboard/message-templates"},
    {label:"Email Templates for Marketing",href:"/dashboard/message-templates"},
    {label:"Messages",href:"/dashboard/messages"},
    {label:"Contract Options",href:"/dashboard/settings/business#company-info"},
  ]},
  {title:"Products",items:[
    {label:"Categories",href:"/dashboard/categories"},
    {label:"Items",href:"/dashboard/inventory"},
    {label:"Category Sorting",href:"/dashboard/settings/sorting"},
    {label:"Schedule Profiles",href:"/dashboard/settings/schedule-profiles"},
    {label:"Bulk Pricing",href:"/dashboard/settings/bulk-pricing"},
    {label:"Addons",href:"/dashboard/inventory"},
    {label:"Product Sharing",href:"/dashboard/settings/product-sharing"},
    {label:"Cost of Goods",href:"/dashboard/reports/overview?tab=cogs"},
    {label:"Register Setup",href:"/dashboard/settings/register-setup"},
    {label:"Auto Charge",href:"/dashboard/settings/auto-charge"},
    {label:"Recurring Profiles",href:"/dashboard/settings/recurring-profiles"},
    {label:"Wedding Packages",href:"/dashboard/inventory/packages"},
  ]},
  {title:"Rules",items:[
    {label:"Adjustments",href:"/dashboard/settings/adjustments"},
    {label:"Deposit Rules",href:"/dashboard/settings/business#order-pricing"},
    {label:"Price Rule Sets",href:"/dashboard/settings/pricing-tiers"},
    {label:"Special Request Fees",href:"/dashboard/settings/special-request-fees"},
    {label:"Availability Rule Sets",href:"/dashboard/settings/availability-rule-sets"},
  ]},
  {title:"Website",items:[
    {label:"Website Pages",href:"/dashboard/pages"},
    {label:"Visual Builder",href:"/dashboard/website"},
    {label:"Website Styles",href:"/dashboard/website"},
    {label:"General Images",href:"/dashboard/settings/business#website"},
    {label:"Gallery",href:"/dashboard/settings/gallery"},
    {label:"Navigation Editor",href:"/dashboard/settings/navigation-editor"},
    {label:"Premium Features",href:"/dashboard/settings/premium-features"},
    {label:"Responsive Editor",href:"/dashboard/website"},
    {label:"Conversion Booster",href:"/dashboard/settings/conversion-booster"},
  ]},
  {title:"Party Rental CRM Account",items:[
    {label:"Business Settings",href:"/dashboard/settings/business"},
    {label:"Plan & Billing",href:"/dashboard/settings/billing"},
    {label:"Sign-in Sessions",href:"/dashboard/sessions"},
    {label:"Staff Accounts",href:"/dashboard/staff"},
    {label:"Roles & Permissions",href:"/dashboard/roles"},
  ]},
];

const disabledSettingLabels=new Set([
  "Google Integration","QuickBooks Online","Mailchimp","AWeber","Constant Contact","API Info","Company Types","HighLevel Connect",
  "References","Setup Surfaces","Loyalty & Credit Types","General Documents","Source Code","Setup Surveys",
  "Schedule Profiles","Product Sharing","Register Setup","Auto Charge","Recurring Profiles",
  "Adjustments","Price Rule Sets","Special Request Fees","Availability Rule Sets","Gallery","Conversion Booster",
]);

export default function SettingsPage(){
  const [search,setSearch]=useState(""),[availableOnly,setAvailableOnly]=useState(false);
  const needle=search.trim().toLowerCase();
  const visible=sections.map(section=>({...section,items:section.items.filter(item=>(!availableOnly||!!item.href&&!disabledSettingLabels.has(item.label))&&(!needle||(item.label+" "+section.title).toLowerCase().includes(needle)))})).filter(section=>section.items.length);
  const available=sections.flatMap(section=>section.items).filter(item=>item.href&&!disabledSettingLabels.has(item.label)).length;
  return <div className="friendly-admin-page is-wide tenant-settings-reference">
    <div className="tenant-settings-heading"><h1 className="text-xl font-bold text-[#1a1a1a]">Settings</h1></div>

    <div className="space-y-4">
      {visible.map(section=><section key={section.title} className="friendly-admin-settings-section">
        <h2>{section.title}</h2>
        <div className="friendly-admin-settings-grid">
          {section.items.map(item=>item.href&&!disabledSettingLabels.has(item.label)?<Link key={item.label} href={item.href}>{item.label}</Link>:<span key={item.label} title="Not available in this tenant CRM yet">{item.label}<small className="ml-2 text-[9px] uppercase tracking-wide text-slate-500">Unavailable</small></span>)}
        </div>
      </section>)}
      {!visible.length&&<p className="rounded-lg border bg-white p-4 text-sm text-slate-500">No matching settings.</p>}
    </div>
    <details className="tenant-settings-extra"><summary>Search settings and setup tools</summary><section className="friendly-admin-card"><div className="flex flex-wrap items-end justify-between gap-3"><label className="min-w-0 flex-1 text-xs font-bold text-slate-600">Search settings<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find deposit rules, website, staff…" className="mt-2 block w-full rounded-md border px-3 py-2.5 text-sm"/></label><label className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={availableOnly} onChange={e=>setAvailableOnly(e.target.checked)}/> Available only</label></div><p className="mt-3 text-xs text-slate-500">{available} linked settings entries. Unavailable features are labeled; no placeholder controls are enabled.</p></section><Link href="/dashboard/launch" className="tenant-button">Business Setup Center →</Link></details>
  </div>;
}
