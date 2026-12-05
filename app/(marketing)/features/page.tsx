import Link from "next/link";
import ProductTour from "../_components/ProductTour";
import type {IconName} from "@/app/dashboard/components/Icon";
import Icon from "@/app/dashboard/components/Icon";
import {PublicHero,PublicActions,SectionHeading,FeatureIcon,CheckList,FinalCall,ShowcaseSignals} from "../_components/PremiumPublic";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Features",
  description:
    "Everything included for running a party and event rental business: online booking, inventory, scheduling, delivery and dispatch, payments, staff roles, and reporting.",
  path: "/features",
});

const SECTIONS: {
  title: string;
  summary: string;
  points: string[];
}[] = [
  {
    title: "Online booking & storefront",
    summary:
      "Every account gets its own branded storefront so customers can browse categories, check availability, and submit a booking without calling your office.",
    points: [
      "Category and item browsing with photos and descriptions",
      "Availability reflects real inventory, not a static form",
      "Bookings create real orders — no separate inbox to check",
    ],
  },
  {
    title: "Inventory & categories",
    summary:
      "Every rental item lives in one system, organized into categories, so you always know what you actually have.",
    points: [
      "Track item counts and condition/status",
      "Organize items into customer-facing categories",
      "Mark items as do-not-rent when damaged or out of service",
    ],
  },
  {
    title: "Order & quote management",
    summary:
      "See every order’s items, delivery details, balance, and status from one screen.",
    points: [
      "Order status tracking from booking through return",
      "Coupons and deposit rules applied automatically",
      "Contracts attached to the order itself",
    ],
  },
  {
    title: "Scheduling & calendar",
    summary:
      "A shared calendar of every event date keeps your team looking at the same schedule.",
    points: [
      "Calendar view of upcoming events and deliveries",
      "Business hours and closed-date configuration",
      "Meetings and internal scheduling alongside customer orders",
    ],
  },
  {
    title: "Delivery & driver dispatch",
    summary:
      "Turn a day’s orders into an organized driver plan instead of a group text.",
    points: [
      "Assign delivery and pickup drivers per order",
      "Driver run stops organized by route",
      "Printable packing lists for the warehouse",
    ],
  },
  {
    title: "Payments & balances",
    summary:
      "Know what’s been collected and what’s still outstanding, order by order and month by month.",
    points: [
      "Amount paid tracked against every order",
      "Monthly payments received, visualized over time",
      "Collected-today totals on the dashboard",
    ],
  },
  {
    title: "Staff roles & permissions",
    summary:
      "Give staff and drivers their own logins instead of sharing one account.",
    points: [
      "Owner, staff, and driver roles",
      "Role-based access to sensitive areas like reports and settings",
      "Login security with lockout protection",
    ],
  },
  {
    title: "Reports & analytics",
    summary:
      "See how the business is actually doing without reconstructing it by hand.",
    points: [
      "Recent orders and upcoming events at a glance",
      "Best-selling items over the last 60 days",
      "Activity log for accountability",
    ],
  },
  {
    title: "Tasks & team coordination",
    summary:
      "A running list of what still needs to happen, visible to the whole team.",
    points: [
      "Add and complete tasks from the dashboard",
      "Message templates and sent-message history",
      "Custom pages for your own storefront content",
    ],
  },
];


const icons:IconName[]=["globe","box","orders","calendar","truck","wallet","shield","chart","users"];
export default function FeaturesPage(){
 const all=[...SECTIONS,{title:"Website design & business setup",summary:"Start with a branded draft, select a website style and review your saved business setup checks.",points:["Four storefront design styles","Business Setup Center","Desktop and mobile preview"]},{title:"Employee learning & guided help",summary:"New owners and staff can learn their work at their own pace.",points:["Searchable Coach lessons","On-screen highlights for supported controls","Individual Training Academy progress"]},{title:"Marketing campaign preparation",summary:"Create, save and review campaigns before sending is enabled.",points:["Campaign drafts and starter ideas","Consent and don't-send lists","Eligible audience previews; bulk sending is not enabled"]}];
 return <div className="premium-public event-interior event-page-features" data-interior-design="event-v1"><PublicHero eyebrow="EXPLORE THE PLATFORM" title={<>Everything for your rental business.<br/><em>In one workspace.</em></>} description="From the first online booking to the final equipment return, explore the tools that connect your office, warehouse, website and crew. Features and access vary by plan." center><PublicActions/><ShowcaseSignals items={[{icon:"globe",title:"Your online storefront",detail:"Browse, check availability and book",href:"/buyer-guide#customer-demo"},{icon:"orders",title:"Your office workspace",detail:"Orders, inventory and balances",href:"/demo"},{icon:"truck",title:"Your crew",detail:"Delivery and warehouse workflows",href:"/pricing"}]}/></PublicHero><section className="pp-section event-product-proof"><div className="pp-wrap pp-coach-layout"><div><SectionHeading eyebrow="EXPLORE BEFORE SIGNUP" title="See the tools working together." body="Select a chapter in the product walkthrough. Explore sample orders, inventory, deliveries and the rental website without creating an account."/><PublicActions primary="/buyer-guide#customer-demo" primaryLabel="Try a sample booking" secondary="/demo" secondaryLabel="Full product tour"/></div><div className="event-demo-frame"><div className="event-frame-label"><span>WORKSPACE PREVIEW</span><small>Interactive · Sample data</small></div><ProductTour compact/></div></div></section><section className="pp-section pp-soft"><div className="pp-wrap"><SectionHeading eyebrow="YOUR RENTAL WORKFLOW" title="A powerful toolkit for the work that matters." body="Explore real capabilities. Features that still require provider activation are identified separately."/><div className="pp-feature-grid event-feature-library">{all.map((section,i)=><article className="pp-feature-card" key={section.title}><div className="pp-card-top"><FeatureIcon name={icons[i]||"sparkle"}/><span>{String(i+1).padStart(2,"0")}</span></div><h3>{section.title}</h3><p>{section.summary}</p><CheckList items={section.points}/></article>)}</div></div></section><section className="pp-section pp-soft"><div className="pp-wrap pp-coach-layout"><div><SectionHeading eyebrow="TAKE A CLOSER LOOK" title="See how a booking moves through your workspace." body="Explore the interactive, illustrated walkthrough without creating an account or entering payment details."/><PublicActions secondary="/pricing" secondaryLabel="Compare plans" primary="/demo" primaryLabel="Watch product tour"/></div><div className="pp-coach-card"><FeatureIcon name="orders"/><h3>From inquiry to pickup</h3><div className="pp-setup-preview">{["Create a quote","Check inventory","Prepare the order","Assign the delivery","Reconcile returns"].map((s,i)=><div key={s}><span><Icon name={i===3?"truck":"check"}/></span><b>{s}</b><span className="pp-step-number">0{i+1}</span></div>)}</div><p>Illustrative workflow · No real bookings</p></div></div></section><FinalCall/></div>;
}
