"use client";
import {useState} from "react";
import Link from "next/link";
import Icon from "@/app/dashboard/components/Icon";
import {PLANS,TRIAL_DAYS,type BillingInterval} from "@/lib/plans";
import {FeatureIcon,CheckList} from "../_components/PremiumPublic";
export default function PricingCards(){
 const [interval,setInterval]=useState<BillingInterval>("monthly");
 return <div><div className="pp-billing-switch" role="group" aria-label="Billing interval"><button type="button" aria-pressed={interval==="monthly"} onClick={()=>setInterval("monthly")}>Monthly</button><button type="button" aria-pressed={interval==="annual"} onClick={()=>setInterval("annual")}>Yearly <span>Save ~20%</span></button></div><div className="pp-pricing-cards">{PLANS.filter(p=>!p.isCustomPricing).map(plan=><article key={plan.code} className={"pp-plan-card "+(plan.highlighted?"pp-plan-featured":"")}><div className="pp-card-top"><FeatureIcon name={plan.code==="starter"?"box":plan.code==="growth"?"chart":"sparkle"}/>{plan.highlighted&&<span className="pp-recommended">RECOMMENDED</span>}</div><h2>{plan.name}</h2><p className="pp-plan-tagline">{plan.tagline}</p><div className="pp-price"><strong>${interval==="annual"?plan.annualMonthlyPrice:plan.monthlyPrice}</strong><span>/ month</span></div><p className="pp-billed">{interval==="annual"?"$"+plan.annualBilledTotal+" billed annually":"Billed monthly"}</p><Link href="/signup" className="pp-btn pp-btn-primary">{plan.ctaLabel}<Icon name="arrow"/></Link><p className="pp-plan-note">{TRIAL_DAYS}-day trial · No card required</p><div className="pp-plan-rule"/><h3>What's included</h3><CheckList items={plan.includedSummary}/></article>)}</div></div>;
}
