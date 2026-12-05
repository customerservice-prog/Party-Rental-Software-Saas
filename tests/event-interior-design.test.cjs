const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('event interior design is isolated to the public marketing shell and auth pages',()=>{
 const css=read('app/(marketing)/_components/event-interior.css'),header=read('app/(marketing)/_components/MarketingHeader.tsx');
 assert.match(css,/\.event-interior \.pp-hero/);assert.match(css,/tents-20-x-40-pole-tent\.webp/);
 assert.match(header,/data-public-shell="event-v1"/);
 assert.match(read('app/(marketing)/layout.tsx'),/event-public-shell/);
 for(const route of ['features','pricing','demo','solutions','solutions/bounce-house-rental','solutions/tent-event-rental','solutions/party-supply-rental','contact','buyer-guide','about','security','resources','resources/inventory-calculator','resources/deposit-calculator','resources/deposits-and-coupons']) assert.match(read('app/(marketing)/'+route+'/page.tsx'),/data-interior-design="event-v1"/,route);
 assert.match(read('app/signup/page.tsx'),/data-interior-design="event-v1"/);assert.match(read('app/login/page.tsx'),/data-interior-design="event-v1"/);
 assert.doesNotMatch(read('app/dashboard/layout.tsx'),/event-interior\.css|event-public-shell/);
});
test('new public layouts retain the real interactive components and approved contact data',()=>{
 assert.match(read('app/(marketing)/features/page.tsx'),/<ProductTour compact\/>/);
 assert.match(read('app/(marketing)/demo/page.tsx'),/<ProductTour\/>/);
 assert.match(read('app/(marketing)/pricing/page.tsx'),/<PricingCards\/>/);
 assert.match(read('app/(marketing)/buyer-guide/page.tsx'),/<CustomerBookingDemo\/>/);
 assert.match(read('app/(marketing)/contact/page.tsx'),/<ContactForm key=\{initialTopic\}/);
 assert.match(read('lib/publicContact.ts'),/hello@partyrentalcrm\.com/);
 assert.match(read('app/(marketing)/_components/MarketingHomePage.tsx'),/data-public-design="event-showcase-v4"/);
 for(const file of ['tents-20-x-40-pole-tent.webp','tables-60-round-table.webp','chairs-gold-chiavari-chair.webp'])assert.ok(fs.existsSync(path.join(root,'public/catalog-media',file)));
});
