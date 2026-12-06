const test=require('node:test'),assert=require('node:assert/strict');
const {tick,failureDetails,SchedulerFailure,requireDatabaseConfiguration}=require('../scripts/automation-worker.cjs');
const syntheticError=()=>Object.assign(new Error('synthetic private message'),{code:'P2010',meta:{code:'42P01',message:'synthetic private SQL'}});
test('scheduler diagnostics accept only static allowlisted stages and codes',()=>{
 assert.deepEqual(failureDetails('select_tenants',syntheticError()),{error:'scheduler_failed',stage:'select_tenants',databaseCode:'P2010',sqlState:'42P01'});
 assert.deepEqual(failureDetails('private-stage',{code:'private-code',meta:{code:'private-sql'}}),{error:'scheduler_failed',stage:'unknown'});
 assert.deepEqual(failureDetails('record_start',{errorCode:'P1001'}),{error:'scheduler_failed',stage:'record_start',databaseCode:'P1001'});
});
test('startup failure remains a failed run without attempting recovery or sends',async()=>{
 let writes=0,queries=0,sends=0;
 const db={$executeRawUnsafe:async()=>{writes++;throw syntheticError()},$queryRawUnsafe:async()=>{queries++;return[]}};
 await assert.rejects(tick(db,{send:async()=>{sends++}}),e=>e instanceof SchedulerFailure&&e.details.stage==='record_start'&&e.details.sqlState==='42P01'&&!JSON.stringify(e).includes('synthetic private'));
 assert.equal(writes,1);assert.equal(queries,0);assert.equal(sends,0);
});
for(const stage of ['recover_interrupted','select_tenants','record_finish']){
 test('worker preserves safe failed history at '+stage,async()=>{
  let failedHistory,sends=0;
  const db={$executeRawUnsafe:async(sql,...args)=>{
   if(sql.includes("SET \"state\"='failed'")){failedHistory=JSON.parse(args[1]);return 1;}
   if(stage==='recover_interrupted'&&sql.includes('UPDATE "AutomationDelivery"'))throw syntheticError();
   if(stage==='record_finish'&&sql.includes('SET "state"=$2'))throw syntheticError();
   return 1;
  },$queryRawUnsafe:async()=>{if(stage==='select_tenants')throw syntheticError();return[];}};
  await assert.rejects(tick(db,{send:async()=>{sends++}}),e=>e instanceof SchedulerFailure&&e.details.stage===stage);
  assert.deepEqual(failedHistory,{error:'scheduler_failed',stage,databaseCode:'P2010',sqlState:'42P01'});
  assert.equal(sends,0);
 });
}
test('successful empty pass retains its existing heartbeat and zero sends',async()=>{
 let result,sends=0;
 const db={$executeRawUnsafe:async(sql,...args)=>{if(sql.includes('SET "state"=$2'))result=[args[1],JSON.parse(args[2])];return 1;},$queryRawUnsafe:async()=>[]};
 const summary=await tick(db,{send:async()=>{sends++}});
 assert.deepEqual(result,['completed',summary]);assert.equal(summary.attempted,0);assert.equal(sends,0);
});

test('missing database configuration fails closed with a static diagnostic and no private values',()=>{
 for(const env of [{},{DATABASE_URL:''},{DATABASE_URL:'  ',PRIVATE_SETTING:'synthetic private'}]){
  assert.throws(()=>requireDatabaseConfiguration(env),e=>e instanceof SchedulerFailure&&JSON.stringify(e.details)===JSON.stringify({error:'scheduler_failed',stage:'configure_database',configurationCode:'database_url_missing'}));
 }
 assert.doesNotThrow(()=>requireDatabaseConfiguration({DATABASE_URL:'postgresql://synthetic.invalid/test'}));
});
