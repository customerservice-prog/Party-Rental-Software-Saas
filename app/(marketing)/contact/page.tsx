import type {Metadata} from "next";
import Link from "next/link";
import {pageMetadata} from "@/lib/seo";
import {CONTACT_TOPICS} from "@/lib/contactInquiry";
import Icon,{type IconName} from "@/app/dashboard/components/Icon";
import {PublicHero,FeatureIcon,SectionHeading} from "../_components/PremiumPublic";
import ContactForm from "./ContactForm";
import PublicContactLinks from "../_components/PublicContactLinks";
import {PUBLIC_CONTACT as contact} from "@/lib/publicContact";
export const metadata:Metadata=pageMetadata({title:"Contact Party Rental CRM",description:"Talk to us about rental software, migration, pricing, enterprise plans or support for your existing business account.",path:"/contact"});
const topics:{icon:IconName;label:string;description:string;id:string}[]=[
 {icon:"sparkle",label:"Find the right software",description:"Discuss your business, the available tools and which plan fits.",id:"sales"},
 {icon:"box",label:"Moving from another system?",description:"Ask about inventory CSV migration and the information you need to bring over.",id:"migration"},
 {icon:"users",label:"Larger teams & enterprise",description:"Tell us about your crew, locations and operational needs.",id:"enterprise"},
 {icon:"shield",label:"Already using Party Rental CRM?",description:"Share a technical or account question. Never include login secrets.",id:"support"},
];
export default async function ContactPage({searchParams}:{searchParams:Promise<{topic?:string}>}){
 const query=await searchParams;
 const initialTopic=CONTACT_TOPICS.some(t=>t.id===query.topic)?query.topic!:"sales";
 return <div className="premium-public event-interior event-page-contact pp-contact" data-interior-design="event-v1"><PublicHero eyebrow="LET'S TALK RENTAL BUSINESS" title={<>Have a question?<br/><em>Let's get it answered.</em></>} description="Whether you're starting your first rental business, growing an established team or exploring a switch from your current software, tell us what you need."><div className="pp-actions"><a href="#contact-form" className="pp-btn pp-btn-primary">Send an inquiry <Icon name="arrow"/></a><a href={contact.tel} className="pp-btn pp-btn-outline event-contact-call" data-direct-phone="true"><span><small>CALL PARTY RENTAL CRM</small><strong>{contact.phone}</strong></span></a></div></PublicHero>
 <section className="pp-section event-contact-section"><div className="pp-wrap pp-contact-layout"><div><SectionHeading eyebrow="HERE TO HELP" title="A real conversation about your business." body="Choose the topic that fits your question. We review inquiries in our private platform inbox."/><PublicContactLinks className="event-contact-direct"/><div className="pp-contact-topics">{topics.map(t=><Link href={"/contact?topic="+t.id+"#contact-form"} key={t.id}><FeatureIcon name={t.icon}/><div><h3>{t.label}</h3><p>{t.description}</p></div><Icon name="arrow"/></Link>)}</div><div className="pp-contact-links"><p>Want to explore the software first?</p><Link className="pp-inline-link" href="/demo">Watch the product tour <Icon name="arrow"/></Link><Link className="pp-inline-link" href="/pricing">Compare plans <Icon name="arrow"/></Link></div></div><div id="contact-form" className="pp-contact-panel"><div className="event-contact-note"><Icon name="shield"/><span>Private inquiry · No account required</span></div><ContactForm key={initialTopic} initialTopic={initialTopic}/></div></div></section><section className="pp-section pp-soft"><div className="pp-wrap pp-contact-bottom"><div><p className="pp-label">EXISTING BUSINESS ACCOUNT?</p><h2>Find your workspace.</h2><p className="pp-muted">Sign in to access your orders, inventory, website and training tools.</p></div><Link href="/login" className="pp-btn pp-btn-primary">Sign in <Icon name="arrow"/></Link></div></section></div>;
}
