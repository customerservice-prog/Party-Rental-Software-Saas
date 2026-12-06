"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import type {BookingOptions} from "@/lib/orderBookingOptions";

const KEEP="__keep_current__";
export default function OrderBookingDetails({orderId,bookingReference,setupSurface,canEdit}:{orderId:string;bookingReference:string|null;setupSurface:string|null;canEdit:boolean}){
  const router=useRouter();
  const [options,setOptions]=useState<BookingOptions|null>(null),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [referenceId,setReferenceId]=useState(KEEP),[surfaceId,setSurfaceId]=useState(KEEP);
  async function edit(){
    setOpen(true);setBusy(true);setError("");setNotice("");setReferenceId(KEEP);setSurfaceId(KEEP);setOptions(null);
    try{const r=await fetch("/api/orders/booking-options",{cache:"no-store"});if(!r.ok)throw Error("Could not load the available booking details.");setOptions(await r.json());}
    catch(e){setError(e instanceof Error?e.message:"Could not load booking details.");}finally{setBusy(false);}
  }
  async function save(){
    if(busy||!options)return;
    const body={...(referenceId===KEEP?{}:{referenceId:referenceId||null}),...(surfaceId===KEEP?{}:{setupSurfaceId:surfaceId||null})};
    if(!Object.keys(body).length)return;
    setBusy(true);setError("");
    try{const response=await fetch("/api/orders/"+encodeURIComponent(orderId)+"/booking-options",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||"Could not save booking details.");setOpen(false);setNotice("Booking details updated.");router.refresh();}
    catch(e){setError(e instanceof Error?e.message:"Could not save booking details.");}finally{setBusy(false);}
  }
  return <section className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-3" aria-label="Booking details">
    <div className="flex items-center justify-between gap-2"><h3 className="text-xs font-bold text-slate-700">Booking details</h3>{canEdit&&!open&&<button type="button" onClick={()=>void edit()} className="text-xs font-semibold text-[#1a6fd4]">Edit booking details</button>}</div>
    <dl className="space-y-2 text-xs"><div><dt className="text-slate-500">Referral source</dt><dd className="mt-0.5 break-words font-medium text-slate-800">{bookingReference||"Not specified"}</dd></div><div><dt className="text-slate-500">Setup surface</dt><dd className="mt-0.5 break-words font-medium text-slate-800">{setupSurface||"Not specified"}</dd></div></dl>
    {notice&&<p role="status" className="text-xs text-green-800">{notice}</p>}
    {open&&<div className="space-y-3 border-t pt-3">
      {busy&&!options&&<p role="status" className="text-xs text-slate-600">Loading booking details…</p>}
      {options&&<><label className="block text-xs font-bold">Referral source<select className="friendly-admin-field mt-1 w-full" value={referenceId} onChange={e=>setReferenceId(e.target.value)}><option value={KEEP}>Keep current</option><option value="">Clear selection</option>{options.references.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label><label className="block text-xs font-bold">Setup surface<select className="friendly-admin-field mt-1 w-full" value={surfaceId} onChange={e=>setSurfaceId(e.target.value)}><option value={KEEP}>Keep current</option><option value="">Clear selection</option>{options.setupSurfaces.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label><p className="text-xs text-slate-500">Only active settings are selectable. Existing historical labels stay unchanged unless you edit them.</p></>}
      {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
      <div className="flex gap-2"><button type="button" onClick={()=>void save()} disabled={busy||!options||(referenceId===KEEP&&surfaceId===KEEP)} className="friendly-admin-primary disabled:opacity-50">Save details</button><button type="button" disabled={busy} onClick={()=>{setOpen(false);setError("");}} className="friendly-admin-secondary">Cancel</button></div>
    </div>}
  </section>;
}
