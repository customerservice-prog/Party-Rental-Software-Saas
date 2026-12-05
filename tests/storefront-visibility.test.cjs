const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createRequire}=require('node:module');
const ts=require('typescript');
const root=path.resolve(__dirname,'..');
function load(file,mocks){
  const filename=path.join(root,file);
  const out=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};const req=n=>Object.hasOwn(mocks,n)?mocks[n]:createRequire(filename)(n);
  vm.runInThisContext('(function(require,module,exports){'+out+'\n})',{filename})(req,mod,mod.exports);return mod.exports;
}
function visibility({publishedAt=null,flagOn=false,session=null,flagError=false}={}){
  const calls=[];
  const lib=load('lib/storefrontVisibility.ts',{
    './prisma':{prisma:{website:{findUnique:async()=>({publishedAt})}}},
    './platformControl':{platformFeatureEnabled:async(key,org,plan,def)=>{calls.push([key,org,plan,def]);if(flagError)throw Error('no table');return flagOn;}},
    './sessions':{getTenantContextSession:async()=>session},
  });
  return {hidden:org=>lib.storefrontHiddenFromPublic(org),calls,lib};
}
const org={id:'tenant-1',planTier:'starter'};

test('existing behavior unless the platform flag applies to the tenant',async()=>{
  const v=visibility({flagOn:false});
  assert.equal(await v.hidden(org),false);
  assert.deepEqual(v.calls[0],['storefront_require_publish','tenant-1','starter',false]);

});

test('publication policy lookup failures hide unpublished stores from public and foreign sessions',async()=>{
  assert.equal(await visibility({flagError:true}).hidden(org),true);
  assert.equal(await visibility({flagError:true,session:{user:{organizationId:'tenant-2',role:'owner'}}}).hidden(org),true);
  assert.equal(await visibility({flagError:true,session:{user:{organizationId:'tenant-1',role:'owner'}}}).hidden(org),false);
  assert.equal(await visibility({flagError:true,publishedAt:new Date()}).hidden(org),false);
});

test('flagged and never published: hidden from the public',async()=>{
  assert.equal(await visibility({flagOn:true}).hidden(org),true);
});

test('published storefronts are always visible',async()=>{
  assert.equal(await visibility({flagOn:true,publishedAt:new Date()}).hidden(org),false);
});

test('only the tenant\'s own active staff can preview an unpublished storefront',async()=>{
  assert.equal(await visibility({flagOn:true,session:{user:{organizationId:'tenant-1',role:'owner'}}}).hidden(org),false);
  assert.equal(await visibility({flagOn:true,session:{user:{organizationId:'tenant-2',role:'owner'}}}).hidden(org),true);
  assert.equal(await visibility({flagOn:true,session:{user:{organizationId:'tenant-1',role:'owner',revoked:true}}}).hidden(org),true);
  assert.equal(await visibility({flagOn:true,session:{user:{organizationId:'tenant-1',role:'platform_admin'}}}).hidden(org),true);
});

test('every public storefront entry point and online checkout use the gate',()=>{
  for(const f of ['app/page.tsx','app/[slug]/page.tsx','app/rentals/[slug]/page.tsx','app/book/page.tsx','app/cart/page.tsx','app/checkout/page.tsx','app/api/checkout/route.ts']){
    assert.match(fs.readFileSync(path.join(root,f),'utf8'),/storefrontHiddenFromPublic\(organization\)/,f);
  }
});
