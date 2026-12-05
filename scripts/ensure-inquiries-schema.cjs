// Additive storage for rental-company website inquiries. Creates the table only when missing.
const {PrismaClient}=require('@prisma/client');const db=new PrismaClient();
const SQL=[
 `CREATE TABLE IF NOT EXISTS "WebsiteInquiry" ("id" TEXT PRIMARY KEY,"organizationId" TEXT NOT NULL,"name" TEXT NOT NULL,"email" TEXT NOT NULL,"phone" TEXT,"eventDate" TEXT,"message" TEXT NOT NULL,"status" TEXT NOT NULL DEFAULT 'new',"reviewedAt" TIMESTAMP(3),"reviewedBy" TEXT,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
 `CREATE INDEX IF NOT EXISTS "WebsiteInquiry_organizationId_status_createdAt_idx" ON "WebsiteInquiry"("organizationId","status","createdAt")`,
 `CREATE INDEX IF NOT EXISTS "WebsiteInquiry_organizationId_email_createdAt_idx" ON "WebsiteInquiry"("organizationId","email","createdAt")`,
];
async function main(){for(const sql of SQL)await db.$executeRawUnsafe(sql);console.log('Website inquiries schema ready.');}
main().catch(e=>{console.error('Website inquiries schema setup failed:',e instanceof Error?e.message:'unknown');process.exitCode=1}).finally(()=>db.$disconnect());
