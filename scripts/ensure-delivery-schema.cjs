const {PrismaClient}=require('@prisma/client');const db=new PrismaClient();
// Explicit additive migration. Existing flat rates and customer records remain unchanged.
db.$executeRawUnsafe('ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "deliveryPolicy" JSONB').catch(error=>{console.error("Delivery schema preparation failed:",error.message);process.exitCode=1}).finally(()=>db.$disconnect());
