const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..');function load(p){const mod={exports:{}};new Function('exports','require',ts.transpileModule(fs.readFileSync(path.join(root,p),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod.exports,name=>name==='./plans'?load('lib/plans.ts'):require(name));return mod.exports}
const {recommendPlan,sampleQuote,normalizeSampleCart,EMPTY_SAMPLE_CART}=load('lib/buyerGuide.ts');
test('buyer plan recommendation respects standard seat and location limits',()=>{const base={officeUsers:1,crewUsers:0,locations:1,advancedOperations:false};assert.equal(recommendPlan(base).code,'starter');assert.equal(recommendPlan({...base,advancedOperations:true}).code,'growth');assert.equal(recommendPlan({...base,officeUsers:4}).code,'pro');assert.equal(recommendPlan({...base,locations:2}).code,'enterprise');assert.equal(recommendPlan({...base,officeUsers:0}),null);assert.equal(recommendPlan({...base,crewUsers:-1}),null)});
test('sample cart clamps to fictional stock and computes whole-cent totals',()=>{const quote=sampleQuote({...EMPTY_SAMPLE_CART,tent:1},'saturday',true);assert.equal(quote.totalCents,47500);assert.equal(quote.depositCents,11875);assert.equal(quote.balanceCents,35625);assert.equal(sampleQuote(EMPTY_SAMPLE_CART,'saturday',true).totalCents,0);assert.equal(normalizeSampleCart({...EMPTY_SAMPLE_CART,tent:2,bounce:1},'saturday').tent,1);assert.equal(normalizeSampleCart({...EMPTY_SAMPLE_CART,bounce:1},'saturday').bounce,0);assert.equal(sampleQuote({...EMPTY_SAMPLE_CART,chairs:3},'sunday',false).totalCents,750)});
test('buyer demo is browser-only and platform contact does not replace tenant branding',()=>{const read=p=>fs.readFileSync(path.join(root,p),'utf8');assert.doesNotMatch(read('app/(marketing)/_components/CustomerBookingDemo.tsx'),/fetch\(|\/api\/checkout|localStorage/);assert.match(read('lib/publicContact.ts'),/hello@partyrentalcrm.com/);assert.match(read('lib/publicContact.ts'),/tel:\+13158841498/);assert.match(read('app/(marketing)/_components/ContactWidget.tsx'),/<ContactForm initialTopic="sales"/);assert.doesNotMatch(read('app/StorefrontNav.tsx'),/PUBLIC_CONTACT|ContactWidget/);assert.ok(fs.existsSync(path.join(root,'app/icon.svg')));});

test('CRM contact stays on its own domain and does not advertise RentSketch',()=>{const source=fs.readFileSync(path.join(root,'lib/publicContact.ts'),'utf8');assert.match(source,/hello@partyrentalcrm\.com/);assert.doesNotMatch(source,/rentsketch\.com/i);assert.match(source,/mailto:`mailto:\$\{email\}`/);});

test('floating support stays on all platform public pages including Contact and login',()=>{
 const read=p=>fs.readFileSync(path.join(root,p),'utf8');
 const widget=read('app/(marketing)/_components/ContactWidget.tsx');
 assert.match(widget,/data-contact-widget="sitewide-v2"/);
 assert.doesNotMatch(widget,/if\s*\(\s*path\s*===\s*"\/contact"\s*\)\s*return\s+null/);
 for(const p of ['app/(marketing)/_components/MarketingHeader.tsx','app/signup/page.tsx','app/login/page.tsx'])assert.match(read(p),/<ContactWidget\/>/);
 assert.match(read('app/(marketing)/contact/page.tsx'),/href=\{contact.tel\}[^>]*data-direct-phone="true"/);
 assert.match(read('app/(marketing)/contact/page.tsx'),/<strong>\{contact.phone\}<\/strong>/);
 assert.doesNotMatch(read('app/StorefrontNav.tsx'),/PUBLIC_CONTACT|ContactWidget/);
});
