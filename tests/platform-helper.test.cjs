const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const vm=require('node:vm');
function load(file){
 const absolute=path.resolve(__dirname,'..',file);
 const compiled=ts.transpileModule(fs.readFileSync(absolute,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 const localRequire=name=>name.startsWith('.')?load(path.relative(path.resolve(__dirname,'..'),path.resolve(path.dirname(absolute),name+'.ts'))):require(name);
 vm.runInThisContext('(function(require,module,exports){'+compiled+'\n})',{filename:absolute})(localRequire,mod,mod.exports);
 return mod.exports;
}
const {getPlatformHelper,isTenantSupportWorkspace}=load('app/admin/helperModel.ts');
const {canNavigateAdmin}=load('lib/adminNavigationAccess.ts');
test('overview offers the existing platform workflows in useful order',()=>{
 const model=getPlatformHelper('administrator','/admin');
 assert.equal(model.current,'Overview');
 assert.equal(model.suggested[0].href,'/admin/support');
 assert.ok(model.suggested.some(link=>link.href==='/admin/organizations'));
 assert.ok(model.groups.flatMap(group=>group.links).some(link=>link.href==='/admin/billing'));
});
test('suggested steps and searchable tools never expose unauthorized destinations',()=>{
 for(const role of ['administrator','support','billing','operations','catalog']){
  const model=getPlatformHelper(role,'/admin/organizations');
  const destinations=[...model.suggested,...model.groups.flatMap(group=>group.links)];
  assert.ok(destinations.length);
  assert.ok(destinations.every(destination=>canNavigateAdmin(role,destination.href)));
 }
 const support=getPlatformHelper('support','/admin','billing');
 assert.ok(!support.groups.some(group=>group.links.some(link=>link.href==='/admin/billing')));
});
test('workflow suggestions adapt to the current admin page',()=>{
 const model=getPlatformHelper('administrator','/admin/billing/tenant-1');
 assert.equal(model.current,'Billing & revenue');
 assert.equal(model.suggested[0].href,'/admin/revenue');
 assert.ok(!model.suggested.some(link=>link.href==='/admin/billing'));
});
test('tool search matches labels and descriptions and handles no results',()=>{
 assert.ok(getPlatformHelper('administrator','/admin','Stripe invoice').groups.flatMap(group=>group.links).some(link=>link.href==='/admin/billing'));
 assert.deepEqual(getPlatformHelper('administrator','/admin','no-such-tool-123').groups,[]);
});
test('only the individual tenant support page reserves its own helper',()=>{
 assert.equal(isTenantSupportWorkspace('/admin/organizations/demo/support'),true);
 assert.equal(isTenantSupportWorkspace('/admin/organizations/demo/support/'),true);
 for(const pathname of ['/admin','/admin/support','/admin/organizations','/admin/organizations/demo','/admin/organizations/demo/diagnostics'])assert.equal(isTenantSupportWorkspace(pathname),false);
});
