"use client";
import {useEffect,useState} from "react";

type Meeting={id:string;title:string;scheduledAt:string;notes:string|null};

export default function HomeMeetings({contactEmail}:{contactEmail:string|null}){
 const[meetings,setMeetings]=useState<Meeting[]>([]);
 const[loading,setLoading]=useState(true);
 const[showForm,setShowForm]=useState(false);
 const[view,setView]=useState<"upcoming"|"history">("upcoming");
 const[title,setTitle]=useState("");
 const[scheduledAt,setScheduledAt]=useState("");
 const[saving,setSaving]=useState(false);
 const[error,setError]=useState("");

 async function load(){
  setLoading(true);
  try{const res=await fetch("/api/meetings",{cache:"no-store"});if(!res.ok)throw Error("Meetings could not be loaded");const data=await res.json();setMeetings(Array.isArray(data.meetings)?data.meetings:[]);}
  catch(err){setError(err instanceof Error?err.message:"Could not load meetings");}
  finally{setLoading(false);}
 }
 useEffect(()=>{load();},[]);

 async function handleAdd(){
  setError("");
  if(!title.trim()||!scheduledAt){setError("Title and date/time are required");return;}
  setSaving(true);
  try{
   const res=await fetch("/api/meetings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,scheduledAt:new Date(scheduledAt).toISOString()})});
   if(!res.ok){const data=await res.json();setError(data.error||"Failed to add meeting");return;}
   setTitle("");setScheduledAt("");setShowForm(false);await load();
  }finally{setSaving(false);}
 }
 async function handleDelete(id:string){await fetch("/api/meetings?id="+id,{method:"DELETE"});await load();}
 const upcoming=meetings.filter(m=>new Date(m.scheduledAt)>=new Date()),history=meetings.filter(m=>new Date(m.scheduledAt)<new Date()),visible=view==="upcoming"?upcoming:history;

 return <section className="tenant-panel phase2-meetings">
  <div className="home-meeting-header"><div><small>INTERVIEW & VIDEO MEETING CENTER</small><h2>Your meetings, managed here</h2><p>Prepare internal interviews and calls in your admin. Save a meeting before opening your own video or email service.</p></div><button onClick={()=>setShowForm(v=>!v)}>+ New interview</button></div>
  <div className="home-meeting-tabs"><div><button type="button" aria-pressed={view==="upcoming"} onClick={()=>setView("upcoming")}>Upcoming ({upcoming.length})</button><button type="button" aria-pressed={view==="history"} onClick={()=>setView("history")}>History ({history.length})</button></div><button type="button" onClick={load}>Refresh meetings</button></div>
  {error&&<p className="p-3 text-xs text-red-700" role="alert">{error}</p>}
  {showForm&&<div className="phase2-meeting-form">
   {error&&<p className="text-xs text-red-600">{error}</p>}
   <input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Meeting title" className="w-full"/>
   <input type="datetime-local" value={scheduledAt} onChange={e=>setScheduledAt(e.target.value)} className="w-full"/>
   <div className="flex gap-2"><button onClick={handleAdd} disabled={saving} className="tenant-button tenant-button-primary disabled:opacity-50">{saving?"Saving…":"Save"}</button><button onClick={()=>setShowForm(false)} className="tenant-button">Cancel</button></div>
  </div>}
  {loading?<p className="phase2-widget-empty">Loading meetings…</p>:visible.length===0?<div className="home-meeting-empty"><div><b>{view==="upcoming"?"No upcoming meetings":"No past meetings"}</b><p>{view==="upcoming"?"Create an interview or refresh your meetings.":"Saved past meetings appear here."}</p></div><div><b>Everything ready for your next interview</b><p>Choose a meeting to review its saved details. External calendar connections are not configured here.</p></div></div>:<ul className="phase2-meeting-list">{visible.map(m=><li key={m.id} className="phase2-meeting-row"><div><div className="phase2-meeting-title">{m.title}</div><div className="phase2-meeting-time">{new Date(m.scheduledAt).toLocaleString()}</div></div><button onClick={()=>handleDelete(m.id)} className="phase2-remove-action">Remove</button></li>)}</ul>}
  <div className="phase2-meeting-actions"><a href={contactEmail?"mailto:"+contactEmail:"mailto:"} className="tenant-button">Open email</a><a href="https://zoom.us/start" target="_blank" rel="noopener noreferrer" className="tenant-button">Start Zoom</a></div>
 </section>;
}
