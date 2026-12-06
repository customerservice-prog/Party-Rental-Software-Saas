const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),mod={exports:{}};
new Function('exports',ts.transpileModule(read('lib/tenantAnalytics.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod.exports);
const {bookedBalance,ledgerTotals,percentageChange,deliveryZip,rankRentalLines,csvSummary}=mod.exports;
test('tenant analytics keeps gross receipts, refunds and recorded tips separate',()=>{
 assert.deepEqual(ledgerTotals([{type:'payment',amount:125,tip:10},{type:'refund',amount:50,tip:0},{type:'other',amount:900,tip:0}]),{receipts:125,refunds:50,net:75,tips:10,payments:1,tippedPayments:1});
 assert.equal(bookedBalance([{totalAmount:100,amountPaid:110},{totalAmount:300,amountPaid:100}]),200);
 assert.equal(percentageChange(100,0),null);assert.equal(percentageChange(120,100),20);
 assert.equal(deliveryZip('123 Test St, Testville, NY 13201-1234'),'13201');assert.equal(deliveryZip('No confirmed ZIP'),null);
 assert.deepEqual(rankRentalLines([{itemId:'a',price:5,quantity:4,item:{name:'Chair'}},{itemId:'a',price:6,quantity:2,item:{name:'Chair'}}]),[{id:'a',name:'Chair',units:6,amount:32}]);
 assert.equal(csvSummary([{label:'Orders',value:2}]),'Metric,Value\r\n"Orders","2"');
});
test('analytics remains tenant authorized and uses real payment and order rows',()=>{const s=read('app/dashboard/analytics/page.tsx');assert.match(s,/requirePermission\(organization.id,"reports.view"\)/);assert.match(s,/status:\{in:bookedStatuses\}/);assert.match(s,/organizationId:orgId,createdAt:period/);assert.match(s,/ledgerTotals\(ledger\)/);assert.match(s,/AnalyticsTrend data=\{chart\}/);assert.match(s,/Visitor tracking is not connected/);});
