"use client";
import {useRef,useState} from "react";
import Icon from "@/app/dashboard/components/Icon";
import {CONTACT_TOPICS} from "@/lib/contactInquiry";
const empty={name:"",business:"",email:"",topic:"sales",message:"",website:""};
export default function ContactForm({initialTopic}:{initialTopic:string}){
 const [form,setForm]=useState({...empty,topic:initialTopic}),[busy,setBusy]=useState(false),[received,setReceived]=useState(false),[error,setError]=useState("");
 const requestId=useRef<string|null>(null),lastPayload=useRef("");
 function field(key:keyof typeof empty,value:string){setForm(old=>({...old,[key]:value}));setError("")}
 async function submit(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy)return;
  setBusy(true);setError("");
  try{
   const payload=JSON.stringify(form);
   if(!requestId.current||lastPayload.current!==payload){requestId.current=crypto.randomUUID();lastPayload.current=payload}
   const response=await fetch("/api/contact",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...form,requestId:requestId.current})});
   const data=await response.json();
   if(!response.ok||data.received!==true)throw Error(data.error||"We could not confirm receipt.");
   setReceived(true);
  }catch(e){setError(e instanceof Error?e.message:"Unable to submit your inquiry. Please try again.")}finally{setBusy(false)}
 }
 if(received)return <div className="pp-contact-confirm" role="status"><span className="pp-contact-confirm-icon"><Icon name="check"/></span><h2>We've received your inquiry.</h2><p>Your message has been saved for review by the Party Rental CRM team. Keep an eye on the email address you provided for a reply.</p><button type="button" className="pp-btn pp-btn-outline" onClick={()=>{requestId.current=null;lastPayload.current="";setForm({...empty,topic:initialTopic});setReceived(false);setError("")}}>Send another inquiry</button></div>;
 return <form onSubmit={submit} className="pp-contact-form"><div><p className="pp-label">SEND AN INQUIRY</p><h2>Tell us how we can help.</h2><p className="pp-muted">A few details will help our team understand what you need.</p></div>
 {error&&<p className="pp-form-error" role="alert">{error}</p>}
 <div className="pp-form-grid"><label>Full name <span>*</span><input name="name" autoComplete="name" required minLength={2} maxLength={100} disabled={busy} value={form.name} onChange={e=>field("name",e.target.value)} placeholder="Your name"/></label><label>Business name<input name="business" autoComplete="organization" maxLength={150} disabled={busy} value={form.business} onChange={e=>field("business",e.target.value)} placeholder="Your rental company"/></label></div>
 <label>Email address <span>*</span><input name="email" autoComplete="email" type="email" required maxLength={254} disabled={busy} value={form.email} onChange={e=>field("email",e.target.value)} placeholder="you@yourcompany.com"/></label>
 <label>What can we help with? <span>*</span><select name="topic" value={form.topic} disabled={busy} onChange={e=>field("topic",e.target.value)}>{CONTACT_TOPICS.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
 <label>Your message <span>*</span><textarea name="message" required minLength={10} maxLength={4000} rows={6} disabled={busy} value={form.message} onChange={e=>field("message",e.target.value)} placeholder="Tell us about your rental business, software needs or question."/><small className="pp-form-count">{form.message.length}/4,000</small></label>
 <div aria-hidden="true" className="pp-honeypot"><label>Leave this field empty<input name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={e=>field("website",e.target.value)}/></label></div>
 <p className="pp-contact-privacy"><Icon name="shield"/>Your details will be stored for responding to this inquiry. Do not include passwords, payment card details or customer records. This form does not subscribe you to marketing.</p>
 <button type="submit" disabled={busy} className="pp-btn pp-btn-primary pp-contact-submit">{busy?"Submitting inquiry…":"Send inquiry"}<Icon name="arrow"/></button></form>;
}
