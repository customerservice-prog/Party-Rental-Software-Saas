import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { domainRequestBody, domainRequestSubject } from "./tenantDomainRequest";

// Reuse the existing per-company publication gate. Preserve global and plan
// settings and the membership of every other tenant. The assignment belongs
// in the same transaction as the new tenant and website draft.
export async function requireFirstWebsitePublication(tx:Prisma.TransactionClient,organizationId:string,actor:string) {
  await tx.$executeRawUnsafe(
    `INSERT INTO "PlatformFeatureFlag" ("id","key","label","description","enabledGlobally","planTiers","organizationIds","createdBy","createdAt","updatedAt")
    VALUES ($1,'storefront_require_publish','Publish before opening storefront','New websites stay private to setup until explicitly published.',FALSE,'[]'::jsonb,jsonb_build_array($2::text),$3,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
    ON CONFLICT ("key") DO UPDATE SET "organizationIds"=CASE WHEN "PlatformFeatureFlag"."organizationIds" ? $2::text THEN "PlatformFeatureFlag"."organizationIds" ELSE "PlatformFeatureFlag"."organizationIds" || jsonb_build_array($2::text) END,"updatedAt"=CURRENT_TIMESTAMP`,
    randomUUID(),organizationId,actor
  );
}
export async function createSignupDomainRequest(tx:Prisma.TransactionClient,input:{organizationId:string;ownerId:string;ownerName:string;hostname:string}) {
  const id=randomUUID(),now=new Date();
  const ticket=await tx.supportTicket.create({data:{
    id,organizationId:input.organizationId,createdByUserId:input.ownerId,createdByName:input.ownerName,openedByStaff:false,
    subject:domainRequestSubject(input.hostname),category:"website",area:"Edit Website",priority:"normal",status:"open",
    staffUnread:true,tenantUnread:false,lastTenantMessageAt:now,
  }});
  await tx.supportMessage.create({data:{id:randomUUID(),ticketId:id,authorType:"tenant",authorUserId:input.ownerId,authorName:input.ownerName,body:domainRequestBody(input.hostname),internal:false,createdAt:now}});
  await tx.auditLog.create({data:{organizationId:input.organizationId,performedBy:input.ownerId,action:"tenant.support.ticket_created",details:JSON.stringify({ticketId:id,number:ticket.number,category:"website",priority:"normal",source:"signup_domain_request"})}});
}
