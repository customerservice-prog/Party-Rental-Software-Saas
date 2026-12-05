"use client";
import {canNavigateAdmin} from '@/lib/adminNavigationAccess';
import {PLATFORM_ROLES,type PlatformAccessRole} from '@/lib/platformCapabilities';

import Link from "next/link";
import {useEffect,useState} from "react";
import {usePathname} from "next/navigation";
import {platformSignOut} from "@/lib/platformAuthClient";
import Icon from "@/app/dashboard/components/Icon";
import {adminNavigation,adminDestination} from "./navigation";
export default function AdminNav({adminName,accessRole}:{adminName:string;accessRole:PlatformAccessRole}){
  const pathname=usePathname(),current=adminDestination(pathname);
  // New tenant replies for the Support Center badge (support-capable roles only).
  const [supportBadge,setSupportBadge]=useState(0);
  useEffect(()=>{if(!canNavigateAdmin(accessRole,"/admin/support"))return;let stop=false;const load=()=>fetch("/api/admin/support/summary",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(b=>{if(!stop&&b)setSupportBadge(Number(b.newReplies)||0)}).catch(()=>{});void load();const timer=setInterval(load,60000);return()=>{stop=true;clearInterval(timer)};},[accessRole,pathname]);
  const active=(href:string)=>href==="/admin"?pathname===href:pathname===href||pathname.startsWith(href+"/");
  const brand=<Link href={canNavigateAdmin(accessRole,"/admin")?"/admin":"/admin/catalog-templates"} className="console-brand"><span className="console-brand-mark"><Icon name="box"/></span><span><strong>Party Rental CRM</strong><small>CONTROL CENTER</small></span></Link>;
  const groups=adminNavigation.map(g=>({...g,links:g.links.filter(d=>canNavigateAdmin(accessRole,d.href))})).filter(g=>g.links.length).map(group=><section key={group.name} className="console-nav-group"><h2>{group.name}</h2><div>{group.links.map(item=><Link key={item.href} href={item.href} aria-current={active(item.href)?"page":undefined} className="console-nav-link"><Icon name={item.icon}/><span>{item.label}</span>{item.href==="/admin/support"&&supportBadge>0&&<span className="ml-auto rounded-full bg-blue-500 px-2 py-0.5 text-[10px] font-bold text-white" aria-label={supportBadge+" support requests need attention"}>{supportBadge}</span>}{active(item.href)&&<span className="console-active-dot" aria-hidden="true"/>}</Link>)}</div></section>);
  return <>
    <aside className="console-sidebar"><div className="console-brand-wrap">{brand}</div><div className="console-scope-label"><Icon name="shield" className="h-3.5 w-3.5"/><div><strong>{PLATFORM_ROLES[accessRole].label}</strong><small>{accessRole==="administrator"?"Platform-wide access":"Role-based access"}</small></div></div><nav aria-label="Platform navigation" className="console-sidebar-scroll">{groups}</nav><div className="console-sidebar-footer"><div className="console-account"><span className="console-avatar">{adminName.trim().slice(0,1).toUpperCase()||"A"}</span><div><strong>{adminName}</strong><small>{PLATFORM_ROLES[accessRole].label}</small></div></div><div className="console-footer-actions"><Link href="/" target="_blank" rel="noopener noreferrer"><Icon name="globe"/>Public site</Link><button type="button" onClick={()=>platformSignOut("/platform-login")}><Icon name="exit"/>Sign out</button></div></div></aside>
    <header className="console-mobile-header"><div className="console-mobile-brand">{brand}<button type="button" className="console-mobile-signout" onClick={()=>platformSignOut("/platform-login")}>Sign out</button></div><details key={pathname}><summary><span>{current?.label||"Platform console"}</span><span>Open menu<Icon name="menu"/></span></summary><nav aria-label="Mobile platform navigation" className="console-mobile-menu">{groups}</nav></details></header>
  </>;
}
