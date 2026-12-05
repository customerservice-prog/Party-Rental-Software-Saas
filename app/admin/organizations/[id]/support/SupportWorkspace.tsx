"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import ViewAsTenantButton from "@/app/admin/ViewAsTenantButton";
import TenantAccountNav from "@/app/admin/_components/TenantAccountNav";
import type {PlatformAccessRole} from "@/lib/platformCapabilities";
import Icon from "@/app/dashboard/components/Icon";
import {getSupportHints} from "@/lib/tenantSupportHints";
import TenantSupportHelper from "./TenantSupportHelper";

type TenantUser={id:string;name:string;username:string;role:string;isActive:boolean;lastLoginAt:string|null;createdAt:string;forcePasswordReset:boolean;tenantRole:{name:string}|null};
type SupportNote={id:string;body:string;createdBy:string;createdAt:string};
type Organization={id:string;name:string;slug:string;status:string;contactEmail:string|null;contactPhone:string|null;customDomain:string|null;stripeAccountId:string|null;emailConfigured:boolean;smsConfigured:boolean;createdAt:string;website:{publishedAt:string|null}|null;users:TenantUser[];_count:{items:number;customers:number;orders:number;pages:number;drivers:number;sentMessages:number}};

export default function SupportWorkspace({organizationId,role}:{organizationId:string;role:PlatformAccessRole}){
  const[organization,setOrganization]=useState<Organization|null>(null);
  const[notes,setNotes]=useState<SupportNote[]>([]);
  const[health,setHealth]=useState<{failedMessages:number;blockedAttempts:number}>({failedMessages:0,blockedAttempts:0});
  const[note,setNote]=useState("");
  const[busy,setBusy]=useState(false);
  const[error,setError]=useState("");
  const[notice,setNotice]=useState("");
  const[userSearch,setUserSearch]=useState("");
  const[expired,setExpired]=useState(false);
  const[refreshing,setRefreshing]=useState(false);

  async function load(){
    setRefreshing(true);setError("");
    try{const r=await fetch("/api/admin/organizations/"+organizationId+"/support",{cache:"no-store"});
    const d=await r.json().catch(()=>({}));
    if(!r.ok){setError(d.error||"Could not load tenant support data.");return}
    setOrganization(d.organization);setNotes(d.notes||[]);setHealth(d.health||{failedMessages:0,blockedAttempts:0});
    }catch{setError("Could not load support records. Try refreshing.");}
    finally{setRefreshing(false);}
  }
  useEffect(()=>{setExpired(new URLSearchParams(window.location.search).get("expired")==="1");load()},[organizationId]);

  const setup=useMemo(()=>{
    if(!organization)return [];
    return [
      ["Inventory",organization._count.items>0],
      ["Storefront",!!organization.website?.publishedAt],
      ["First order",organization._count.orders>0],
      ["Stripe",!!organization.stripeAccountId],
      ["Email",organization.emailConfigured],
      ["SMS",organization.smsConfigured],
      ["Custom domain",!!organization.customDomain],
    ] as [string,boolean][];
  },[organization]);

  async function action(payload:any){
    if(busy)return false;setBusy(true);setError("");setNotice("");
    try{const r=await fetch("/api/admin/organizations/"+organizationId+"/support",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const d=await r.json().catch(()=>({}));
    if(!r.ok||!d.success){setError(d.error||"Support action failed.");return false;}setNotice("Support action completed.");await load()
    return r.ok;
    }catch{setError("Could not confirm the action. Refresh before retrying.");return false;}finally{setBusy(false)}
  }

  async function addNote(){
    if(!note.trim())return;
    if(await action({action:"note.create",body:note})){setNote("")}
  }

  const[resetUser,setResetUser]=useState<TenantUser|null>(null),[temporaryPassword,setTemporaryPassword]=useState("");
  function resetPassword(user:TenantUser){setTemporaryPassword("");setResetUser(user);setError("");requestAnimationFrame(()=>document.getElementById("support-reset-review")?.scrollIntoView({block:"center"}));}
  async function confirmReset(){if(!resetUser||temporaryPassword.length<12||busy)return;if(await action({action:"user.reset_password",userId:resetUser.id,password:temporaryPassword})){setResetUser(null);setTemporaryPassword("");}}

  if(!organization)return <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600"><p role={error?"alert":"status"}>{error||"Loading tenant support workspace…"}</p>{error&&<button type="button" disabled={refreshing} onClick={load} className="mt-4 rounded-lg border px-4 py-2 font-semibold">Retry loading support</button>}</div>;

  const done=setup.filter(x=>x[1]).length;
  const pct=Math.round(done/setup.length*100);
  const hints=getSupportHints(organization,health);

  return <div className="space-y-6 pb-20 support-workspace-v2" data-testid="support-workspace-v2">
    <section className="support-hero" id="support-access">
      <div>
        <Link href={"/admin/organizations/"+organization.id} className="text-xs font-black text-blue-600">← Tenant account</Link>
        <div className="support-hero-label">TENANT SUPPORT WORKSPACE</div>
        <h1 className="mt-1 text-3xl font-black tracking-[-.035em]">{organization.name}</h1>
        <p className="support-hero-description">{organization.customDomain||organization.slug+".partyrentalcrm.com"} · <span className={"platform-status "+(organization.status==="active"?"success":"neutral")}>{organization.status}</span></p><div className="support-hero-contact">{organization.contactEmail||"No company email saved"} · {organization.contactPhone||"No phone saved"}</div>
      </div>
      <div className="support-hero-side"><ViewAsTenantButton organizationId={organization.id} label="View as tenant owner" disabled={busy||organization.status==="suspended"||!organization.users.some(u=>u.role==="owner"&&u.isActive&&!u.forcePasswordReset)}/><a href={"/t/"+encodeURIComponent(organization.slug)} target="_blank" rel="noreferrer" className="platform-outline-action">Open storefront ↗</a><p><Icon name="shield"/> 20-minute audited tenant access</p></div>
    </section>
    <TenantAccountNav id={organization.id} role={role} active="support"/>

    {expired&&<section role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><div className="flex flex-wrap items-start justify-between gap-2"><div><strong>Your tenant support session ended.</strong><p className="mt-1">The platform session remains separate. To continue, use View as tenant owner or select an eligible user below. A new audited 20-minute session will be requested.</p></div><button type="button" onClick={()=>setExpired(false)} className="rounded-lg border border-amber-300 px-3 py-2 font-semibold">Dismiss</button></div></section>}
    {(error||notice)&&<div role={error?"alert":"status"} className={"rounded-xl border px-4 py-3 text-sm font-bold "+(error?"border-rose-200 bg-rose-50 text-rose-700":"border-emerald-200 bg-emerald-50 text-emerald-700")}>{error||notice}</div>}

    <section className="support-summary-grid" aria-label="Tenant account summary">
      {[
        ["Setup progress",pct+"%",done+" of "+setup.length+" milestones"],
        ["Users",String(organization.users.length),organization.users.filter(u=>u.isActive).length+" active"],
        ["Message failures",String(health.failedMessages),"tenant communication failures"],
        ["Blocked bookings",String(health.blockedAttempts),"Do Not Rent matches"],
      ].map(([a,b,c])=><div key={a} className="support-metric"><span className="platform-action-icon"><Icon name={a==="Setup progress"?"check":a==="Users"?"users":a==="Message failures"?"mail":"shield"}/></span><div className="text-[9px] font-black uppercase tracking-wide text-slate-400">{a}</div><div className="mt-2 text-3xl font-black">{b}</div><div className="mt-1 text-[11px] text-slate-400">{c}</div></div>)}
    </section>

    <section className="platform-panel" id="support-troubleshooting" aria-label="Guided troubleshooting">
      <div className="platform-panel-title"><div><p>SUPPORT CENTER</p><h2>Guided troubleshooting</h2><small>Review actual account signals, then use the existing authorized controls. No changes are made automatically.</small></div><button type="button" disabled={refreshing||busy} onClick={load} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">{refreshing?"Refreshing…":"Refresh account checks"}</button></div>
      {hints.length?<div className="grid gap-3 md:grid-cols-2">{hints.map(hint=><article key={hint.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4"><h3 className="text-sm font-bold text-slate-900">{hint.title}</h3><p className="mt-2 text-xs leading-5 text-slate-600">{hint.detail}</p><Link href={hint.target==="account"?"/admin/organizations/"+encodeURIComponent(organization.id):"#support-"+hint.target} className="mt-3 inline-block text-xs font-bold text-blue-700 underline">{hint.action} →</Link></article>)}</div>:<p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No signals detected by these account checks. This is not a full system or provider health verification.</p>}
    </section>

    {resetUser&&<section className="platform-panel border-amber-300" id="support-reset-review" aria-label="Review password reset"><div className="platform-panel-title"><div><p>CONFIRM ACCOUNT ACTION</p><h2>Reset password for {resetUser.name}</h2><small>The user must change this temporary password at their next sign-in. Existing sessions are revoked.</small></div></div><label className="block text-sm font-semibold">Temporary password<input type="password" autoComplete="new-password" value={temporaryPassword} onChange={e=>setTemporaryPassword(e.target.value)} className="mt-2 block w-full rounded-lg border p-3" minLength={12} placeholder="At least 12 characters"/></label><div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={busy||temporaryPassword.length<12} onClick={confirmReset} className="rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40">Confirm password reset</button><button type="button" disabled={busy} onClick={()=>{setResetUser(null);setTemporaryPassword("");}} className="rounded-lg border bg-white px-4 py-3 text-sm font-semibold">Cancel</button></div></section>}
    <section className="support-dashboard-grid">
      <div id="support-users" className="platform-panel support-users-panel">
        <div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-black">Tenant users</h2><p className="mt-0.5 text-[11px] text-slate-400">View the account as this user, manage access, or transfer account ownership. Tenant view lasts 20 minutes.</p></div>
        <label className="support-user-search"><Icon name="search"/><input type="search" aria-label="Find tenant users" placeholder="Search name, username or role" value={userSearch} onChange={e=>setUserSearch(e.target.value)}/></label><div className="divide-y divide-slate-100">{!organization.users.some(u=>[u.name,u.username,u.role,u.tenantRole?.name].some(x=>x?.toLowerCase().includes(userSearch.trim().toLowerCase())))&&<p className="px-5 py-4 text-sm text-slate-500">No matching tenant users.</p>}{organization.users.filter(u=>[u.name,u.username,u.role,u.tenantRole?.name].some(x=>x?.toLowerCase().includes(userSearch.trim().toLowerCase()))).map(user=><div key={user.id} className="support-user-row">
          <div><div className="flex flex-wrap items-center gap-2"><b className="text-sm">{user.name}</b><span className="rounded bg-slate-100 px-2 py-0.5 text-[9px] font-black uppercase text-slate-600">{user.role}</span><span className={"rounded px-2 py-0.5 text-[9px] font-black uppercase "+(user.isActive?"bg-emerald-50 text-emerald-700":"bg-rose-50 text-rose-700")}>{user.isActive?"active":"disabled"}</span>{user.forcePasswordReset&&<span className="rounded bg-amber-50 px-2 py-0.5 text-[9px] font-black text-amber-700">RESET REQUIRED</span>}</div><div className="mt-1 text-[11px] text-slate-400">@{user.username} · {user.tenantRole?.name||"No custom role"} · last login {user.lastLoginAt?new Date(user.lastLoginAt).toLocaleString():"never"}</div></div>
          <div className="flex flex-wrap gap-2"><ViewAsTenantButton organizationId={organization.id} userId={user.id} label="View as this user" disabled={busy||!user.isActive||user.forcePasswordReset||organization.status==="suspended"}/><button disabled={busy} onClick={()=>resetPassword(user)} className="rounded-lg border border-slate-200 px-3 py-2 text-[10px] font-black text-slate-600">Reset password</button><button disabled={busy} onClick={()=>confirm("Sign "+user.name+" out of all current sessions?")&&action({action:"user.revoke_sessions",userId:user.id})} className="rounded-lg border border-slate-200 px-3 py-2 text-[10px] font-black text-slate-600">Revoke sessions</button><button disabled={busy} onClick={()=>confirm((user.isActive?"Disable":"Enable")+" "+user.name+"?")&&action({action:user.isActive?"user.disable":"user.enable",userId:user.id})} className="rounded-lg bg-slate-100 px-3 py-2 text-[10px] font-black text-slate-700">{user.isActive?"Disable":"Enable"}</button>{user.role!=="owner"&&<button disabled={busy} onClick={()=>confirm("Transfer ownership to "+user.name+"? Existing owner accounts will become staff.")&&action({action:"user.transfer_owner",userId:user.id})} className="rounded-lg bg-violet-50 px-3 py-2 text-[10px] font-black text-violet-700">Make owner</button>}</div>
        </div>)}</div>
      </div>

      <div className="space-y-5">
        <div id="support-onboarding" className="platform-panel"><div className="platform-panel-title"><div><p>SETUP CHECKLIST</p><h2>Onboarding snapshot</h2></div><strong>{pct}%</strong></div><progress className="support-setup-progress" aria-label="Tenant setup completion" value={pct} max={100}/>
          <div className="mt-4 space-y-2">{setup.map(([label,done])=><div key={label} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"><span className="font-bold">{label}</span><span className={"platform-status "+(done?"success":"neutral")}>{done?"Ready":"Needs setup"}</span></div>)}</div>
        </div>
        <div id="support-notes" className="platform-panel"><div className="platform-panel-title"><div><p>INTERNAL HISTORY</p><h2>Support notes</h2><small>Only platform staff can see these notes.</small></div></div>
          <textarea aria-label="Internal support note" maxLength={5000} value={note} onChange={e=>setNote(e.target.value)} placeholder="Internal note about this tenant…" className="mt-3 min-h-[90px] w-full rounded-xl border border-slate-200 p-3 text-sm"/>
          <button disabled={busy||!note.trim()} onClick={addNote} className="mt-2 w-full rounded-xl bg-slate-950 px-3 py-2.5 text-xs font-black text-white disabled:opacity-40">Add internal note</button>
          <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">{notes.length?notes.map(n=><div key={n.id} className="rounded-xl bg-slate-50 p-3"><p className="text-xs leading-5 text-slate-600">{n.body}</p><div className="mt-2 text-[9px] text-slate-400">{new Date(n.createdAt).toLocaleString()} · {n.createdBy}</div></div>):<div className="text-xs text-slate-400">No support notes yet.</div>}</div>
        </div>
      </div>
    </section>
    <div className="!mt-0"><TenantSupportHelper key={organization.id} organizationId={organization.id} organizationName={organization.name} milestones={setup} hints={hints} expired={expired} refreshing={refreshing||busy} error={error} onRefresh={load}/></div>
  </div>;
}
