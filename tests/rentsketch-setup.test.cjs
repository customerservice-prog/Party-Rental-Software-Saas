const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function load(file){const source=fs.readFileSync(path.join(__dirname,'../lib',file+'.ts'),'utf8');const out=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const m={exports:{}};vm.runInThisContext('(function(require,module,exports){'+out+'\n})')(name=>{assert.equal(name,'./tenantSlug');return load('tenantSlug')},m,m.exports);return m.exports;}
const {workspaceStatus,requestLockedWorkspace,workspaceSetupReady,tenantPlannerOrigin}=load('rentsketchSetup');
const env={RENTSKETCH_API_URL:'https://rentsketch.com',RENTSKETCH_PROVISION_KEY:'unit-fixture-not-a-real-credential-1234',NEXT_PUBLIC_ROOT_DOMAIN:'partyrentalcrm.com'};
const org={id:'org-alpha',slug:'alpha-rentals',name:'Alpha Rentals',contactEmail:'owner@example.test',customDomain:'unverified.example.test'};
const response=(state='provisioned',id=org.id)=>Response.json({ok:true,tenant:{externalCrmOrgId:id,billingSource:'party_rental_crm',subscriptionPlan:'pro',subscriptionStatus:state,embedKey:'never-return-this',id:'remote-id'}});
test('provider config and website origin fail closed without allowing arbitrary credential destinations',async()=>{
 assert.equal(workspaceSetupReady(org,env),true);
 assert.equal(workspaceSetupReady({...org,contactEmail:null},env),false);
 assert.equal(workspaceSetupReady({...org,id:'a'.repeat(201)},env),false);
 assert.equal(tenantPlannerOrigin(org.slug,env),'https://alpha-rentals.partyrentalcrm.com');
 for(const slug of ['www','api','admin','billing','preview','foo--bar'])assert.equal(tenantPlannerOrigin(slug,env),null);
 assert.equal(tenantPlannerOrigin('alpha', {...env,NEXT_PUBLIC_ROOT_DOMAIN:'localhost:3000'}),null);
 for(const url of ['http://rentsketch.com','https://rentsketch.com.evil.test','https://rentsketch.com/path','https://user@rentsketch.com','https://rentsketch.com:444','https://rentsketch.com/?x=1']){
  assert.equal(await workspaceStatus(org.id,{...env,RENTSKETCH_API_URL:url},()=>{throw Error('must not fetch')}),'not_configured');
 }
 assert.equal(await workspaceStatus(org.id,{...env,RENTSKETCH_PROVISION_KEY:'short'},()=>{throw Error('must not fetch')}),'not_configured');
});
test('provider response must belong to the exact CRM organization, no credentials or raw payload are returned',async()=>{
 assert.equal(await workspaceStatus(org.id,env,async()=>response()),'provisioned');
 assert.equal(await workspaceStatus(org.id,env,async()=>response('active','org-bravo')),'unavailable');
 assert.equal(await workspaceStatus(org.id,env,async()=>Response.json({ok:true,tenant:{externalCrmOrgId:org.id,billingSource:'direct',subscriptionPlan:'pro',subscriptionStatus:'active'}})),'unavailable');
 assert.equal(await workspaceStatus(org.id,env,async()=>Response.json({error:'sensitive error'}, {status:401})),'unavailable');
});
test('locked provisioning uses only the real organization, checks status first, and never activates or charges',async()=>{
 const calls=[];
 const result=await requestLockedWorkspace(org,env,async(url,init)=>{
  calls.push({url,init});
  return init.method==='GET'?Response.json({error:'RentSketch tenant not found.'},{status:404}):response();
 });
 assert.equal(result,'provisioned');assert.equal(calls.length,2);
 assert.equal(calls[0].url,'https://rentsketch.com/api/internal/crm/status/org-alpha');
 assert.equal(calls[1].url,'https://rentsketch.com/api/internal/crm/provision');
 assert.deepEqual(JSON.parse(calls[1].init.body),{organizationId:'org-alpha',tenantSlug:'alpha-rentals',businessName:'Alpha Rentals',contactEmail:'owner@example.test',website:'https://alpha-rentals.partyrentalcrm.com',allowedOrigins:['https://alpha-rentals.partyrentalcrm.com'],plan:'pro'});
 for(const call of calls){assert.equal(call.init.redirect,'error');assert.equal(call.init.cache,'no-store');assert.equal(call.init.headers['x-party-rental-crm-key'],env.RENTSKETCH_PROVISION_KEY);}
 for(const state of ['active','provisioned','canceled']){
  let count=0;assert.equal(await requestLockedWorkspace(org,env,async(_url,init)=>{count++;assert.equal(init.method,'GET');return response(state)}),state);assert.equal(count,1);
 }
 let count=0;assert.equal(await requestLockedWorkspace(org,env,async()=>{count++;throw Error('unavailable')}),'unavailable');assert.equal(count,1);
 let unknown=0;assert.equal(await requestLockedWorkspace(org,env,async()=>{unknown++;return new Response('Unknown route',{status:404})}),'unavailable');assert.equal(unknown,1);
});

test('owner-requested release lock denies both tenant API methods before any database, session, flag or provider access',async()=>{
 const releaseFile=fs.readFileSync(path.join(__dirname,'../lib/rentsketchRelease.ts'),'utf8');
 const release={exports:{}};
 const compiled=ts.transpileModule(releaseFile,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInThisContext('(function(module,exports){'+compiled+'\n})')(release,release.exports);
 assert.equal(release.exports.TENANT_RENTSKETCH_RELEASED,false);
 const source=fs.readFileSync(path.join(__dirname,'../app/api/apps/rentsketch/route.ts'),'utf8');
 const out=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const m={exports:{}};
 const fail=()=>{throw Error('Disabled release must not access tenant or provider data');};
 const forbidden=new Proxy({}, {get:()=>fail});
 const mocks={
  'next/server':{NextResponse:Response},
  '@/lib/rentsketchRelease':release.exports,
  '@/lib/tenant':{getCurrentOrganization:fail},
  '@/lib/authz':{requireOwnerSession:fail,authzErrorResponse:fail},
  '@/lib/platformControl':{platformFeatureEnabled:async()=>{fail();return true;}},
  '@/lib/tenantMutationOrigin':{tenantMutationOriginAllowed:fail},
  '@/lib/prisma':{prisma:forbidden},
  '@/lib/rentsketchSetup':{RENTSKETCH_SETUP_FLAG:'rentsketch_locked_setup',workspaceStatus:fail,workspaceSetupReady:fail,requestLockedWorkspace:fail},
 };
 vm.runInThisContext('(function(require,module,exports){'+out+'\n})')(name=>{assert.ok(name in mocks,name);return mocks[name];},m,m.exports);
 for(const method of ['GET','POST']){
  const req=new Request('http://localhost:3000/api/apps/rentsketch',{method,...(method==='POST'?{body:JSON.stringify({confirm:'CREATE_LOCKED_WORKSPACE'}),headers:{'content-type':'application/json'}}:{})});
  const result=await m.exports[method](req);
  assert.equal(result.status,404);
  assert.equal(result.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(await result.json(),{error:'Not found.'});
 }
});
