// Additive platform inquiry storage; no tenant records or credentials are changed.
const {PrismaClient}=require('@prisma/client');const db=new PrismaClient();
async function main(){for(const sql of [
 'CREATE TABLE IF NOT EXISTS "PlatformContactInquiry" ("id" TEXT PRIMARY KEY,"name" TEXT NOT NULL,"business" TEXT,"email" TEXT NOT NULL,"topic" TEXT NOT NULL,"message" TEXT NOT NULL,"status" TEXT NOT NULL DEFAULT \'new\',"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL)',
 'CREATE INDEX IF NOT EXISTS "PlatformContactInquiry_createdAt_idx" ON "PlatformContactInquiry"("createdAt")',
 'CREATE INDEX IF NOT EXISTS "PlatformContactInquiry_email_createdAt_idx" ON "PlatformContactInquiry"("email","createdAt")',
 'CREATE INDEX IF NOT EXISTS "PlatformContactInquiry_status_createdAt_idx" ON "PlatformContactInquiry"("status","createdAt")'
])await db.$executeRawUnsafe(sql)}
main().catch(error=>{console.error("Contact storage preparation failed:",error.message);process.exitCode=1}).finally(()=>db.$disconnect());
