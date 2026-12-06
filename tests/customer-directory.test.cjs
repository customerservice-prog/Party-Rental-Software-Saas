const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const mod={exports:{}};
new Function('exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib/customerDirectory.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod.exports);
const {customerDirectorySearch,customerDirectoryAmounts,customerCsvCell}=mod.exports;
test('directory and export search require every term, including tenant-scoped order numbers',()=>{
 const filter=customerDirectorySearch('Jane Doe','tenant-a');
 assert.equal(filter.AND.length,2);
 for(const [index,word] of ['Jane','Doe'].entries())assert.deepEqual(filter.AND[index].OR[4],{orders:{some:{organizationId:'tenant-a',orderNumber:{contains:word,mode:'insensitive'}}}});
 assert.deepEqual(customerDirectorySearch('   ','tenant-a'),{});
});
test('unpaid quotes and checkouts are estimates rather than booked balance',()=>{
 const row=(status,totalAmount,amountPaid)=>({status,totalAmount,amountPaid});
 assert.deepEqual(customerDirectoryAmounts([row('confirmed',500,100),row('active',200,0),row('quote',300,0),row('incomplete',150,0),row('pending',50,0),row('cancelled',900,50),row('completed',100,100)]),{totalPaid:200,balance:600,openCart:500});
});

test('customer CSV preserves row boundaries and neutralizes spreadsheet formulas',()=>{
 assert.equal(customerCsvCell('A\rB'),'"A\rB"');
 assert.equal(customerCsvCell('A\nB'),'"A\nB"');
 assert.equal(customerCsvCell('A\r\nB'),'"A\r\nB"');
 assert.equal(customerCsvCell('A,"B"'),'"A,""B"""');
 assert.equal(customerCsvCell('  =1+1'),"'  =1+1");
 assert.equal(customerCsvCell('\t=1+1'),"'\t=1+1");
 assert.equal(customerCsvCell('\r=1+1'),"\"'\r=1+1\"");
 assert.equal(customerCsvCell('+13155550123'),"'+13155550123");
 assert.equal(customerCsvCell(null),'');
 const route=fs.readFileSync(path.join(__dirname,'../app/api/customers/export/route.ts'),'utf8');
 assert.match(route,/customerCsvCell as escapeCsv/);
});
