"use client";
import {useRouter} from "next/navigation";
export default function DeliveryFilter({month,year,date,type,status}:{month:number;year:number;date?:string;type:string;status:string}){
 const router=useRouter();
 const options=[["active:all","Active - All"],["active:delivery","Active - Deliveries"],["active:collection","Active - Event pickups"],["active:pickup","Active - Customer pickup / return"],["all:all","All saved records"],["cancelled:all","Canceled records"]];
 return <select aria-label="Delivery calendar filter" value={status+":"+type} onChange={e=>{const[s,t]=e.target.value.split(":");const q=new URLSearchParams({month:String(month),year:String(year),status:s,type:t});if(date)q.set("date",date);router.push("/dashboard/deliveries?"+q.toString());}}>{options.map(([v,label])=><option key={v} value={v}>{label}</option>)}{!options.some(([v])=>v===status+":"+type)&&<option value={status+":"+type}>Current filter</option>}</select>
}
