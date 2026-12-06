// Railway cron entry point. One bounded pass, then close the DB and exit.
// Does not process deletion requests, replay legacy queued messages, or opt in
// any tenant. Only owners can enable their own scheduled delivery policy.
const {PrismaClient}=require('@prisma/client'),{randomUUID}=require('node:crypto');
const {runBookingBatch}=require('../lib/automationEngine.cjs');
// Only allowlisted static stages and database error codes reach logs/history.
// Raw messages, SQL, stack traces, connection strings and tenant data stay private.
const stages=new Set(['configure_database','record_start','recover_interrupted','select_tenants','record_finish','disconnect']);
const prismaCodes=new Set(['P1000','P1001','P1002','P1003','P1008','P1010','P1011','P1012','P1013','P1017','P2021','P2022','P2024','P2028','P2034','P2010']);
const sqlCodes=new Set(['08001','08003','08006','28P01','3D000','3F000','42501','42P01','42703','40001','40P01','53300','57014']);
function failureDetails(stage,error){
 const result={error:'scheduler_failed',stage:stages.has(stage)?stage:'unknown'};
 const code=error?.code||error?.errorCode;
 if(prismaCodes.has(code))result.databaseCode=code;
 if(code==='P2010'&&sqlCodes.has(error?.meta?.code))result.sqlState=error.meta.code;
 return result;
}
class SchedulerFailure extends Error{
 constructor(details){super('Scheduled booking automation failed');this.details=details;}
}
async function tick(db,{send,now=()=>Date.now()}={}){
 const started=now(),id=randomUUID(),summary={tenantsChecked:0,attempted:0,accepted:0,failed:0,unknown:0,errors:0};
 let stage="record_start",recorded=false;
 try{
  await db.$executeRawUnsafe(`INSERT INTO "PlatformOperationRun" ("id","kind","actorId","state") VALUES ($1,'automation.scheduler','scheduled_worker','running')`,id);
  recorded=true;stage='recover_interrupted';
  await db.$executeRawUnsafe(`UPDATE "AutomationDelivery" SET "state"='unknown',"errorCode"='interrupted_send_review_required',"finishedAt"=CURRENT_TIMESTAMP WHERE "state"='sending' AND "attemptedAt"<CURRENT_TIMESTAMP-INTERVAL '10 minutes'`);
  stage="select_tenants";
  const tenants=await db.$queryRawUnsafe(`SELECT p."organizationId" FROM "AutomationSchedulePolicy" p JOIN "Organization" o ON o."id"=p."organizationId" WHERE p."enabled"=true AND o."status" IN ('active','trial') AND o."slug"<>'_platform_internal' ORDER BY p."lastCheckedAt" ASC NULLS FIRST,p."organizationId" LIMIT 10`);
  for(const t of tenants){if(now()-started>150000)break;summary.tenantsChecked++;try{const result=await runBookingBatch(db,t.organizationId,{source:'scheduled',...(send?{send}:{})});summary.attempted+=result.attempted;summary.accepted+=result.acceptedDeliveries;summary.failed+=result.failed;summary.unknown+=result.unknown;}catch{summary.errors++;}}
  stage="record_finish";
  await db.$executeRawUnsafe(`UPDATE "PlatformOperationRun" SET "state"=$2,"summary"=$3::jsonb,"finishedAt"=CURRENT_TIMESTAMP WHERE "id"=$1`,id,summary.errors?'partial':'completed',JSON.stringify(summary));
  return summary;
 }catch(error){
  const details=failureDetails(stage,error);
  if(recorded)await db.$executeRawUnsafe(`UPDATE "PlatformOperationRun" SET "state"='failed',"summary"=$2::jsonb,"finishedAt"=CURRENT_TIMESTAMP WHERE "id"=$1`,id,JSON.stringify(details)).catch(()=>{});
  throw new SchedulerFailure(details);
 }
}
// A missing connection setting is a distinct deployment failure, not a failed SQL query.
// Never print or copy a connection string. This does not change tenant sending policy.
function requireDatabaseConfiguration(env){
 if(typeof env.DATABASE_URL!=='string'||!env.DATABASE_URL.trim()){
  throw new SchedulerFailure({error:'scheduler_failed',stage:'configure_database',configurationCode:'database_url_missing'});
 }
}
module.exports={tick,failureDetails,SchedulerFailure,requireDatabaseConfiguration};
if(require.main===module){
 let db;
 const watchdog=setTimeout(()=>{console.error('Scheduler exceeded its bounded runtime; unfinished sends require review.');process.exit(1);},230000);
 (async()=>{
  try{
   db=new PrismaClient();
   requireDatabaseConfiguration(process.env);
   const result=await tick(db);
   console.log('Scheduled booking automation:',JSON.stringify(result));
  }catch(error){
   console.error('Scheduled booking automation failed:',JSON.stringify(error instanceof SchedulerFailure?error.details:failureDetails(db?'unknown':'configure_database',error)));
   process.exitCode=1;
  }finally{
   // Keep the watchdog active until disconnect completes, too.
   try{if(db)await db.$disconnect();}catch(error){console.error('Scheduler disconnect failed:',JSON.stringify(failureDetails('disconnect',error)));process.exitCode=1;}finally{clearTimeout(watchdog);}
  }
 })();
}
