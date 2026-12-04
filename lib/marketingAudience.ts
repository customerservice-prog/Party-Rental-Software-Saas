export function normalizeMarketingEmail(value:unknown):string{
 const email=typeof value==="string"?value.trim().toLowerCase():"";
 return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&email.length<=254?email:"";
}
const phone=(value:string|null|undefined)=>(value||"").replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");
export type AudienceCustomer={id:string;email:string;phone:string|null;firstName:string;lastName:string;leadSource:string;orders:{eventDate:Date|string}[]};
export type MarketingRule={leadSource?:string|null;excludeUpcoming:boolean;excludedEmails:string[]};
export type Consent={email:string;status:string};
export type Restriction={email:string|null;phone:string|null};
export function evaluateMarketingAudience(customers:AudienceCustomer[],consents:Consent[],restrictions:Restriction[],rule:MarketingRule,now:Date=new Date()){
 const consentMap=new Map(consents.map(c=>[normalizeMarketingEmail(c.email),c.status]));
 const blockedEmails=new Set(restrictions.map(r=>normalizeMarketingEmail(r.email)).filter(Boolean));
 const blockedPhones=new Set(restrictions.map(r=>phone(r.phone)).filter(Boolean));
 const campaignExcluded=new Set(rule.excludedEmails.map(normalizeMarketingEmail).filter(Boolean));
 const groups=new Map<string,AudienceCustomer[]>();
 let invalid=0;
 for(const c of customers){const email=normalizeMarketingEmail(c.email);if(!email){invalid++;continue;}const group=groups.get(email)||[];group.push(c);groups.set(email,group);}
 const counts={invalid,duplicate:0,restricted:0,noConsent:0,suppressed:0,campaignExcluded:0,upcoming:0,notInSegment:0};
 const eligible:{email:string;name:string}[]=[];
 for(const [email,group] of groups){
  counts.duplicate+=group.length-1;
  if(blockedEmails.has(email)||group.some(c=>blockedPhones.has(phone(c.phone)))){counts.restricted++;continue;}
  const status=consentMap.get(email);
  if(status==="opted_out"||status==="excluded"){counts.suppressed++;continue;}
  if(status!=="opted_in"){counts.noConsent++;continue;}
  if(campaignExcluded.has(email)){counts.campaignExcluded++;continue;}
  if(rule.excludeUpcoming&&group.some(c=>c.orders.some(o=>+new Date(o.eventDate)>+now))){counts.upcoming++;continue;}
  const selected=group.find(c=>!rule.leadSource||c.leadSource===rule.leadSource);
  if(!selected){counts.notInSegment++;continue;}
  eligible.push({email,name:(selected.firstName+" "+selected.lastName).trim()});
 }
 return {eligible,counts,customerCount:customers.length,uniqueValid:groups.size};
}
