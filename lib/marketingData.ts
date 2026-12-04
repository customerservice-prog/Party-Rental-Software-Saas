import {prisma} from "@/lib/prisma";
import {evaluateMarketingAudience,type MarketingRule} from "@/lib/marketingAudience";

// A bounded preview, never a send. Large tenants receive a clear limit warning.
export async function marketingAudiencePreview(organizationId:string,rule:MarketingRule){
 const [customers,consents,restrictions,total]=await Promise.all([
  prisma.customer.findMany({where:{organizationId},orderBy:{id:"asc"},take:5000,select:{id:true,email:true,phone:true,firstName:true,lastName:true,leadSource:true,orders:{where:{status:{in:["active","confirmed","pending"]}},select:{eventDate:true}}}}),
  prisma.marketingConsent.findMany({where:{organizationId},select:{email:true,status:true}}),
  prisma.doNotRentRestriction.findMany({where:{organizationId,isActive:true},select:{email:true,phone:true}}),
  prisma.customer.count({where:{organizationId}}),
 ]);
 const evaluated=evaluateMarketingAudience(customers,consents,restrictions,rule);
 return {eligibleCount:evaluated.eligible.length,counts:evaluated.counts,customerCount:total,reviewed:customers.length,truncated:total>customers.length,preview:evaluated.eligible.slice(0,30),sources:Array.from(new Set(customers.map(c=>c.leadSource))).sort()};
}
