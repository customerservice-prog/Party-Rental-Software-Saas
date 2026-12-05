const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm');
function loadTs(file){const mod={exports:{}};const req=name=>name==='@/lib/platformHosts'?loadTs('lib/platformHosts.ts'):require(name);
 vm.runInThisContext('(function(require,module,exports){'+ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText+'\n})')(req,mod,mod.exports);return mod.exports;}
const mod={exports:loadTs('lib/adminRequest.ts')};
const allowed=mod.exports.isAdminRequestOriginAllowed;
const request=origin=>new Request('http://internal:8080/api/admin/test',{method:'POST',headers:{origin,'x-forwarded-host':'evil.example'}});
test('explicit public origin supports a TLS-terminating proxy',()=>{
 assert.equal(allowed(request('https://crm.example'),{PUBLIC_BASE_URL:'https://crm.example'}),true);
 assert.equal(allowed(request('https://www.crm.example'),{NEXT_PUBLIC_ROOT_DOMAIN:'crm.example'}),true);
});
test('forwarded headers do not grant an external site access',()=>{
 assert.equal(allowed(request('https://evil.example'),{NEXTAUTH_URL:'https://crm.example'}),false);
 assert.equal(allowed(request('https://tenant.crm.example'),{NEXT_PUBLIC_ROOT_DOMAIN:'crm.example'}),false);
});
test('opaque and malformed origins fail closed',()=>{
 for(const origin of ['null','not-a-url','https://crm.example/path','file:///'])assert.equal(allowed(request(origin),{PUBLIC_BASE_URL:'https://crm.example'}),false);
});

test('platform host aliases keep the original Railway address working after a domain cutover',()=>{
 const config={NEXT_PUBLIC_ROOT_DOMAIN:'partyrentalcrm.com',NEXTAUTH_URL:'https://partyrentalcrm.com',PLATFORM_HOST_ALIASES:'party-rental-saas-production.up.railway.app, Other.Example '};
 assert.equal(allowed(request('https://party-rental-saas-production.up.railway.app'),config),true);
 assert.equal(allowed(request('https://other.example'),config),true);
 assert.equal(allowed(request('https://partyrentalcrm.com'),config),true);
 assert.equal(allowed(request('https://evil.up.railway.app'),config),false);
 assert.equal(allowed(request('https://party-rental-saas-production.up.railway.app'),{NEXT_PUBLIC_ROOT_DOMAIN:'partyrentalcrm.com'}),false);
 assert.equal(allowed(request('https://x.example'),{PLATFORM_HOST_ALIASES:'bad host/with path'}),false);
});
