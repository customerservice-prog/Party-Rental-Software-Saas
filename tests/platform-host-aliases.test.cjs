const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createRequire}=require('node:module');
const ts=require('typescript');

// The permanent domain becomes NEXT_PUBLIC_ROOT_DOMAIN; the old Railway host
// keeps serving the platform site only when listed in PLATFORM_HOST_ALIASES.
function loadMiddleware(env){
  const file=path.join(__dirname,'..','middleware.ts');
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const saved={...process.env};Object.assign(process.env,env);
  try{const mod={exports:{}};vm.runInThisContext('(function(require,module,exports){'+out+'\n})',{filename:file})(createRequire(file),mod,mod.exports);return mod.exports;}
  finally{for(const k of Object.keys(env))if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];}
}
const {NextRequest}=require('next/server');
function run(mw,host,pathname='/'){
  const res=mw.middleware(new NextRequest('https://'+host+pathname,{headers:{host}}));
  return {slug:res.headers.get('x-middleware-request-x-tenant-slug'),domain:res.headers.get('x-middleware-request-x-tenant-domain')};
}
const env={NEXT_PUBLIC_ROOT_DOMAIN:'partyrentalcrm.com',PLATFORM_HOST_ALIASES:'party-rental-saas-production.up.railway.app'};

test('root, www and listed alias hosts are platform hosts, not tenant domains',()=>{
  const mw=loadMiddleware(env);
  for(const host of ['partyrentalcrm.com','www.partyrentalcrm.com','party-rental-saas-production.up.railway.app','Party-Rental-SaaS-Production.up.railway.app']){
    const r=run(mw,host,'/');assert.equal(r.slug,null,host);assert.equal(r.domain,null,host);
  }
});

test('tenant subdomains and unrelated custom domains still resolve to tenants',()=>{
  const mw=loadMiddleware(env);
  assert.equal(run(mw,'demo-party-rentals.partyrentalcrm.com').slug,'demo-party-rentals');
  assert.equal(run(mw,'rentals.example.com').domain,'rentals.example.com');
});

test('without the alias the old host is treated as a tenant custom domain',()=>{
  const mw=loadMiddleware({NEXT_PUBLIC_ROOT_DOMAIN:'partyrentalcrm.com',PLATFORM_HOST_ALIASES:''});
  assert.equal(run(mw,'party-rental-saas-production.up.railway.app').domain,'party-rental-saas-production.up.railway.app');
});
