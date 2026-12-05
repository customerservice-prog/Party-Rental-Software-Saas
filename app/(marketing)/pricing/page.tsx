import Link from "next/link";
import Icon from "@/app/dashboard/components/Icon";
import {PublicHero,SectionHeading,FinalCall} from "../_components/PremiumPublic";
import type { Metadata } from "next";
import { pageMetadata, SITE_URL } from "@/lib/seo";
import { PLANS, getPlan, FOUNDING_OFFER, TRIAL_DAYS } from "@/lib/plans";
import PricingCards from "./PricingCards";
import BuyerPlanFinder from "../_components/BuyerPlanFinder";

export const metadata: Metadata = pageMetadata({
    title: "Pricing",
    description:
          "Compare Party Rental CRM plans for managing bookings, inventory, customers, deliveries, staff and rental operations.",
    path: "/pricing",
});

const enterprise = getPlan("enterprise");

const REASSURANCE_ITEMS = [
    TRIAL_DAYS + "-day free trial",
    "No credit card required",
    "No setup fee",
    "Unlimited inventory & orders",
    "Clear plan pricing",
    "Cancel anytime",
  ];

type Cell = boolean | string;
type FeatureRow = { label: string; starter: Cell; growth: Cell; pro: Cell; enterprise: Cell };
type FeatureSection = { category: string; rows: FeatureRow[] };

const FEATURE_SECTIONS: FeatureSection[] = [
  {
        category: "Team size",
        rows: [
          { label: "Full office users", starter: "1", growth: "3", pro: "10", enterprise: "Custom" },
          { label: "Crew / driver users", starter: "Up to 3", growth: "Up to 15", pro: "Unlimited", enterprise: "Custom" },
          { label: "Business locations", starter: "1", growth: "1", pro: "1", enterprise: "Custom" },
              ],
  },
  {
        category: "Core rental management",
        rows: [
          { label: "Unlimited inventory, orders & customers", starter: true, growth: true, pro: true, enterprise: true },
          { label: "Online booking storefront", starter: true, growth: true, pro: true, enterprise: true },
          { label: "Order & quote management", starter: true, growth: true, pro: true, enterprise: true },
          { label: "Inventory availability calendar", starter: true, growth: true, pro: true, enterprise: true },
          { label: "Scheduling calendar", starter: true, growth: true, pro: true, enterprise: true },
              ],
  },
  {
        category: "Financial",
        rows: [
          { label: "Contracts", starter: true, growth: true, pro: true, enterprise: true },
          { label: "Deposits", starter: true, growth: true, pro: true, enterprise: true },
          { label: "Coupons & discounts", starter: true, growth: true, pro: true, enterprise: true },
          { label: "Payment & balance tracking", starter: true, growth: true, pro: true, enterprise: true },
              ],
  },
  {
        category: "Operations",
        rows: [
          { label: "Delivery scheduling & driver dispatch", starter: false, growth: true, pro: true, enterprise: true },
          { label: "Driver runs & route management", starter: false, growth: true, pro: true, enterprise: true },
          { label: "Warehouse pull lists & packing workflow", starter: false, growth: true, pro: true, enterprise: true },
              ],
  },
  {
        category: "Team & security",
        rows: [
          { label: "Staff roles & granular permissions", starter: false, growth: true, pro: true, enterprise: true },
          { label: "Do Not Rent controls", starter: false, growth: true, pro: true, enterprise: true },
          { label: "Activity/audit history", starter: false, growth: true, pro: true, enterprise: true },
              ],
  },
  {
        category: "Reporting",
        rows: [
          { label: "Basic reporting", starter: true, growth: true, pro: true, enterprise: true },
          { label: "Advanced reporting & analytics", starter: false, growth: true, pro: true, enterprise: true },
              ],
  },
  {
        category: "Support",
        rows: [
          { label: "Support level", starter: "Email", growth: "Priority", pro: "Priority", enterprise: "Priority + dedicated" },
              ],
  },
  ];

const FAQ_ITEMS: { q: string; a: string }[] = [
  {
        q: "Do you charge per order or per inventory item?",
        a: "No. Inventory, orders and customers are unlimited on every paid plan. Plans are priced by team size, not by how much business you do.",
  },
  {
        q: "Are booking and payment fees separate?",
        a: "Subscription pricing is separate from payment processing and any applicable transaction fees. Ask us to confirm the fees for your payment setup before activating online card payments.",
  },
  {
        q: "Is a credit card required for the free trial?",
        a: "No. You can start your " + TRIAL_DAYS + "-day free trial without entering a credit card.",
  },
  {
        q: "Can I cancel anytime?",
        a: "Yes. There is no long-term contract requirement.",
  },
  {
        q: "Can I change plans later?",
        a: "Yes. You can move to a different plan as your team grows. Contact us and we can help you switch.",
  },
  {
        q: "What happens when my trial ends?",
        a: "If a paid plan is not activated when your trial ends, dashboard access may be paused. Contact us about restoring access or exporting your records."
  },
  {
        q: "Are payment processing fees included in the price?",
        a: "No. Your plan price does not include third-party payment processing fees. Those are set by the payment processor and apply separately if you accept online payments.",
  },
  {
        q: "What counts as a full office user?",
        a: "A full office user is a login for an owner or staff member who accesses the dashboard: orders, customers, reports, settings, and more.",
  },
  {
        q: "What counts as a crew or driver user?",
        a: "Crew and driver logins use a separate, simpler PIN-based login built for delivery and warehouse staff, and are counted separately from full office users.",
  },
  {
        q: "Do you help with data migration?",
        a: "For larger accounts we can discuss migration assistance as part of an Enterprise plan. Contact us to talk through what you need.",
  },
  {
        q: "Is annual billing charged monthly or all at once?",
        a: "The annual price is shown as an equivalent monthly rate with a single annual total. Paid plan activation is currently coordinated with our team."
  },
  {
        q: "What is the Founding Customer offer?",
        a:
                "It locks in everything currently released on Party Rental CRM for $" +
                FOUNDING_OFFER.monthlyPrice +
                "/month, held for " +
                FOUNDING_OFFER.priceLockMonths +
                " months, for a limited number of qualifying rental companies. It does not include features released after you join beyond what your plan normally covers.",
  },
  {
        q: "What happens after the Founding Customer price lock ends?",
        a: "We will communicate the applicable pricing to you before the locked period ends. We have not set that future price yet.",
  },
  ];


