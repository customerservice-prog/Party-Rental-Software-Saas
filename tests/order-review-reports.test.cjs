const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
function load(name){const source=fs.readFileSync(path.join(__dirname,'../lib',name+'.ts'),'utf8');const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;const m={exports:{}};new Function('require','module','exports',output)(n=>{assert.equal(n,'./reportingDates');return load('reportingDates');},m,m.exports);return m.exports;}
const {parseOrderReview,orderReviewWhere,orderReviewCsv,orderReviewQuery}=load('orderReviewReports');
const filter=(kind,extra={})=>{const r=parseOrderReview({kind,...extra});assert.equal(r.ok,true);return r.filters;};
test('report filters reject invalid calendar dates, inverted bounds, array parameters and invalid report names',()=>{
 for(const input of [{kind:'unknown'},{kind:['signed','canceled']},{from:'2026-02-30'},{to:'2026-13-01'},{from:'2026-12-06',to:'2026-12-05'},{page:'0'},{page:'1e6'},{page:'9999999'},{from:['2026-12-01']}]){
  assert.equal(parseOrderReview(input).ok,false,JSON.stringify(input));
 }
 assert.equal(parseOrderReview({}).filters.kind,'open-quotes');
});
test('all order reports constrain tenant, booked state, active quote age and tenant-owned contract signatures',()=>{
 const now=new Date('2026-12-06T18:00:00Z'),org='tenant-a',tz='America/New_York';
 const where=(kind,extra={})=>orderReviewWhere(org,tz,filter(kind,extra),now);
 assert.deepEqual(where('open-quotes'),{organizationId:org,status:{in:['quote','incomplete','pending']}});
 assert.deepEqual(where('aged-quotes').AND,[{createdAt:{lte:new Date('2026-11-22T18:00:00Z')}}]);
 assert.deepEqual(where('canceled').status,{in:['canceled','cancelled']});
 assert.deepEqual(where('signed'),{organizationId:org,status:{in:['active','confirmed','completed']},contract:{is:{organizationId:org,signedAt:{not:null}}}});
 assert.deepEqual(where('unsigned').OR,[{contract:{is:null}},{contract:{is:{organizationId:org,signedAt:null}}},{contract:{is:{organizationId:{not:org}}}}]);
 assert.deepEqual(where('signed',{from:'2026-11-01',to:'2026-11-01'}).createdAt,{gte:new Date('2026-11-01T04:00:00Z'),lt:new Date('2026-11-02T05:00:00Z')});
 assert.equal(orderReviewQuery(filter('signed',{from:'2026-11-01',to:'2026-11-01'}),2),'kind=signed&from=2026-11-01&to=2026-11-01&page=2');
});
test('CSV uses literal spreadsheet text and the same local creation date, without exporting private customer or signature fields',()=>{
 const csv=orderReviewCsv([{id:'private-id',orderNumber:'=1+1',status:'quote',eventDate:new Date('2027-01-01T12:00:00Z'),createdAt:new Date('2026-11-02T04:30:00Z'),deliveryType:'value,"quoted"\rline',totalAmount:100,amountPaid:0}], 'America/New_York');
 assert.equal(csv.split('\r\n')[1],'"\'=1+1","quote","2027-01-01","2026-11-01","value,""quoted""\rline",100.00,0.00');
 assert.doesNotMatch(csv,/private-id|Customer|Signature name/);
});
