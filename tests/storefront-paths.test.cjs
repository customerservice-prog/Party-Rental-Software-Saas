const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..');const source=fs.readFileSync(path.join(root,'lib/storefrontPaths.ts'),'utf8');const mod={exports:{}};new Function('exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(mod.exports);
const {storefrontHref,storefrontBaseForHost,publicPathBaseFromLocation}=mod.exports;
test('tenant links keep explicit company scope and custom domains remain unchanged',()=>{
 assert.equal(storefrontBaseForHost('alpha','localhost:3000','localhost:3000'),'/t/alpha');
 assert.equal(storefrontBaseForHost('alpha','alpha.example.com','example.com'),'');
 for(const href of ['/book','/cart','/checkout?cart=1','/api/availability?itemId=abc','/order-status'])assert.equal(storefrontHref('/t/alpha',href),'/t/alpha'+href);
 assert.equal(storefrontHref('/t/alpha','/'),'/t/alpha');
 assert.equal(storefrontHref('/t/alpha','/t/alpha/book'),'/t/alpha/book');
 assert.equal(storefrontHref('/t/alpha','https://example.com'), 'https://example.com');
 assert.equal(publicPathBaseFromLocation('/t/bravo/order-status'),'/t/bravo');
 assert.equal(publicPathBaseFromLocation('/order-status'),'');
});
test('public checkout client scopes API and success navigation',()=>{
 const read=p=>fs.readFileSync(path.join(root,p),'utf8');
 const checkout=read('app/checkout/CheckoutClient.tsx');
 assert.match(checkout,/fetch\(storefrontHref\(basePath,/);
 assert.match(checkout,/router\.push\(storefrontHref\(basePath,/);
 assert.match(read('app/StorefrontNav.tsx'),/storefrontHref\(basePath,/);
 assert.match(read('app/api/checkout/route.ts'),/callbackBase/);
});
