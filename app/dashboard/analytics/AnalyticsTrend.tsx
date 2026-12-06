"use client";
import {useState} from "react";
import {Area,AreaChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import {csvSummary} from "@/lib/tenantAnalytics";
export function AnalyticsExport({rows}:{rows:{label:string;value:string|number}[]}){
 function download(){const blob=new Blob([csvSummary(rows)],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="analytics-overview.csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);}
 return <button type="button" className="analytics-reference-button" onClick={download}>↑ Export</button>;
}
export default function AnalyticsTrend({data}:{data:{label:string;revenue:number;orders:number}[]}){
 const [metric,setMetric]=useState<"revenue"|"orders">("revenue");
 return <><div className="analytics-chart-switch" role="group" aria-label="Revenue performance measure"><button type="button" aria-pressed={metric==="revenue"} onClick={()=>setMetric("revenue")}>Revenue</button><button type="button" aria-pressed={metric==="orders"} onClick={()=>setMetric("orders")}>Orders</button></div><div className="analytics-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data} margin={{top:8,right:12,left:0,bottom:8}}><CartesianGrid vertical={false} stroke="#edf0f2"/><XAxis dataKey="label" tick={{fontSize:11,fill:"#64748b"}} interval="preserveStartEnd" tickLine={false}/><YAxis width={64} tick={{fontSize:11,fill:"#64748b"}} tickLine={false} allowDecimals={metric==="revenue"} tickFormatter={value=>metric==="revenue"?"$"+Number(value).toLocaleString("en-US",{notation:"compact"}):String(value)}/><Tooltip formatter={(value:number)=>metric==="revenue"?Number(value).toLocaleString("en-US",{style:"currency",currency:"USD"}):value}/><Area type="linear" dataKey={metric} name={metric==="revenue"?"Booked sales":"Booked orders"} stroke="#16a34a" strokeWidth={2.5} fill="#e8f5ec" isAnimationActive={false}/></AreaChart></ResponsiveContainer></div></>;
}
