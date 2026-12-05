"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import Icon from "@/app/dashboard/components/Icon";
import ContactForm from "../contact/ContactForm";
import PublicContactLinks from "./PublicContactLinks";
import "./premium-public.css";
export default function ContactWidget(){
 const path=usePathname(),dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),[opened,setOpened]=useState(false);
 useEffect(()=>{dialog.current?.close();setOpened(false)},[path]);
 function show(){setOpened(true);dialog.current?.showModal()}
 return <><button ref={trigger} className="crm-contact-widget" data-contact-widget="sitewide-v2" type="button" aria-haspopup="dialog" aria-label="Contact Party Rental CRM" onClick={show}><Icon name="mail"/><span>Contact us</span></button>
 <dialog ref={dialog} className="crm-contact-dialog premium-public" aria-labelledby="crm-contact-widget-title" onClose={()=>trigger.current?.focus()}><div className="crm-contact-dialog-header"><div><p>PARTY RENTAL CRM</p><h2 id="crm-contact-widget-title">How can we help?</h2><small>Call, email or send a message to our team.</small></div><button type="button" aria-label="Close contact widget" onClick={()=>dialog.current?.close()}><Icon name="close"/></button></div><div className="crm-contact-dialog-body"><PublicContactLinks/>{opened&&<ContactForm initialTopic="sales"/>}<Link href={path==="/contact"?"#contact-form":"/contact#contact-form"} onClick={()=>dialog.current?.close()} className="pp-inline-link">{path==="/contact"?"Go to the page contact form":"Open full Contact page"} <Icon name="arrow"/></Link></div></dialog></>;
}
