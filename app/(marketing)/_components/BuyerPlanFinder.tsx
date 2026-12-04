"use client";
import {useState} from "react";
import Link from "next/link";
import Icon from "@/app/dashboard/components/Icon";
import {recommendPlan} from "@/lib/buyerGuide";
import {TRIAL_DAYS,type BillingInterval} from "@/lib/plans";
import {CheckList} from "./PremiumPublic";
const money=(amount:number|null)=>amount===null?"Custom":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(amount);
export default function BuyerPlanFinder(){
 const [office,setOffice]=useState("1"),[crew,setCrew]=useState("0"),[locations,setLocations]=useState("1"),[advanced,setAdvanced]=useState(false),[interval,setInterval]=useState<BillingInterval>("monthly");
 const plan=recommendPlan({officeUsers:Number(office),crewUsers:crew.trim()===""?NaN:Number(crew),locations:Number(locations),advancedOperations:advanced}),price=plan?(interval==="annual"?plan.annualMonthlyPrice:plan.monthlyPrice):null;
 return <section id="find-my-plan" className="buyer-tool buyer-plan-finder"><div className="buyer-tool-form"><p className="pp-label">PLAN FINDER</p><h3>What does your team need?</h3><p className="pp-muted">Choose your team sizes to find the lowest published plan that fits. No account required.</p><div className="buyer-field-grid">
 <label>Office logins, including owner<input type="number" min={1} step={1} value={office} onChange={e=>setOffice(e.target.value)} aria-label="Office logins"/></label>
 <label>Crew or driver logins<input type="number" min={0} step={1} value={crew} onChange={e=>setCrew(e.target.value)} aria-label="Crew or driver logins"/></label>
 <label>Business locations<input type="number" min={1} step={1} value={locations} onChange={e=>setLocations(e.target.value)} aria-label="Business locations"/></label>
 <label>Billing preference<select value={interval} onChange={e=>setInterval(e.target.value as BillingInterval)}><option value="monthly">Monthly</option><option value="annual">Annual</option></select></label></div>
 <label className="buyer-check-option"><input type="checkbox" checked={advanced} onChange={e=>setAdvanced(e.target.checked)}/><span><b>I need dispatch, warehouse workflows, staff permissions or advanced reports.</b><small>These are listed in Growth and higher plans.</small></span></label>
 <p className="buyer-fine-print">Recommendations use standard plan limits. Confirm custom terms and multi-location needs with our team.</p></div>
 <div className="buyer-plan-result" aria-live="polite" data-testid="buyer-plan-result">{!plan?<><p className="pp-label">PLAN MATCH</p><h3>Check your team sizes.</h3><p>Enter whole numbers, with at least one office login and one location.</p></>:<><p className="buyer-result-label"><Icon name="check"/> YOUR PLAN MATCH</p><h3>{plan.name}</h3><div className="buyer-plan-price"><strong>{money(price)}</strong>{price!==null&&<span>/ month</span>}</div><p>{plan.isCustomPricing?"Discuss your operation with our team.":interval==="annual"?money(plan.annualBilledTotal)+" total per year at the published annual rate.":"Published monthly subscription rate."}</p><CheckList items={plan.includedSummary}/><p className="buyer-fine-print">{plan.isCustomPricing?"Multi-location functionality and custom limits must be confirmed with our team.":"New accounts start on a Starter trial. Contact us to arrange a different plan; this recommendation does not change account access."}</p><Link className="pp-btn pp-btn-primary" href={plan.isCustomPricing?"/contact?topic=enterprise":"/signup"}>{plan.isCustomPricing?"Discuss enterprise":"Start free trial"}<Icon name="arrow"/></Link><p className="buyer-fine-print">{TRIAL_DAYS} days free · No card required. Paid plans are activated manually. Payment-related fees are separate.</p></>}</div></section>;
}
