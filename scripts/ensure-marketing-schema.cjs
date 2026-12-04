// Additive only: never opt customers in, send messages or rewrite existing records.
const {PrismaClient}=require('@prisma/client');
async function ensure(db){
 const statements=[
  `CREATE TABLE IF NOT EXISTS "TenantTrainingProgress" ("id" TEXT PRIMARY KEY,"organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,"topicId" TEXT NOT NULL,"completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "TenantTrainingProgress_organizationId_userId_topicId_key" ON "TenantTrainingProgress"("organizationId","userId","topicId")`,
  `CREATE INDEX IF NOT EXISTS "TenantTrainingProgress_organizationId_userId_idx" ON "TenantTrainingProgress"("organizationId","userId")`,
  `CREATE TABLE IF NOT EXISTS "MarketingCampaign" ("id" TEXT PRIMARY KEY,"organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"name" TEXT NOT NULL,"subject" TEXT NOT NULL,"body" TEXT NOT NULL,"leadSource" TEXT,"excludeUpcoming" BOOLEAN NOT NULL DEFAULT true,"excludedEmails" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],"createdBy" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS "MarketingCampaign_organizationId_updatedAt_idx" ON "MarketingCampaign"("organizationId","updatedAt")`,
  `CREATE TABLE IF NOT EXISTS "MarketingConsent" ("id" TEXT PRIMARY KEY,"organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"email" TEXT NOT NULL,"status" TEXT NOT NULL,"evidence" TEXT NOT NULL,"recordedBy" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "MarketingConsent_organizationId_email_key" ON "MarketingConsent"("organizationId","email")`,
  `CREATE INDEX IF NOT EXISTS "MarketingConsent_organizationId_status_idx" ON "MarketingConsent"("organizationId","status")`
 ];
 for(const statement of statements)await db.$executeRawUnsafe(statement);
}
module.exports={ensure};
if(require.main===module){const db=new PrismaClient();ensure(db).catch(error=>{console.error("Marketing schema preparation failed:",error.message);process.exitCode=1}).finally(()=>db.$disconnect())}
