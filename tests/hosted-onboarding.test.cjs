const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
function load(file){
 const filename=path.join(root,file),out=ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const m={exports:{}};
 vm.runInThisContext('(function(require,module,exports){'+out+'\n})',{filename})(n=>n==='./tenantDomainRequest'?load('lib/tenantDomainRequest.ts'):require(n),m,m.exports);
 return m.exports;
}
const domain=load('lib/tenantDomainRequest.ts'),launch=load('lib/newTenantLaunch.ts');
test('hosted addresses are assigned from the unique business slug',()=>{
 assert.equal(domain.hostedRentalHostname('joe-party-rentals'),'joe-party-rentals.partyrentalcrm.com');
});
test('domain intake accepts ordinary hostnames without accepting URLs with paths, credentials or reserved hosts',()=>{
 for(const [input,expected] of [['WWW.Example.com','www.example.com'],['https://example.org/','example.org'],['example.net.','example.net']])assert.equal(domain.normalizeRequestedDomain(input),expected);
 for(const input of ['',null,'https://user:pass@example.com','https://example.com/orders','example.com:443','example.com?q=1','*.example.com','127.0.0.1','localhost','foo.local','foo.internal','partyrentalcrm.com','admin.partyrentalcrm.com','other.up.railway.app','a..example.com','-bad.example.com','a'.repeat(64)+'.com'])assert.equal(domain.normalizeRequestedDomain(input),null,String(input));
 assert.match(domain.domainRequestBody('example.com'),/request only/);
 assert.ok(domain.domainRequestSubject('example.com').length<=160);
});
test('publication assignment targets one new tenant and preserves preexisting global and plan flags',async()=>{
 const calls=[];await launch.requireFirstWebsitePublication({$executeRawUnsafe:async(...args)=>calls.push(args)},'org-a','public-signup');
 assert.equal(calls.length,1);assert.equal(calls[0][2],'org-a');
 assert.match(calls[0][0],/storefront_require_publish/);
 assert.match(calls[0][0],/ON CONFLICT/);
 assert.doesNotMatch(calls[0][0].split('ON CONFLICT')[1],/"enabledGlobally"=|"planTiers"=/);
});
test('signup domain request creates scoped support evidence but no routing assignment',async()=>{
 const calls=[];
 const tx={supportTicket:{create:async(args)=>{calls.push(['ticket',args.data]);return {number:42};}},supportMessage:{create:async(args)=>calls.push(['message',args.data])},auditLog:{create:async(args)=>calls.push(['audit',args.data])}};
 await launch.createSignupDomainRequest(tx,{organizationId:'tenant-a',ownerId:'owner-a',ownerName:'Owner A',hostname:'www.example.com'});
 assert.equal(calls[0][1].organizationId,'tenant-a');assert.equal(calls[0][1].createdByUserId,'owner-a');assert.equal(calls[0][1].subject,'Domain connection: www.example.com');
 assert.equal(calls[1][1].ticketId,calls[0][1].id);assert.equal(calls[2][1].organizationId,'tenant-a');
 assert.equal(calls[0][1].status,'open');assert.equal(calls[1][1].internal,false);
 assert.doesNotMatch(read('app/api/signup/route.ts'),/customDomain\s*:/);
 assert.match(read('app/api/signup/route.ts'),/await requireFirstWebsitePublication\(tx,organization.id/);
 assert.match(read('app/api/signup/route.ts'),/await createSignupDomainRequest\(tx,/);
});
