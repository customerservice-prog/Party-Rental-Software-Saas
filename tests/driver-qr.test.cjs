const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),crypto=require('node:crypto');
const mod={exports:{}};new Function('exports',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib/driverQr.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod.exports);
test('driver login QR matches independently generated version 6-L byte-mode mask-0 reference',()=>{
 const m=mod.exports.driverQrMatrix('https://example.com/driver/login?business=test-tenant');
 assert.equal(m.length,41);assert.ok(m.every(row=>row.length===41));
 assert.equal(crypto.createHash('sha256').update(m.flat().map(v=>v?'1':'0').join('')).digest('hex'),'aea75d27737b03fe9140f931df2d7dc00248336b48d66a2ea2bb6dcd20ffa9a1');
 assert.equal(mod.exports.driverQrMatrix('x'.repeat(135)),null);
});
