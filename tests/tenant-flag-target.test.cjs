const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),mod={exports:{}};
new Function('exports',ts.transpileModule(read('lib/tenantFlagTarget.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod.exports);
const {setDirectTenantGrant,tenantFlagState}=mod.exports;
test('tenant feature direct grants preserve unrelated tenants and inherited access',()=>{
 assert.deepEqual(setDirectTenantGrant(['a','b'],'a',false),['b']);
 assert.deepEqual(setDirectTenantGrant(['a','b'],'c',true),['a','b','c']);
 assert.deepEqual(setDirectTenantGrant(['a','b'],'a',true),['a','b']);
 assert.deepEqual(tenantFlagState({enabledGlobally:false,planTiers:['growth'],organizationIds:['b']},'a','growth'),{direct:false,plan:true,global:false,enabled:true});
 assert.equal(tenantFlagState({enabledGlobally:true,planTiers:[],organizationIds:[]},'a','starter').enabled,true);
});
test('tenant feature writes require platform permission, scoped tenant and transaction audit',()=>{
 const api=read('app/api/admin/organizations/[id]/features/route.ts');assert.match(api,/requirePlatformAdmin\("platform"\)/);assert.match(api,/slug:\{not:"_platform_internal"\}/);assert.match(api,/FOR UPDATE/);assert.match(api,/before!==expectedDirect/);assert.match(api,/organizationId:id,performedBy:actor/);
});
