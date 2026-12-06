const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(file, modules) {
  const source = ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}
  }).outputText;
  const mod={exports:{}};
  new Function('require','exports',source)(name=>{assert.ok(modules[name],name);return modules[name];},mod.exports);
  return mod.exports;
}
const date=new Date('2026-12-05T12:00:00Z');
function fixture(canCustomers, allowed=true) {
  const checks=[],lookups=[],groups=[],payments=[],audits=[];
  const order={id:'order-1',customerId:'local',orderNumber:'ORDER-1',totalAmount:100,amountPaid:25,taxAmount:8,subtotal:92,status:'active',createdAt:date,eventDate:date,source:'website',deliveryFee:0};
  const foreign={...order,id:'order-2',customerId:'foreign',orderNumber:'ORDER-2'};
  const payment={id:'p1',createdAt:date,type:'payment',method:'cash',amount:25,tip:0,note:'Private customer note',recordedBy:'staff',externalReference:'=1+1',order:{orderNumber:'ORDER-1',customerId:'local'}};
  const prisma={
    order:{
      aggregate:async()=>({_sum:{totalAmount:200,amountPaid:50,taxAmount:16}}),
      count:async()=>2,
      findMany:async a=>{assert.equal(a.where.organizationId,'tenant-a');assert.equal(a.include,undefined);return [order,foreign]},
      groupBy:async a=>{assert.equal(a.where.organizationId,'tenant-a');groups.push(a.by[0]);return a.by[0]==='customerId'?[{customerId:'local',_count:{_all:1},_sum:{totalAmount:100}},{customerId:'foreign',_count:{_all:1},_sum:{totalAmount:100}}]:[]},
    },
    orderItem:{groupBy:async()=>[]},
    item:{findMany:async()=>[]},
    customer:{
      findMany:async a=>{lookups.push(a);assert.equal(a.where.organizationId,'tenant-a');assert.deepEqual(a.select,{id:true,firstName:true,lastName:true});return [{id:'local',firstName:'=Local',lastName:'Customer'}]},
      groupBy:async()=>[],
    },
    payment:{
      groupBy:async()=>[],
      aggregate:async()=>({_sum:{tip:0,amount:0}}),
      findMany:async a=>{payments.push(a);assert.equal(a.where.organizationId,'tenant-a');assert.equal(a.where.order.organizationId,'tenant-a');assert.equal(a.include,undefined);return [payment]},
    }
  };
  class AuthzError extends Error {}
  const modules={
    'react/jsx-runtime':{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props}),Fragment:'fragment'},
    'next/server':{NextResponse:class {constructor(body,init){this.body=body;this.headers=init.headers;this.status=init.status||200;}}},
    '@/lib/tenant':{requireCurrentOrganization:async()=>({id:'tenant-a',taxRate:8})},
    '@/lib/authz':{AuthzError,requirePermission:async(org,code)=>{checks.push([org,code]);if(!allowed)throw new AuthzError('denied');return {id:'real-actor'}},readTenantPageAccess:async()=>({owner:false,permissions:canCustomers?['reports.view','customers.view']:['reports.view']}),allowsTenantPage:(access,code)=>access.permissions.includes(code),authzErrorResponse:()=>({status:403})},
    '@/lib/prisma':{prisma},
    '@/lib/audit':{logActivity:async entry=>audits.push(entry)},
  };
  return {modules,checks,lookups,groups,payments,audits};
}
function rendered(node){
  if(node==null||typeof node==='boolean')return '';
  if(Array.isArray(node))return node.map(rendered).join(' ');
  if(typeof node==='object')return rendered(node.props?.children);
  return String(node);
}
test('detailed reports keep aggregates but suppress customer identity and rankings without customer-view permission',async()=>{
  const f=fixture(false);
  const page=load('app/dashboard/reports/overview/page.tsx',f.modules).default;
  for(const tab of ['overview','payments','tax','customers']){
    const output=rendered(await page({searchParams:Promise.resolve({tab})}));
    assert.doesNotMatch(output,/=Local Customer/);
    if(tab!=='customers') assert.match(output,/Restricted/);
    else assert.match(output,/Customer details require customer-view permission/);
  }
  assert.equal(f.lookups.length,0);
  assert.ok(!f.groups.includes('customerId'));
  assert.ok(f.checks.every(([org,code])=>org==='tenant-a'&&code==='reports.view'));
});
test('authorized report names are selected from the current tenant only',async()=>{
  const f=fixture(true);
  const page=load('app/dashboard/reports/overview/page.tsx',f.modules).default;
  const output=rendered(await page({searchParams:Promise.resolve({tab:'customers'})}));
  assert.match(output,/=Local Customer/);
  assert.match(output,/Unknown customer/);
  assert.equal(f.lookups.length,1);
  assert.deepEqual(new Set(f.lookups[0].where.id.in),new Set(['local','foreign']));
});
test('accounting CSV redacts customer names and free-text notes for reports-only roles',async()=>{
  const f=fixture(false);
  const api=load('app/api/accounting/export/route.ts',f.modules);
  for(const kind of ['sales','payments']){
    const r=await api.GET(new Request('https://test.invalid/api/accounting/export?kind='+kind));
    assert.equal(r.status,200);
    assert.match(r.body,/Restricted/);
    assert.doesNotMatch(r.body,/=Local Customer|Private customer note/);
  }
  assert.equal(f.lookups.length,0);
  assert.deepEqual(f.audits.map(a=>[a.organizationId,a.performedBy]),[['tenant-a','real-actor'],['tenant-a','real-actor']]);
});
test('accounting CSV permits scoped customer names and protects text cells from spreadsheet formulas',async()=>{
  const f=fixture(true);
  const api=load('app/api/accounting/export/route.ts',f.modules);
  const sales=await api.GET(new Request('https://test.invalid/api/accounting/export?kind=sales'));
  const payments=await api.GET(new Request('https://test.invalid/api/accounting/export?kind=payments'));
  assert.match(sales.body,/'=Local Customer/);
  assert.match(sales.body,/Unknown customer/);
  assert.match(payments.body,/'=Local Customer/);
  assert.match(payments.body,/'=1\+1/);
  assert.match(payments.body,/Private customer note/);
});
test('accounting CSV denies callers without reports.view before customer lookups or audit',async()=>{
  const f=fixture(false,false);
  const api=load('app/api/accounting/export/route.ts',f.modules);
  assert.equal((await api.GET(new Request('https://test.invalid/api/accounting/export'))).status,403);
  assert.equal(f.lookups.length,0);
  assert.equal(f.audits.length,0);
});
