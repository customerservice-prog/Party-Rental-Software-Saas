const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),mod={exports:{}};
new Function('exports',ts.transpileModule(read('lib/reportingDates.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod.exports);
const {reportingDayStart,nextReportDay,reportingDayRange,reportingDateKey}=mod.exports;
test('tenant-local report boundaries account for DST and non-hour offsets',()=>{
 const start=(key,tz)=>reportingDayStart(key,tz).toISOString();
 assert.equal(start('2026-12-01','America/New_York'),'2026-12-01T05:00:00.000Z');
 assert.equal(start('2026-07-01','America/New_York'),'2026-07-01T04:00:00.000Z');
 assert.equal(start('2026-03-08','America/New_York'),'2026-03-08T05:00:00.000Z');
 assert.equal(start('2026-03-09','America/New_York'),'2026-03-09T04:00:00.000Z');
 assert.equal(start('2026-11-01','America/New_York'),'2026-11-01T04:00:00.000Z');
 assert.equal(start('2026-11-02','America/New_York'),'2026-11-02T05:00:00.000Z');
 assert.equal(start('2026-12-01','Asia/Kathmandu'),'2026-11-30T18:15:00.000Z');
 assert.equal(start('2026-12-01','invalid-zone'),'2026-12-01T00:00:00.000Z');
 assert.equal(nextReportDay('2026-12-31'),'2027-01-01');
 assert.equal(nextReportDay('2028-02-28'),'2028-02-29');
 assert.equal(nextReportDay('2026-02-30'),null);
 assert.equal(reportingDayStart('2026-02-30','UTC'),null);
});
test('report routes retain authorization and distinguish booked receivables from actual ledger receipts',()=>{
 const home=read('app/dashboard/reports/page.tsx'),detail=read('app/dashboard/reports/overview/page.tsx');
 assert.match(home,/requirePermission\(organization.id,"reports.view"\)/);
 assert.match(home,/bookedStatuses=\["active","confirmed","completed"\]/);
 assert.match(home,/row.type==="refund"\?-1:1/);
 assert.match(home,/canCustomers\?/);
 assert.match(home,/canOrders\?/);
 assert.match(home,/tenantToolVisible\(report.href,access\)/);
 assert.match(detail,/requirePermission\(organization.id, "reports.view"\)/);
 assert.match(detail,/dateFilter.lt=toDate/);
 assert.match(detail,/receivables.reduce\(\(sum,row\)=>sum\+row.balance,0\)/);
 assert.match(detail,/ledgerNet=paymentMethodAgg.reduce/);
 assert.match(detail,/id="receivables"/);
});

test('customer date range includes the complete tenant-local day in directory and export',()=>{
 const r=reportingDayRange('2026-03-08','2026-03-08','America/New_York');
 assert.equal(r.gte.toISOString(),'2026-03-08T05:00:00.000Z');
 assert.equal(r.lt.toISOString(),'2026-03-09T04:00:00.000Z');
 assert.equal(+r.lt-+r.gte,23*3600000);
 const fall=reportingDayRange('2026-11-01','2026-11-01','America/New_York');
 assert.equal(+fall.lt-+fall.gte,25*3600000);
 assert.deepEqual(reportingDayRange('2026-02-30','bad','UTC'),{});
 assert.deepEqual(reportingDayRange(null,'2026-12-31','UTC'),{lt:new Date('2027-01-01T00:00:00Z')});
 assert.deepEqual(reportingDayRange('2026-12-01',null,'Asia/Kathmandu'),{gte:new Date('2026-11-30T18:15:00Z')});
 const page=read('app/dashboard/customers/page.tsx'),csv=read('app/api/customers/export/route.ts');
 assert.match(page,/reportingDayRange\(from,to,org\.timezone/);
 assert.match(csv,/reportingDayRange\(fromParam, toParam, organization\.timezone/);
 assert.match(csv,/requireOwnerSession\(organization.id\)/);
 assert.match(csv,/orders: \{ where: \{ organizationId: organization.id \} \}/);
});

test('exported joined dates use the same tenant-local calendar as date filters',()=>{
 assert.equal(reportingDateKey(new Date('2026-12-02T02:00:00Z'),'America/New_York'),'2026-12-01');
 assert.equal(reportingDateKey(new Date('2026-11-30T20:00:00Z'),'Asia/Kathmandu'),'2026-12-01');
 assert.equal(reportingDateKey(new Date('2026-12-02T02:00:00Z'),'invalid-zone'),'2026-12-02');
 const csv=read('app/api/customers/export/route.ts');
 assert.match(csv,/reportingDateKey\(c\.createdAt, organization\.timezone/);
});

test('report month grouping follows tenant timezone and clear drops both date parameters',()=>{
 assert.equal(reportingDateKey(new Date('2026-12-01T02:00:00Z'),'America/New_York').slice(0,7),'2026-11');
 assert.equal(reportingDateKey(new Date('2026-11-30T20:00:00Z'),'Asia/Kathmandu').slice(0,7),'2026-12');
 const detail=read('app/dashboard/reports/overview/page.tsx');
 assert.match(detail,/reportingDateKey\(o\.createdAt, organization\.timezone\)\.slice\(0,7\)/);
 assert.doesNotMatch(detail,/href=\{tabHref\(activeTab\)\}/);
 assert.ok(detail.includes('href={`/dashboard/reports/overview?tab=${encodeURIComponent(activeTab)}`}'));
});
