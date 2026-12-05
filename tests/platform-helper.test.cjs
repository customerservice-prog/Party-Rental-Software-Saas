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

const {getPlatformGuides,getHelperTenantId,helperCategories}=load('app/admin/helperPlaybooks.ts');
test('platform playbooks cover every category with actionable, structured guidance',()=>{
 const guides=getPlatformGuides('administrator','/admin');
 assert.ok(guides.length>=30);
 assert.equal(new Set(guides.map(g=>g.id)).size,guides.length);
 for(const category of helperCategories)assert.ok(guides.some(g=>g.category===category.id),category.id);
 for(const g of guides){assert.equal(g.steps.length,3);assert.ok(g.gather&&g.verify&&g.escalate);assert.ok(g.links.length);}
});
test('playbooks match common natural-language tenant problems and categories',()=>{
 const q=(s)=>getPlatformGuides('administrator','/admin',s).map(g=>g.id);
 assert.ok(q("customer can't book").includes('cannot-book'));
 assert.ok(q('direct deposit').includes('payout'));
 assert.ok(q('forgot password').includes('login')||q('password').includes('login'));
 assert.ok(q('domain SSL').includes('domain'));
 assert.deepEqual(q('xyznomatch123'),[]);
 assert.ok(getPlatformGuides('administrator','/admin','','payments').every(g=>g.category==='payments'));
});
test('playbook navigation is role-filtered and scoped to the current selected tenant',()=>{
 for(const role of ['administrator','support','billing','operations','catalog']){
  for(const p of ['/admin','/admin/organizations/test-tenant/diagnostics','/admin/billing/test-tenant']){
   for(const g of getPlatformGuides(role,p))for(const link of g.links)assert.ok(canNavigateAdmin(role,link.href.split('?')[0]),role+' '+link.href);
  }
 }
 const guide=getPlatformGuides('support','/admin/organizations/test-tenant/diagnostics').find(g=>g.id==='cannot-book');
 assert.ok(guide.links.some(l=>l.href==='/admin/organizations/test-tenant/diagnostics'));
 assert.ok(!getPlatformGuides('catalog','/admin').some(g=>g.links.some(l=>l.href==='/admin/security')));
 assert.equal(getHelperTenantId('/admin/organizations/new'),null);
 assert.equal(getHelperTenantId('/admin/organizations/_platform_internal/support'),null);
 assert.equal(getHelperTenantId('/admin/billing/example-123'), 'example-123');
});
