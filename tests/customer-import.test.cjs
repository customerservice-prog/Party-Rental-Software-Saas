const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),mod={exports:{}};
new Function('exports',ts.transpileModule(read('lib/customerImport.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod.exports);
const {buildImportPlan,parseCustomerCsv}=mod.exports;
test('customer CSV preserves quoted values and leading zeros, skips duplicate and invalid records',()=>{
 const csv='\uFEFFFirst Name,Last Name,Email,Address,Zip Code\r\n"Anne, Marie",Jones,Anne@example.com,"12 Main St, Apt 2",00501\r\nOther,Person,ANNE@example.com,,\r\nOld,Customer,old@example.com,,\r\nBad,,invalid,,\r\n';
 const p=buildImportPlan(csv,[' OLD@example.com ']);assert.equal(p.ready,1);assert.equal(p.duplicates,2);assert.equal(p.invalid,1);assert.equal(p.rows[0].customer.firstName,'Anne, Marie');assert.equal(p.rows[0].customer.zip,'00501');
});
test('customer CSV rejects malformed quotes, duplicate headers, missing columns and excess rows',()=>{
 assert.throws(()=>parseCustomerCsv('First Name,Last Name,Email\n"broken'),/Unclosed/);
 assert.throws(()=>buildImportPlan('First Name,Last Name,Email,Email Address\nA,B,a@b.com,a@b.com',[]),/Duplicate column/);
 assert.throws(()=>buildImportPlan('First Name,Email\nA,a@b.com',[]),/Required columns/);
 assert.throws(()=>buildImportPlan('First Name,Last Name,Email\n'+Array.from({length:501},(_,i)=>'A,B,a'+i+'@example.com').join('\n'),[]),/at most 500/);
});
test('customer import requires owner approval and tenant scope with atomic writes',()=>{const route=read('app/api/customers/import/route.ts');assert.match(route,/requireOwnerSession\(org.id\)/);assert.match(route,/"organizationId"=\$\{organizationId\}/);assert.match(route,/token!==digest\(org.id,actor.id,csv,plan\)/);assert.match(route,/TransactionIsolationLevel.Serializable/);assert.match(route,/organizationId:org.id,leadSource:"imported"/);assert.doesNotMatch(route,/marketingConsent\.(?:create|upsert)|sendEmailViaResend|stripe\.|order\.create/);});
