import Link from "next/link";
import {PublicHero,PublicActions,IndustryCards,SectionHeading,CheckList,FinalCall} from "../_components/PremiumPublic";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Solutions by Rental Type",
  description:
    "How Party Rental CRM fits bounce house and inflatable rentals, tent and event rentals, and table, chair, and linen rental businesses.",
  path: "/solutions",
});


export default function SolutionsPage(){return <div className="premium-public event-interior event-page-solutions" data-interior-design="event-v1"><PublicHero eyebrow="BUILT AROUND YOUR BUSINESS" title={<>Whatever you rent.<br/><em>Make it work together.</em></>} description="Party Rental CRM brings the shared rental workflow into one place, from inflatables and tents to furniture, linens and mixed event inventories." center><PublicActions secondary="/contact" secondaryLabel="Discuss your business"/><div className="event-hero-smallprint">From one inflatable to a warehouse full of equipment. Choose the business type below.</div></PublicHero><section className="pp-section"><div className="pp-wrap"><SectionHeading eyebrow="FIND YOUR FIT" title="Choose the workflow that looks like your business." body="Every account can manage more than one equipment category. Start with the tools you need, then build at your own pace."/><IndustryCards showcase/></div></section><section className="pp-section pp-soft"><div className="pp-wrap pp-coach-layout"><div><SectionHeading eyebrow="MIXED RENTAL CATALOG?" title="You don't have to pick just one." body="Manage tents, inflatables, tables, chairs, linens and additional rental categories in the same company workspace."/><CheckList items={["One customer directory and event calendar","Your own prices, rental quantities and business policies","Your own website, staff accounts and training"]}/><Link className="pp-inline-link" href="/features">Explore the complete feature list →</Link></div><div className="pp-coach-card"><h3>Your business. Your workflow.</h3><p>Starting a rental company or moving from another system? Tell us what you rent and how your team works.</p><PublicActions primary="/contact" primaryLabel="Talk to us" secondary="/pricing" secondaryLabel="View plans"/></div></div></section><FinalCall/></div>}
