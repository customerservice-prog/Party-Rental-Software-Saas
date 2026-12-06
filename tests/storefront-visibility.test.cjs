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
  for(const f of ['app/page.tsx','app/[slug]/page.tsx','app/rentals/[slug]/page.tsx','app/book/page.tsx','app/cart/page.tsx','app/checkout/page.tsx','app/api/checkout/route.ts','app/api/storefront/checkout-data/route.ts','app/api/coupons/validate/route.ts','app/api/availability/route.ts']){
    assert.match(fs.readFileSync(path.join(root,f),'utf8'),/storefrontHiddenFromPublic\(organization\)/,f);
  }
});

test('unpublished storefront APIs return 404 before reading checkout or coupon records',async()=>{
  for(const [file,method,url] of [
    ['app/api/storefront/checkout-data/route.ts','GET','http://localhost/api/storefront/checkout-data?itemId=private'],
    ['app/api/coupons/validate/route.ts','POST','http://localhost/api/coupons/validate'],
  ]){
    let checks=0;
    const route=load(file,{
      'next/server':{NextResponse:Response},
      '@/lib/tenant':{getCurrentOrganization:async()=>org},
      '@/lib/orderBookingOptions':{listBookingOptions:async()=>{throw Error('Unpublished storefront options must not be read');}},
      '@/lib/storefrontVisibility':{storefrontHiddenFromPublic:async(o)=>{assert.equal(o.id,org.id);checks++;return true;}},
      '@/lib/prisma':{prisma:new Proxy({},{get(){throw Error('Unpublished tenant data must not be read');}})},
    });
    const response=await route[method](new Request(url,method==='POST'?{method,body:JSON.stringify({code:'TEST'})}:{}));
    assert.equal(response.status,404,file);assert.equal(checks,1,file);
  }
});

test('availability denies hidden stores and private stock, but permits authorized internal quotes',async()=>{
  const url='http://localhost/api/availability?itemId=item-1&start=2027-01-01&excludeOrderId=order-1';
  function route({hidden=false,permissions=[],publicItem=true}={}){
    const calls=[];
    const api=load('app/api/availability/route.ts',{
      'next/server':{NextResponse:Response},
      '@/lib/tenant':{getCurrentOrganization:async()=>org},
      '@/lib/storefrontVisibility':{storefrontHiddenFromPublic:async()=>hidden},
      '@/lib/authz':{readTenantPageAccess:async(id)=>{assert.equal(id,org.id);return {permissions};},allowsTenantPage:(access,code)=>access.permissions.includes(code)},
      '@/lib/prisma':{prisma:{item:{findFirst:async({where})=>{assert.deepEqual(where,{id:'item-1',organizationId:org.id,displayToCustomer:true,status:'available'});return publicItem?{id:'item-1'}:null;}}}},
      '@/lib/availability':{checkItemAvailability:async(...args)=>{calls.push(args);return {ok:true,available:2,requested:1};}},
    });
    return {api,calls};
  }
  for(const options of [{hidden:true},{publicItem:false}]){
    const {api,calls}=route(options);assert.equal((await api.GET(new Request(url))).status,404);assert.equal(calls.length,0);
  }
  const pub=route();assert.equal((await pub.api.GET(new Request(url))).status,200);assert.equal(pub.calls[0][5],undefined);
  const internal=route({hidden:true,publicItem:false,permissions:['orders.manage']});assert.equal((await internal.api.GET(new Request(url))).status,200);assert.equal(internal.calls[0][0],org.id);assert.equal(internal.calls[0][5],'order-1');
  const malformed=route();assert.equal((await malformed.api.GET(new Request(url+'&end=2026-12-31'))).status,400);assert.equal(malformed.calls.length,0);
});
