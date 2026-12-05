"use client";

import {useState} from "react";
import Link from "next/link";
import Icon from "@/app/dashboard/components/Icon";
import {domainRequestBody,domainRequestSubject,hostedRentalHostname,normalizeRequestedDomain} from "@/lib/tenantDomainRequest";

type DomainRequest={number:number;subject:string;status:string};
export default function DomainSetupCard({slug,customDomain,initialRequest,canRequest,published}:{slug:string;customDomain:string|null;initialRequest:DomainRequest|null;canRequest:boolean;published:boolean}){
  const [request,setRequest]=useState(initialRequest);
  const [domain,setDomain]=useState("");
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const hostname=hostedRentalHostname(slug);
  async function submit(event:React.FormEvent){
    event.preventDefault();
    if(busy||!canRequest)return;
    setError("");setNotice("");
    const normalized=normalizeRequestedDomain(domain);
    if(!normalized){setError("Enter a valid external domain you own, such as yourbusiness.com.");return;}
    if(request?.subject===domainRequestSubject(normalized)&&["open","pending"].includes(request.status)){setError("That domain already has an active support request. Reply to the existing request instead.");return;}
    setBusy(true);
    try{
      const body=new FormData();
      body.set("subject",domainRequestSubject(normalized));body.set("category","website");body.set("area","Edit Website");body.set("priority","normal");body.set("body",domainRequestBody(normalized));
      const res=await fetch("/api/support/tickets",{method:"POST",body});
      const data=await res.json().catch(()=>null);
      if(!res.ok||!data?.ticket?.number)throw Error(data?.error||"Could not confirm your request. Check Help & Support before trying again.");
      setRequest({number:data.ticket.number,subject:domainRequestSubject(normalized),status:"open"});setDomain("");setNotice("Domain request submitted to our hosting team.");
    }catch(e){setError(e instanceof Error?e.message:"Could not submit the request.");}
    finally{setBusy(false);}
  }
  return <section data-testid="domain-setup-card" className="min-w-0 overflow-hidden rounded-2xl border border-green-200 bg-white shadow-sm">
    <div className="bg-gradient-to-br from-[#173b26] to-[#2c7047] p-5 text-white">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-green-100"><Icon name="globe" className="h-5 w-5"/> Website & hosting</div>
      <h2 className="mt-2 text-xl font-black">Your website address</h2>
      <p className="mt-2 text-xs leading-5 text-green-100">Your business has its own included subdomain. Build first, then publish whenever you're ready.</p>
      <div className="mt-4 rounded-xl border border-white/25 bg-white/10 p-3"><p className="text-[11px] font-semibold uppercase tracking-wide text-green-100">Included address</p><a data-testid="included-domain" href={"https://"+hostname} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-sm font-bold text-white underline underline-offset-2">{hostname}</a><p className="mt-2 text-xs text-green-100">{published?"Publication recorded":"Not published yet"} · Open link to check actual public appearance.</p></div>
    </div>
    <div className="space-y-4 p-5">
      <div><h3 className="text-base font-bold text-slate-900">Bring your own domain</h3><p className="mt-1 text-xs leading-5 text-slate-600">Keep using your included address, or request a domain you own. You do not need to transfer ownership to us.</p></div>
      {customDomain&&<div className="rounded-lg border border-slate-200 bg-slate-50 p-3"><p className="text-xs font-bold">Saved custom-domain mapping</p><p className="mt-1 break-all text-sm font-semibold">{customDomain}</p><p className="mt-1 text-xs text-slate-600">A saved address alone does not prove DNS or HTTPS is working.</p></div>}
      {request&&<div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950"><p className="font-bold">Request #{request.number} · {request.status==="open"?"Waiting on support":request.status==="pending"?"Waiting on your reply":request.status==="resolved"?"Resolved by support":"Closed"}</p><p className="mt-1 break-words text-xs">{request.subject}</p><Link href="/dashboard/help#my-requests" className="mt-2 inline-block text-xs font-bold underline">Review request and replies →</Link><p className="mt-2 text-xs leading-5">Submitting a request does not connect the domain.</p></div>}
      {canRequest?<form onSubmit={submit} className="space-y-3"><label className="block text-xs font-bold text-slate-700">Domain you own<input value={domain} onChange={e=>setDomain(e.target.value)} maxLength={260} autoComplete="off" placeholder="yourbusiness.com" required className="mt-2 block w-full min-w-0 rounded-lg border border-slate-300 px-3 py-3 text-base"/></label><button type="submit" disabled={busy||!domain.trim()} className="min-h-11 w-full rounded-lg bg-green-800 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{busy?"Submitting…":"Request domain connection"}</button></form>:<p className="text-xs font-semibold text-slate-600">Only the actual business owner can submit this request; support view is read-only here.</p>}
      {notice&&<p role="status" className="rounded-lg bg-green-50 p-3 text-xs font-semibold text-green-900">{notice}</p>}{error&&<p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs font-semibold text-rose-800">{error}</p>}
      <ol className="space-y-2 border-t border-slate-200 pt-4 text-xs leading-5 text-slate-600"><li><b className="text-slate-900">1. Request:</b> Tell us the domain you control.</li><li><b className="text-slate-900">2. Verify:</b> Our team will provide the correct DNS instructions and verify ownership, routing and SSL.</li><li><b className="text-slate-900">3. Launch:</b> Review the site and publish when ready. Keep existing DNS and mail records until the cutover is approved.</li></ol>
      <Link href="/dashboard/website" className="flex min-h-11 items-center justify-between rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm font-bold text-green-900">{published?"Manage published website":"Review website & go live"}<Icon name="arrow" className="h-4 w-4"/></Link>
      <p className="text-xs leading-5 text-slate-500">Website publication does not approve or activate merchant payments.</p>
    </div>
  </section>
}
