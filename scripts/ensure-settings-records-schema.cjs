// Additive storage for per-tenant settings lists. Creates the table only when missing.
const {PrismaClient}=require('@prisma/client');const db=new PrismaClient();
const SQL=[
 `ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "bookingReference" TEXT`,
 `ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "setupSurface" TEXT`,
 `CREATE TABLE IF NOT EXISTS "TenantSettingRecord" ("id" TEXT PRIMARY KEY,"organizationId" TEXT NOT NULL,"kind" TEXT NOT NULL,"name" TEXT NOT NULL,"data" JSONB NOT NULL DEFAULT '{}',"isActive" BOOLEAN NOT NULL DEFAULT true,"sortOrder" INTEGER NOT NULL DEFAULT 0,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
 `CREATE INDEX IF NOT EXISTS "TenantSettingRecord_organizationId_kind_sortOrder_idx" ON "TenantSettingRecord"("organizationId","kind","sortOrder")`,
];
async function main(){for(const sql of SQL)await db.$executeRawUnsafe(sql);console.log('Settings records schema ready.');}
main().catch(e=>{console.error('Settings records schema setup failed:',e instanceof Error?e.message:'unknown');process.exitCode=1}).finally(()=>db.$disconnect());
