import Link from "next/link";
import Icon,{type IconName} from "@/app/dashboard/components/Icon";
import {canNavigateAdmin} from "@/lib/adminNavigationAccess";
import type {PlatformAccessRole} from "@/lib/platformCapabilities";
export default function TenantAccountNav({id,role,active}:{id:string;role:PlatformAccessRole;active:"account"|"support"|"diagnostics"|"billing"|"features"|"data"|"audit"}){
 const tenant="/admin/organizations/"+encodeURIComponent(id);
 const choices:{key:typeof active;label:string;detail:string;href:string;permissionPath:string;icon:IconName}[]=[
 {key:"account",label:"Account & plan",detail:"Status, trial, subscription",href:tenant,permissionPath:tenant,icon:"box"},
 {key:"support",label:"Users & support",detail:"Access, setup, notes",href:tenant+"/support",permissionPath:tenant+"/support",icon:"users"},
 {key:"diagnostics",label:"Diagnostics",detail:"Find why something is not working",href:tenant+"/diagnostics",permissionPath:tenant+"/diagnostics",icon:"search"},
 {key:"billing",label:"Billing & invoices",detail:"Stripe subscription evidence",href:"/admin/billing/"+encodeURIComponent(id),permissionPath:"/admin/billing",icon:"wallet"},
 {key:"features",label:"Feature access",detail:"Direct tenant feature grants",href:tenant+"/features",permissionPath:"/admin/feature-flags",icon:"settings"},
 {key:"data",label:"Data & exports",detail:"This company's data",href:"/admin/data?org="+encodeURIComponent(id),permissionPath:"/admin/data",icon:"orders"},
 {key:"audit",label:"Audit history",detail:"Changes for this company",href:"/admin/audit-log?org="+encodeURIComponent(id),permissionPath:"/admin/audit-log",icon:"shield"},
 ];
 return <nav aria-label="Tenant account controls" className="platform-tenant-nav">{choices.filter(x=>canNavigateAdmin(role,x.permissionPath)).map(x=><Link key={x.key} href={x.href} aria-current={x.key===active?"page":undefined}><span className="platform-tab-icon"><Icon name={x.icon}/></span><span><strong>{x.label}</strong><small>{x.detail}</small></span></Link>)}</nav>;
}
