// Additive Party Rental CRM Payments storage. Creates tables only when missing.
// No tenant records, credentials or provider settings are modified.
const {PrismaClient}=require('@prisma/client');const db=new PrismaClient();
const TABLES=[
 `CREATE TABLE IF NOT EXISTS "MerchantAccount" ("id" TEXT PRIMARY KEY,"organizationId" TEXT NOT NULL,"stripeAccountId" TEXT,"status" TEXT NOT NULL DEFAULT 'not_started',"legalName" TEXT,"businessType" TEXT,"website" TEXT,"monthlyVolumeCents" INTEGER,"averageTicketCents" INTEGER,"maxTicketCents" INTEGER,"onlinePercent" INTEGER,"seasonal" BOOLEAN NOT NULL DEFAULT false,"feeBasisPoints" INTEGER,"feeFixedCents" INTEGER,"termsVersion" TEXT,"termsAcceptedAt" TIMESTAMP(3),"termsAcceptedBy" TEXT,"termsAcceptedNetwork" TEXT,"chargesEnabled" BOOLEAN NOT NULL DEFAULT false,"payoutsEnabled" BOOLEAN NOT NULL DEFAULT false,"detailsSubmitted" BOOLEAN NOT NULL DEFAULT false,"requirementsDue" INTEGER NOT NULL DEFAULT 0,"requirementsPastDue" INTEGER NOT NULL DEFAULT 0,"disabledReason" TEXT,"pausedAt" TIMESTAMP(3),"pausedReason" TEXT,"pausedBy" TEXT,"lastSyncedAt" TIMESTAMP(3),"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
 `CREATE UNIQUE INDEX IF NOT EXISTS "MerchantAccount_organizationId_key" ON "MerchantAccount"("organizationId")`,
 `CREATE UNIQUE INDEX IF NOT EXISTS "MerchantAccount_stripeAccountId_key" ON "MerchantAccount"("stripeAccountId")`,
 `CREATE INDEX IF NOT EXISTS "MerchantAccount_status_idx" ON "MerchantAccount"("status")`,
 `CREATE TABLE IF NOT EXISTS "MerchantCharge" ("id" TEXT PRIMARY KEY,"organizationId" TEXT NOT NULL,"stripeAccountId" TEXT NOT NULL,"orderId" TEXT,"paymentIntentId" TEXT,"amountCents" INTEGER NOT NULL,"applicationFeeCents" INTEGER NOT NULL DEFAULT 0,"refundedCents" INTEGER NOT NULL DEFAULT 0,"currency" TEXT NOT NULL DEFAULT 'usd',"kind" TEXT NOT NULL,"status" TEXT NOT NULL DEFAULT 'succeeded',"liveMode" BOOLEAN NOT NULL DEFAULT false,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
 `CREATE INDEX IF NOT EXISTS "MerchantCharge_organizationId_createdAt_idx" ON "MerchantCharge"("organizationId","createdAt")`,
 `CREATE INDEX IF NOT EXISTS "MerchantCharge_paymentIntentId_idx" ON "MerchantCharge"("paymentIntentId")`,
 `CREATE TABLE IF NOT EXISTS "MerchantCustomer" ("id" TEXT PRIMARY KEY,"organizationId" TEXT NOT NULL,"customerId" TEXT NOT NULL,"stripeAccountId" TEXT NOT NULL,"stripeCustomerId" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
 `CREATE UNIQUE INDEX IF NOT EXISTS "MerchantCustomer_organizationId_customerId_stripeAccountId_key" ON "MerchantCustomer"("organizationId","customerId","stripeAccountId")`,
 `CREATE INDEX IF NOT EXISTS "MerchantCustomer_stripeCustomerId_idx" ON "MerchantCustomer"("stripeCustomerId")`,
 `CREATE TABLE IF NOT EXISTS "MerchantDispute" ("id" TEXT PRIMARY KEY,"organizationId" TEXT NOT NULL,"stripeAccountId" TEXT NOT NULL,"chargeId" TEXT,"paymentIntentId" TEXT,"orderId" TEXT,"amountCents" INTEGER NOT NULL,"currency" TEXT NOT NULL DEFAULT 'usd',"reason" TEXT,"status" TEXT NOT NULL,"evidenceDueBy" TIMESTAMP(3),"liveMode" BOOLEAN NOT NULL DEFAULT false,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
 `CREATE INDEX IF NOT EXISTS "MerchantDispute_organizationId_createdAt_idx" ON "MerchantDispute"("organizationId","createdAt")`,
 `CREATE INDEX IF NOT EXISTS "MerchantDispute_status_idx" ON "MerchantDispute"("status")`,
 `CREATE TABLE IF NOT EXISTS "PaymentsWebhookReceipt" ("eventId" TEXT PRIMARY KEY,"eventType" TEXT NOT NULL,"accountId" TEXT,"organizationId" TEXT,"liveMode" BOOLEAN NOT NULL DEFAULT false,"state" TEXT NOT NULL DEFAULT 'received',"errorCode" TEXT,"attempts" INTEGER NOT NULL DEFAULT 0,"receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"processedAt" TIMESTAMP(3))`,
 `CREATE INDEX IF NOT EXISTS "PaymentsWebhookReceipt_state_receivedAt_idx" ON "PaymentsWebhookReceipt"("state","receivedAt")`,
 `CREATE INDEX IF NOT EXISTS "PaymentsWebhookReceipt_organizationId_receivedAt_idx" ON "PaymentsWebhookReceipt"("organizationId","receivedAt")`,
];
async function main(){for(const sql of TABLES)await db.$executeRawUnsafe(sql);console.log('Payments schema ready.');}
main().catch(e=>{console.error('Payments schema setup failed:',e instanceof Error?e.message:'unknown');process.exitCode=1}).finally(()=>db.$disconnect());
