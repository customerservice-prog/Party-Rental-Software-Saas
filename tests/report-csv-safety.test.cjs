const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = ts.transpileModule(fs.readFileSync(path.join(__dirname,'../app/api/reports/export/route.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;

const datesModule={exports:{}};
new Function('exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib/reportingDates.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(datesModule.exports);

function fixture(allowed=true) {
  const checks=[], queries=[], audits=[];
  const db={
    order:{
      aggregate:async args=>{queries.push(args.where);return {_sum:{totalAmount:50,amountPaid:75}};},
      count:async args=>{queries.push(args.where);return 1;},
      groupBy:async args=>{queries.push(args.where);return [{status:'completed',_count:{_all:1}}];},
    },
    customer:{groupBy:async args=>{queries.push(args.where);return [
      ...['=1+1',' +1','-1','@SUM(1)','\tplain','\rplain','\nplain','word\rword','word\nword','word,"quoted"',null,'Referral'].map(leadSource=>({leadSource,_count:{_all:1}}))
    ];}},
  };
  const modules={
    'next/server':{NextResponse:class {constructor(body,init){this.body=body;this.status=init.status;this.headers=init.headers;}}},
    '@/lib/tenant':{requireCurrentOrganization:async()=>({id:'tenant-a',timezone:'America/New_York'})},
    '@/lib/authz':{requirePermission:async(org,code)=>{checks.push([org,code]);if(!allowed)throw Error('denied');return {id:'real-actor'};},authzErrorResponse:()=>({status:403})},
    '@/lib/prisma':{prisma:db},
    '@/lib/reportingDates':datesModule.exports,
    '@/lib/audit':{logActivity:async entry=>{audits.push(entry);}},
  };
  const mod={exports:{}};
  new Function('require','exports',source)(name=>{assert.ok(modules[name],name);return modules[name];},mod.exports);
  return {api:mod.exports,checks,queries,audits};
}

test('report CSV neutralizes spreadsheet formulas and preserves commas, quotes and CR/LF as single cells',async()=>{
 const {api,checks,queries,audits}=fixture();
 const result=await api.GET(new Request('https://test.invalid/api/reports/export'));
 assert.equal(result.status,200);
 assert.equal(result.headers['Content-Type'],'text/csv; charset=utf-8');
 assert.deepEqual(checks,[['tenant-a','reports.view']]);
 assert.equal(queries.length,4);
 assert.ok(queries.every(q=>q.organizationId==='tenant-a'));
 assert.equal(result.body,[
  'Metric,Value','Total Orders,1','Total Revenue,50.00','Total Collected,75.00','Outstanding Balance,-25.00',
  '','Orders by Status,Count','completed,1','','Leads by Source,Count',
  "'=1+1,1","' +1,1","'-1,1","'@SUM(1),1","'\tplain,1","\"'\rplain\",1","\"'\nplain\",1",
  '"word\rword",1','"word\nword",1','"word,""quoted""",1',',1','Referral,1'
 ].join('\n'));
 assert.deepEqual(audits.map(a=>[a.organizationId,a.performedBy,a.action]),[['tenant-a','real-actor','Exported reports CSV']]);
});

test('report CSV denies staff without reports.view before reads or audit',async()=>{
 const {api,checks,queries,audits}=fixture(false);
 assert.equal((await api.GET(new Request('https://test.invalid/api/reports/export'))).status,403);
 assert.deepEqual(checks,[['tenant-a','reports.view']]);
 assert.deepEqual(queries,[]);assert.deepEqual(audits,[]);
});

 test('summary CSV applies tenant-local inclusive date range across DST to every order query',async()=>{
 const {api,queries}=fixture();
 const result=await api.GET(new Request('https://test.invalid/api/reports/export?from=2026-03-08&to=2026-03-08'));
 assert.equal(result.status,200);
 const expected={gte:new Date('2026-03-08T05:00:00Z'),lt:new Date('2026-03-09T04:00:00Z')};
 assert.equal(queries.length,4);
 for(const q of queries.slice(0,3)) assert.deepEqual(q,{organizationId:'tenant-a',createdAt:expected});
 assert.deepEqual(queries[3],{organizationId:'tenant-a'});
 });
