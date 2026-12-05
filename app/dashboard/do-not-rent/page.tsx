"use client";
import {useEffect,useRef,useState,FormEvent} from "react";
import {useSearchParams} from "next/navigation";

type Restriction={id:string;name:string|null;email:string|null;phone:string|null;address:string|null;reason:string|null;isActive:boolean;createdAt:string};
type Customer={id:string;firstName:string;lastName:string;email:string;phone:string|null;address:string|null;city:string|null;state:string|null;zip:string|null};
const REASON_CATEGORIES=["Payment Issue","Chargeback","Equipment Damage","Equipment Not Returned","Unsafe Property / Site","Abusive / Threatening Conduct","Fraud Concern","Repeated Policy Violations","Unauthorized Use","Other"];

export default function DoNotRentManager(){
 const searchParams=useSearchParams();
 const initialQuery=searchParams.get("q")||"";
 const requestedAdd=searchParams.get("add")==="1";
 const[restrictions,setRestrictions]=useState<Restriction[]>([]);
 const[loading,setLoading]=useState(true),[query,setQuery]=useState(initialQuery),[statusFilter,setStatusFilter]=useState("active"),[showAdd,setShowAdd]=useState(requestedAdd),[error,setError]=useState("");
 const[busy,setBusy]=useState(false),[loadError,setLoadError]=useState("");
 const requestSequence=useRef(0);
 const[activeCount,setActiveCount]=useState(0),[restrictedAddressCount,setRestrictedAddressCount]=useState(0),[recentBlockedAttempts,setRecentBlockedAttempts]=useState(0);
 const[customerSearch,setCustomerSearch]=useState(""),[customerResults,setCustomerResults]=useState<Customer[]>([]);
 const[reasonCategory,setReasonCategory]=useState(REASON_CATEGORIES[0]);
 const[form,setForm]=useState({name:searchParams.get("name")||"",email:searchParams.get("email")||"",phone:searchParams.get("phone")||"",address:searchParams.get("address")||"",reason:""});

 async function loadRestrictions(q=query,status=statusFilter){
  const requestId=++requestSequence.current;
  setLoading(true);setLoadError("");
  try{
   const params=new URLSearchParams();
   if(q)params.set("q",q);
   if(status)params.set("status",status);
   const res=await fetch("/api/do-not-rent?"+params.toString());
   const data=await res.json();
   if(!res.ok)throw new Error(data.error||"Could not load restrictions");
   if(requestId!==requestSequence.current)return;
   setRestrictions(data.restrictions||[]);
   setActiveCount(data.activeCount||0);
   setRestrictedAddressCount(data.restrictedAddressCount||0);
   setRecentBlockedAttempts(data.recentBlockedAttempts||0);
  }catch(err){if(requestId===requestSequence.current)setLoadError(err instanceof Error?err.message:"Could not load restrictions");}finally{if(requestId===requestSequence.current)setLoading(false);}
 }

 useEffect(()=>{const timer=setTimeout(()=>void loadRestrictions(query,statusFilter),200);return()=>{clearTimeout(timer);requestSequence.current++;};},[query,statusFilter]);
 useEffect(()=>{
  if(!customerSearch.trim()){setCustomerResults([]);return;}
  const timer=setTimeout(()=>{
   fetch("/api/customers?q="+encodeURIComponent(customerSearch))
    .then(r=>r.ok?r.json():[])
    .then(data=>setCustomerResults(Array.isArray(data)?data:[]))
    .catch(()=>setCustomerResults([]));
  },200);
  return()=>clearTimeout(timer);
 },[customerSearch]);

 function pickCustomer(customer:Customer){
  setForm(current=>({...current,
   name:(customer.firstName+" "+customer.lastName).trim(),
   email:customer.email||"",
   phone:customer.phone||"",
   address:[customer.address,customer.city,customer.state,customer.zip].filter(Boolean).join(", "),
  }));
  setCustomerSearch("");
  setCustomerResults([]);
 }

 async function handleCreate(e:FormEvent){
  e.preventDefault();setError("");
  if(!form.email.trim()&&!form.phone.trim()&&!form.address.trim()){setError("Provide at least an email, phone, or address to restrict");return;}
  const reason=[reasonCategory,form.reason.trim()].filter(Boolean).join(": ");
  if(busy)return;setBusy(true);
  try{
  const res=await fetch("/api/do-not-rent",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:form.name||null,email:form.email||null,phone:form.phone||null,address:form.address||null,reason:reason||null})});
  const data=await res.json();
  if(!res.ok){setError(data.error||"Failed to add restriction");return;}
  setForm({name:"",email:"",phone:"",address:"",reason:""});
  setReasonCategory(REASON_CATEGORIES[0]);setCustomerSearch("");setCustomerResults([]);setShowAdd(false);
  await loadRestrictions(query,statusFilter);
  }catch(err){setError(err instanceof Error?err.message:"Failed to create restriction");}finally{setBusy(false);}
 }
 async function mutate(url:string,options:RequestInit){
  if(busy)return;
  setBusy(true);setError("");
  try{
   const response=await fetch(url,options);
   const data=await response.json();
   if(!response.ok)throw new Error(data.error||"Could not update restriction");
   await loadRestrictions(query,statusFilter);
  }catch(err){setError(err instanceof Error?err.message:"Could not update restriction");}finally{setBusy(false);}
 }
 async function toggleActive(r:Restriction){
  const reason=r.isActive?window.prompt("Reason for deactivating this restriction:")?.trim():"";
  if(r.isActive&&!reason)return;
  await mutate("/api/do-not-rent",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:r.id,isActive:!r.isActive,reason})});
 }
 async function handleDelete(id:string){if(!confirm("Delete this restriction? This cannot be undone. Deactivate instead to retain the restriction."))return;await mutate("/api/do-not-rent?id="+encodeURIComponent(id),{method:"DELETE"});}
 function handleSearch(e:FormEvent){e.preventDefault();void loadRestrictions(query,statusFilter);}

 return <div className="friendly-admin-page is-wide dnr-reference-page">
  <div className="friendly-admin-head"><div><h1>Do Not Rent</h1><p>Rental restrictions for customers, contacts, and locations.</p></div><div className="friendly-admin-actions"><button type="button" onClick={()=>setShowAdd(v=>!v)} className="friendly-admin-primary">{showAdd?"Cancel":"+ Add Restriction"}</button></div></div>

  <div className="friendly-admin-kpis">
   <div className="friendly-admin-kpi"><small>Active Restrictions</small><strong>{activeCount}</strong></div>
   <div className="friendly-admin-kpi"><small>Restricted Addresses</small><strong>{restrictedAddressCount}</strong></div>
   <div className="friendly-admin-kpi"><small>Blocked Attempts (30d)</small><strong>{recentBlockedAttempts}</strong></div>
   <div className="friendly-admin-kpi"><small>Records in View</small><strong>{restrictions.length}</strong></div>
  </div>

  {loadError&&<div role="alert" className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{loadError}</div>}
  {error&&<div role="alert" className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
  {showAdd&&<form onSubmit={handleCreate} className="friendly-admin-card accent-red">
   <div className="friendly-admin-card-title">New Rental Restriction</div>
   <div className="mb-4">
    <label className="text-xs font-medium text-gray-700">Search existing customer (optional)</label>
    <input aria-label="Search existing customer" type="search" className="friendly-admin-field mt-1 w-full max-w-lg" placeholder="Search by name, email, or phone..." value={customerSearch} onChange={e=>setCustomerSearch(e.target.value)}/>
    {customerResults.length>0&&<div className="mt-1 max-w-lg overflow-hidden rounded border border-slate-200 bg-white">{customerResults.map(customer=><button key={customer.id} type="button" onClick={()=>pickCustomer(customer)} className="block w-full border-b border-slate-100 px-3 py-2 text-left text-xs hover:bg-slate-50 last:border-0"><b>{customer.firstName} {customer.lastName}</b><span className="ml-2 text-slate-500">{customer.email}{customer.phone?" · "+customer.phone:""}</span></button>)}</div>}
   </div>
   <div className="grid gap-3 md:grid-cols-2">
    <label className="text-xs font-medium text-gray-700">Name<input className="friendly-admin-field mt-1 w-full" placeholder="Jane Doe" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
    <label className="text-xs font-medium text-gray-700">Email<input type="email" className="friendly-admin-field mt-1 w-full" placeholder="jane@example.com" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
    <label className="text-xs font-medium text-gray-700">Phone<input className="friendly-admin-field mt-1 w-full" placeholder="(555) 555-5555" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label>
    <label className="text-xs font-medium text-gray-700">Address<input className="friendly-admin-field mt-1 w-full" placeholder="123 Main St, City, State ZIP" value={form.address} onChange={e=>setForm({...form,address:e.target.value})}/></label>
    <label className="text-xs font-medium text-gray-700">Reason category<select aria-label="Reason category" className="friendly-admin-field mt-1 w-full" value={reasonCategory} onChange={e=>setReasonCategory(e.target.value)}>{REASON_CATEGORIES.map(reason=><option key={reason}>{reason}</option>)}</select></label>
    <label className="text-xs font-medium text-gray-700">Internal notes<input className="friendly-admin-field mt-1 w-full" placeholder="Details for staff reviewing this restriction..." value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/></label>
   </div>
   <div className="mt-4 flex gap-2"><button className="friendly-admin-primary" disabled={busy} type="submit">Create Restriction</button><button type="button" onClick={()=>setShowAdd(false)} className="friendly-admin-secondary">Cancel</button></div>
  </form>}

  <form onSubmit={handleSearch} className="dnr-reference-search">
   <input aria-label="Search restrictions" type="search" placeholder="Search by name, email, phone, or address..." value={query} onChange={e=>setQuery(e.target.value)}/>
   <select aria-label="Status" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="active">Active</option><option value="inactive">Inactive</option><option value="">All</option></select>
   <button type="submit" className="sr-only">Search</button>
  </form>
  <div className="dnr-reference-list">
   {loading?<p className="dnr-reference-empty" role="status">Loading restrictions…</p>:restrictions.map(r=><article className="dnr-reference-record" key={r.id} data-testid="restriction-record">
    <details className="dnr-reference-details"><summary><div className="dnr-reference-identity"><b>{r.name||r.email||r.phone||"Restricted location"}</b><span>{r.address||""}</span><span>{r.email||r.phone?"Contact":"Address"}{r.email?" · 1 email":""}{r.phone?" · 1 phone":""}</span></div><span className="dnr-reference-reason">{r.reason?.split(":")[0]||"Details"}</span><time dateTime={r.createdAt}>{new Date(r.createdAt).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"})}</time><span className={"dnr-status "+(r.isActive?"active":"inactive")}>{r.isActive?"Active":"Inactive"}</span></summary>
     <div className="dnr-reference-expanded"><dl><dt>Email</dt><dd>{r.email||"—"}</dd><dt>Phone</dt><dd>{r.phone||"—"}</dd><dt>Address</dt><dd>{r.address||"—"}</dd><dt>Reason</dt><dd>{r.reason||"No reason recorded"}</dd></dl><button type="button" disabled={busy} onClick={()=>handleDelete(r.id)} className="text-sm font-semibold text-red-700 hover:underline">Delete</button></div>
    </details><button type="button" disabled={busy} onClick={()=>toggleActive(r)} className={"dnr-reference-action "+(r.isActive?"deactivate":"reactivate")}>{r.isActive?"Deactivate restriction":"Reactivate restriction"}</button>
   </article>)}
   {!loading&&!loadError&&restrictions.length===0&&<p className="dnr-reference-empty">No restrictions found.</p>}
  </div>
 </div>;
}
