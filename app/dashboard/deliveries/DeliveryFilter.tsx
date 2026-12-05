"use client";
import {useRouter} from "next/navigation";
export default function DeliveryFilter({month,year,date,type,status,driver,drivers}:{month:number;year:number;date?:string;type:string;status:string;driver:string;drivers:{id:string;name:string}[]}){
 const router=useRouter();
 const options=[["active:all","Active - All"],["active:delivery","Active - Deliveries"],["active:collection","Active - Event pickups"],["active:pickup","Active - Customer pickup / return"],["all:all","All saved records"],["cancelled:all","Canceled records"]];
 function apply(s:string,t:string,d:string){const q=new URLSearchParams({month:String(month),year:String(year),status:s,type:t});if(date)q.set("date",date);if(d!=="all")q.set("driver",d);router.push("/dashboard/deliveries?"+q.toString());}
 return <><select aria-label="Delivery calendar filter" value={status+":"+type} onChange={e=>{const[s,t]=e.target.value.split(":");apply(s,t,driver);}}>{options.map(([v,label])=><option key={v} value={v}>{label}</option>)}{!options.some(([v])=>v===status+":"+type)&&<option value={status+":"+type}>Current filter</option>}</select>
 <select aria-label="Order-assigned driver filter" value={driver} onChange={e=>apply(status,type,e.target.value)}><option value="all">All drivers</option>{drivers.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}{driver==="__unavailable"&&<option value="__unavailable" disabled>Unavailable driver</option>}</select></>;
}
