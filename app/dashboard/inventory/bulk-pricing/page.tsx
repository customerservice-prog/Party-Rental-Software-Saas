"use client";
import Link from "next/link";
import {useEffect,useMemo,useState} from "react";
import {calculateBulkPrice,type BulkPriceMode} from "@/lib/bulkPricing";
type Item={id:string;name:string;cost:number;category?:{name:string}|null};
const usd=(amount:number)=>amount.toLocaleString("en-US",{style:"currency",currency:"USD"});

export default function BulkPricingPage(){
 const [items,setItems]=useState<Item[]>([]),[query,setQuery]=useState(""),[selected,setSelected]=useState<string[]>([]),[mode,setMode]=useState<BulkPriceMode>("percentage"),[value,setValue]=useState(""),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function load(){
  setLoading(true);setError("");setSelected([]);
  try{const res=await fetch("/api/items",{cache:"no-store"});const data=await res.json();if(!res.ok)throw Error(data.error||"You cannot view inventory.");setItems(Array.isArray(data.items)?data.items:[])}catch(err){setError(err instanceof Error?err.message:"Unable to load inventory.");setItems([])}finally{setLoading(false)}
 }
 useEffect(()=>{void load()},[]);
 const visible=useMemo(()=>items.filter(i=>(i.name+" "+(i.category?.name||"")).toLowerCase().includes(query.trim().toLowerCase())),[items,query]);
 const chosen=items.filter(i=>selected.includes(i.id));
 const preview=chosen.map(i=>({id:i.id,expectedPrice:i.cost,newPrice:value.trim()===""?null:calculateBulkPrice(i.cost,mode,Number(value))}));
 const valid=preview.length>0&&preview.length<=200&&preview.every(p=>p.newPrice!==null);
 const changeCount=preview.filter(p=>p.newPrice!==null&&p.newPrice!==p.expectedPrice).length;
 function select(id:string){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):old.length<200?[...old,id]:old)}
 async function apply(){
  if(!valid||!changeCount||saving)return;
  if(!window.confirm("Update "+changeCount+" rental price(s) for future bookings? Existing order line prices will not be changed."))return;
  setSaving(true);setError("");setNotice("");
  try{const response=await fetch("/api/items/bulk-pricing",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({changes:preview.filter(p=>p.newPrice!==p.expectedPrice)})});const result=await response.json();if(!response.ok)throw Error(result.error||"No prices were confirmed saved.");await load();setNotice(result.updated+" rental price(s) updated.");setValue("")}catch(err){setError(err instanceof Error?err.message:"Unable to confirm the change.")}finally{setSaving(false)}
 }
 return <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
  <header className="rounded-2xl border border-green-200 bg-[#f2f7f0] p-5"><Link href="/dashboard/settings" className="text-sm font-bold text-green-800">← Settings</Link><h1 className="mt-3 text-3xl font-black">Bulk rental pricing</h1><p className="mt-2 max-w-2xl text-sm text-slate-600">Select items, preview new rental prices and apply once. Past orders and acquisition costs are not modified.</p></header>
  <section data-coach="bulk-adjust" className="rounded-xl border bg-white p-4 sm:p-5"><div className="grid gap-4 sm:grid-cols-3"><label className="block text-sm font-bold">Search equipment<input value={query} disabled={saving} onChange={e=>setQuery(e.target.value)} className="mt-2 w-full rounded-lg border p-2.5 font-normal" placeholder="Item or category"/></label><label className="block text-sm font-bold">Price adjustment<select value={mode} disabled={saving} onChange={e=>setMode(e.target.value as BulkPriceMode)} className="mt-2 w-full rounded-lg border p-2.5 font-normal"><option value="percentage">Increase or decrease by %</option><option value="amount">Add or subtract dollars</option><option value="set">Set a specific price</option></select></label><label className="block text-sm font-bold">{mode==="percentage"?"Percent adjustment":mode==="amount"?"Dollar adjustment":"New rental price ($)"}<input type="number" step="0.01" value={value} disabled={saving} onChange={e=>setValue(e.target.value)} placeholder={mode==="set"?"100.00":"10 or -10"} className="mt-2 w-full rounded-lg border p-2.5 font-normal"/></label></div><p className="mt-3 text-xs text-slate-600">A negative adjustment lowers the price. Prices cannot be negative or exceed $1,000,000. Choose at most 200 items.</p></section>
  {error&&<p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
  <section data-coach="bulk-selection" className="overflow-hidden rounded-xl border bg-white"><div className="flex flex-wrap items-center justify-between gap-3 border-b p-4"><div className="text-sm font-bold">{selected.length} selected · {changeCount} changed prices</div><div className="flex flex-wrap gap-2"><button type="button" disabled={saving||loading} onClick={()=>setSelected(old=>Array.from(new Set([...old,...visible.map(i=>i.id)])).slice(0,200))} className="rounded border px-3 py-2 text-sm">Select visible</button><button type="button" disabled={saving} onClick={()=>setSelected([])} className="rounded border px-3 py-2 text-sm">Clear</button><button type="button" disabled={saving||loading} onClick={()=>{setNotice("");void load()}} className="rounded border px-3 py-2 text-sm">Reload prices</button></div></div>
   {loading?<p className="p-5 text-sm">Loading inventory…</p>:visible.length===0?<p className="p-5 text-sm text-slate-500">No matching inventory. <Link href="/dashboard/inventory/new" className="font-bold underline">Add an item</Link>.</p>:<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-100"><tr><th scope="col" className="p-3">Select</th><th scope="col" className="p-3">Equipment</th><th scope="col" className="p-3">Current</th><th scope="col" className="p-3">New price</th></tr></thead><tbody>{visible.map(i=>{const row=preview.find(p=>p.id===i.id);return <tr key={i.id} className="border-t"><td className="p-3"><input type="checkbox" checked={selected.includes(i.id)} disabled={saving||(!selected.includes(i.id)&&selected.length>=200)} onChange={()=>select(i.id)} aria-label={"Select "+i.name}/></td><td className="p-3"><b>{i.name}</b><div className="text-xs text-slate-500">{i.category?.name}</div></td><td className="whitespace-nowrap p-3">{usd(i.cost)}</td><td className="whitespace-nowrap p-3 font-bold">{!row?"—":row.newPrice===null?"Enter valid adjustment":usd(row.newPrice)}</td></tr>})}</tbody></table></div>}
  </section>
  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4"><span className="text-sm text-slate-600">Review every changed price before applying.</span><button data-coach="bulk-apply" type="button" disabled={!valid||!changeCount||saving||loading} onClick={apply} className="rounded-lg bg-green-800 px-5 py-3 font-bold text-white disabled:opacity-40">{saving?"Saving…":"Apply "+changeCount+" price changes"}</button></div>
 </div>;
}
