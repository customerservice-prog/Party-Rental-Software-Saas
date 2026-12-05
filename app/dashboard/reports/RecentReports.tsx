"use client";

import Link from "next/link";
import {createContext,useContext,useEffect,useState,type ReactNode,type MouseEvent} from "react";
import type {TenantReportLink} from "./ReportLibrary";

const RecentContext=createContext<{reports:TenantReportLink[];clear:()=>void}>({reports:[],clear:()=>{}});

function parseRecent(raw:string|null,allowed:Set<string>):string[]{
 try{
  const values:unknown=JSON.parse(raw||"[]");
  if(!Array.isArray(values))return [];
  return [...new Set(values.filter((value):value is string=>typeof value==="string"&&allowed.has(value)))].slice(0,5);
 }catch{return [];}
}

export function ReportHistory({scope,reports,children}:{scope:string;reports:TenantReportLink[];children:ReactNode}){
 const key="tenant-report-history:v1:"+scope;
 const [history,setHistory]=useState<string[]>([]);
 const permitted=new Set(reports.map(report=>report.title));
 useEffect(()=>{
  try{setHistory(parseRecent(window.localStorage.getItem(key),new Set(reports.map(report=>report.title))));}
  catch{setHistory([]);}
 },[key,reports]);
 function record(event:MouseEvent<HTMLDivElement>){
  if(!(event.target instanceof Element))return;
  const title=event.target.closest("a[data-report-title]")?.getAttribute("data-report-title");
  if(!title||!permitted.has(title))return;
  let next=[title,...history.filter(value=>value!==title)].slice(0,5);
  try{
   const previous=parseRecent(window.localStorage.getItem(key),permitted);
   next=[title,...previous.filter(value=>value!==title)].slice(0,5);
   window.localStorage.setItem(key,JSON.stringify(next));
  }catch{/* Storage can be disabled; keep the current in-memory history. */}
  setHistory(next);
 }
 function clear(){
  try{window.localStorage.removeItem(key);}catch{}
  setHistory([]);
 }
 const recent=history.flatMap(title=>reports.find(report=>report.title===title)||[]);
 return <RecentContext.Provider value={{reports:recent,clear}}><div onClickCapture={record}>{children}</div></RecentContext.Provider>;
}

export function RecentReports(){
 const {reports,clear}=useContext(RecentContext);
 if(!reports.length)return null;
 return <section className="mb-8" aria-label="Recent Reports">
  <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-base font-bold text-slate-900">Recent Reports</h2><button type="button" onClick={clear} className="text-xs font-semibold text-green-800 hover:underline">Clear history</button></div>
  <div className="friendly-admin-card !p-0 divide-y divide-slate-100">{reports.map(report=><Link key={report.title} data-report-title={report.title} href={report.href} className="flex items-center justify-between gap-3 px-4 py-3 text-sm font-medium hover:bg-slate-50"><span>{report.title}</span><span aria-hidden="true" className="text-slate-400">→</span></Link>)}</div>
 </section>;
}
