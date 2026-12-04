import {PLANS,type PlanDefinition} from "./plans";
export type BuyerNeeds={officeUsers:number;crewUsers:number;locations:number;advancedOperations:boolean};
export function recommendPlan(needs:BuyerNeeds):PlanDefinition|null{
 if(!Number.isInteger(needs.officeUsers)||needs.officeUsers<1||!Number.isInteger(needs.crewUsers)||needs.crewUsers<0||!Number.isInteger(needs.locations)||needs.locations<1)return null;
 return PLANS.find(p=>(!needs.advancedOperations||p.code!=="starter")&&(p.limits.officeUsers===null||p.limits.officeUsers>=needs.officeUsers)&&(p.limits.crewUsers===null||p.limits.crewUsers>=needs.crewUsers)&&(p.limits.locations===null||p.limits.locations>=needs.locations))||null;
}
// All example data is fictional and local to the buyer's browser. Never
// submit these example stock quantities or prices to actual tenant APIs.
export type SampleDate="saturday"|"sunday";
export const SAMPLE_RENTALS=[
 {id:"tent",name:"20 × 40 event tent",kind:"tent" as const,unitCents:40000,available:{saturday:1,sunday:2}},
 {id:"tables",name:"Round banquet tables",kind:"table" as const,unitCents:1500,available:{saturday:12,sunday:20}},
 {id:"chairs",name:"Folding chairs",kind:"table" as const,unitCents:250,available:{saturday:80,sunday:120}},
 {id:"bounce",name:"Castle bounce house",kind:"inflatable" as const,unitCents:22500,available:{saturday:0,sunday:1}},
] as const;
export type SampleId=typeof SAMPLE_RENTALS[number]["id"];
export type SampleCart=Record<SampleId,number>;
export const EMPTY_SAMPLE_CART:SampleCart={tent:0,tables:0,chairs:0,bounce:0};
export function normalizeSampleCart(cart:SampleCart,date:SampleDate):SampleCart{
 const next={...EMPTY_SAMPLE_CART};for(const item of SAMPLE_RENTALS){const q=cart[item.id];next[item.id]=Number.isFinite(q)?Math.max(0,Math.min(Math.floor(q),item.available[date])):0}return next;
}
export function sampleQuote(cart:SampleCart,date:SampleDate,delivery:boolean){
 const normalized=normalizeSampleCart(cart,date),lines=SAMPLE_RENTALS.filter(item=>normalized[item.id]>0).map(item=>({id:item.id,name:item.name,quantity:normalized[item.id],lineCents:item.unitCents*normalized[item.id]}));
 const subtotalCents=lines.reduce((s,line)=>s+line.lineCents,0),deliveryCents=lines.length&&delivery?7500:0,totalCents=subtotalCents+deliveryCents,depositCents=Math.round(totalCents*.25);
 return {lines,subtotalCents,deliveryCents,totalCents,depositCents,balanceCents:totalCents-depositCents};
}