function CellValue({value}:{value:Cell}){return <td>{typeof value==="boolean"?value?<span className="pp-table-check" aria-label="Included">✓</span>:<span className="pp-table-no" aria-label="Not included">—</span>:value}</td>}
export default function PricingPage(){
 const structuredData={"@context":"https://schema.org","@type":"SoftwareApplication",name:"Party Rental CRM",applicationCategory:"BusinessApplication",operatingSystem:"Web",offers:PLANS.filter(p=>!p.isCustomPricing).map(p=>({"@type":"Offer",name:p.name,price:String(p.monthlyPrice),priceCurrency:"USD",url:SITE_URL+"/pricing"}))};
 return <div className="premium-public event-interior event-page-pricing pp-pricing" data-interior-design="event-v1"><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structuredData)}}/>
 <PublicHero eyebrow="PLANS FOR EVERY STAGE OF BUSINESS" title={<>Your business. Your plan.<br/><em>Room to grow.</em></>} description="Simple plans for rental companies. Compare the features, team sizes and tools that make sense for your operation." center><div className="pp-trust pp-trust-center">{REASSURANCE_ITEMS.map(item=><span key={item}><Icon name="check"/>{item}</span>)}</div></PublicHero>
 <section className="pp-pricing-content"><div className="pp-wrap"><PricingCards/><div className="pp-enterprise event-enterprise"><div><p className="pp-label">FOR LARGER OPERATIONS</p><h2>Enterprise, tailored to your team.</h2><p>{enterprise.tagline}</p></div><Link href="/contact?topic=enterprise" className="pp-btn pp-btn-primary">Contact sales<Icon name="arrow"/></Link></div><p className="pp-muted pp-centered pp-price-footnote">No card required for the trial. Paid plans are currently activated with our team; payment and transaction fees are separate.</p></div></section>
 <section className="pp-section pp-soft"><div className="pp-wrap"><SectionHeading eyebrow="NOT SURE WHICH PLAN?" title="Find the plan that fits your team."/><BuyerPlanFinder/></div></section>
 <section className="pp-section"><div className="pp-wrap"><SectionHeading eyebrow="THE DETAILS" title="Compare plans, feature by feature." body="Choose the workspace that fits your company today." center/><div className="pp-table-wrap event-plan-compare" tabIndex={0} aria-label="Scrollable plan comparison"><table className="pp-compare"><thead><tr><th scope="col">Feature</th>{PLANS.map(plan=><th scope="col" key={plan.code}>{plan.name}</th>)}</tr></thead><tbody>{FEATURE_SECTIONS.map(section=><PricingSection key={section.category} section={section}/>)}</tbody></table></div></div></section>
 <section className="pp-section pp-soft"><div className="pp-wrap"><div className="pp-founding"><div><p className="pp-kicker"><span/> FOUNDING CUSTOMER OFFER</p><h2>Start early. Lock in your rate.</h2><p>Ask about the existing founding offer: everything currently released for qualifying companies, with a {FOUNDING_OFFER.priceLockMonths}-month price lock. Limited to the first {FOUNDING_OFFER.maxFoundingCustomers} qualifying companies. Future features beyond your plan are not included automatically.</p><Link href="/contact?topic=founding" className="pp-btn pp-btn-primary">Ask about the founding offer<Icon name="arrow"/></Link></div><div className="pp-founding-price"><span>FOUNDING RATE</span><strong>${FOUNDING_OFFER.monthlyPrice}</strong><small>per month · subject to eligibility</small></div></div></div></section>
 <section className="pp-section"><div className="pp-wrap pp-faq-layout"><SectionHeading eyebrow="QUESTIONS ABOUT PRICING" title="Know exactly what you're choosing." body="Need help deciding? Contact our team to discuss your rental operation."/><div className="pp-faq-list">{FAQ_ITEMS.map(item=><details key={item.q}><summary>{item.q}<Icon name="plus"/></summary><p>{item.a}</p></details>)}</div></div></section><FinalCall title="Find the right plan for your next chapter."/></div>;
}
function PricingSection({section}:{section:FeatureSection}){return <>{<tr className="pp-compare-category"><th colSpan={5} scope="rowgroup">{section.category}</th></tr>}{section.rows.map(row=><tr key={row.label}><th scope="row">{row.label}</th><CellValue value={row.starter}/><CellValue value={row.growth}/><CellValue value={row.pro}/><CellValue value={row.enterprise}/></tr>)}</>}
