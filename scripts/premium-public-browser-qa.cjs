const assert=require('node:assert/strict'),fs=require('node:fs'),{randomUUID}=require('node:crypto'),{PrismaClient}=require('@prisma/client'),{chromium}=require('playwright');
if(process.env.CI!=='true'||process.env.DATABASE_URL!=='postgresql://test:test@localhost:5432/test'||process.env.NEXTAUTH_URL!=='http://localhost:3000')throw Error('Refusing public form QA outside disposable localhost CI.');
const db=new PrismaClient(),base='http://localhost:3000',out='test-results/premium-public';
const pages=[['/','home'],['/features','features'],['/pricing','pricing'],['/solutions','industries'],['/solutions/bounce-house-rental','inflatables'],['/solutions/tent-event-rental','tents'],['/solutions/party-supply-rental','furniture'],['/demo','tour'],['/contact','contact'],['/about','about'],['/security','security'],['/resources','resources'],['/buyer-guide','buyer-guide']];
const errors=[];

async function assertHeaderInFlow(page,label){
 const geometry=await page.evaluate(()=>{
  const header=document.querySelector('header.crm-public-header');
  const main=document.querySelector('main');
  if(!header||!main)return null;
  const h=header.getBoundingClientRect(),m=main.getBoundingClientRect();
  return {position:getComputedStyle(header).position,top:h.top+scrollY,bottom:h.bottom,mainTop:m.top,height:h.height};
 });
 assert.ok(geometry,label+': marketing shell missing');
 assert.equal(geometry.position,'relative',label+': header must scroll with the document');
 assert.ok(Math.abs(geometry.top)<=1&&geometry.height>0,label+': header is not at the top of the document');
 assert.ok(geometry.bottom<=geometry.mainTop+1,label+': header overlaps main content');
}
async function assertTourClear(page,width,label){
 const tour=page.locator('#product-tour');
 await tour.waitFor({state:'visible'});
 await tour.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
 await page.waitForFunction(()=>{
  const header=document.querySelector('header.crm-public-header'),tour=document.querySelector('#product-tour');
  return !!header&&!!tour&&scrollY>0&&header.getBoundingClientRect().bottom<=tour.getBoundingClientRect().top+1;
 });
 const g=await page.evaluate(()=>{
  const header=document.querySelector('header.crm-public-header').getBoundingClientRect();
  const tour=document.querySelector('#product-tour').getBoundingClientRect();
  return {headerBottom:header.bottom,tourTop:tour.top,headerDocumentTop:header.top+scrollY};
 });
 assert.ok(Math.abs(g.headerDocumentTop)<=1,label+': header followed scrolling instead of remaining above the content');
 assert.ok(g.tourTop>=-1&&g.tourTop<=28,label+': the tour did not align to its anchor');
 assert.ok(g.headerBottom<=g.tourTop+1,label+': header covers product tour');
 const control=tour.locator('.tour-playback button').first();
 await control.scrollIntoViewIfNeeded();
 assert.equal(await control.evaluate(el=>{const r=el.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const hit=document.elementFromPoint(x,y);return !!hit&&el.contains(hit);}),true,label+': playback is obstructed');
 await control.click();
 await tour.getByRole('button',{name:'Pause product tour'}).waitFor();
 await tour.getByRole('button',{name:'Pause product tour'}).click();
 await tour.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
 await page.screenshot({path:out+'/'+width+'-'+label+'-scrolled.png',animations:'disabled'});
}

async function main(){
 fs.mkdirSync(out,{recursive:true});const browser=await chromium.launch({headless:true});
 try{
  for(const width of [1440,1280,1024,768,390,360]){
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'}),page=await context.newPage();
   page.on('pageerror',e=>errors.push(width+'px '+e.message));
   page.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=500)errors.push(width+'px HTTP '+r.status()+' '+r.url())});
   for(const [route,label] of pages){
    const response=await page.goto(base+route,{waitUntil:'networkidle'});assert.equal(response.status(),200,route);
    await page.locator('.premium-public h1').waitFor();
    if(route!=='/'){await page.locator('[data-interior-design="event-v1"]').waitFor();const hero=await page.locator('.event-interior .pp-hero').evaluate(el=>getComputedStyle(el).backgroundImage);assert.ok(hero.includes('tents-20-x-40-pole-tent.webp'),route+' missing event hero background');}
    assert.equal(await page.locator('h1').count(),1,route+' h1 count');
    await assertHeaderInFlow(page,width+'px '+route);
    const floatingContact=page.getByRole('button',{name:'Contact Party Rental CRM',exact:true});await floatingContact.waitFor();assert.equal(await floatingContact.count(),1,route+' widget count');assert.equal(await floatingContact.evaluate(el=>getComputedStyle(el).position),'fixed',route+' widget position');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px overflow on '+route);
    if(width!==360&&width!==1280)await page.screenshot({path:out+'/'+width+'-'+label+'.png',fullPage:true,animations:'disabled'});
   }
   for(const route of ["/signup","/login","/resources/deposits-and-coupons","/resources/driver-dispatch-planning","/resources/inventory-condition-tracking","/resources/online-booking-availability","/resources/order-status-tracking","/resources/payments-and-balances","/resources/reports-and-analytics","/resources/scheduling-and-calendar","/resources/staff-roles-and-permissions","/resources/task-management-and-communication","/resources/deposit-calculator","/resources/inventory-calculator"]){const response=await page.goto(base+route,{waitUntil:'domcontentloaded'});assert.equal(response.status(),200,route);await page.locator('[data-interior-design="event-v1"]').waitFor();await page.locator('[data-contact-widget="sitewide-v2"]').waitFor();assert.equal(await page.locator('[data-contact-widget="sitewide-v2"]').count(),1,route+' widget count');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px overflow on '+route);}
   await page.goto(base+'/');await page.locator('[data-public-design="event-showcase-v4"]').waitFor();
   const logo=page.locator('.crm-public-logo[data-brand-size="large-v3"] img');await logo.waitFor();await page.waitForFunction(()=>{const img=document.querySelector('.crm-public-logo img');return img&&img.complete&&img.naturalWidth>0});const logoBox=await logo.boundingBox();assert.ok(logoBox&&logoBox.height>=(width>=1440?118:width>=1200?108:width>=640?96:83),'Header logo height too small');assert.ok(logoBox.width>=(width>=1440?420:width>=1200?380:width>=640?330:240),'Header logo width too small');
   const atmosphere=await page.evaluate(()=>getComputedStyle(document.querySelector('.event-atmosphere')).backgroundImage);assert.ok(atmosphere.includes('tents-20-x-40-pole-tent.webp'),'Event hero backdrop missing');
   const backdrop=await context.request.get(base+'/catalog-media/tents-20-x-40-pole-tent.webp');assert.equal(backdrop.status(),200);
   const primary=page.locator('.pp-home-copy a[href="/signup"]');assert.ok(await primary.isVisible());
   const box=await primary.boundingBox();assert.ok(box&&box.y+box.height<=900,'Homepage primary action is below the first screen');
   const tour=page.getByRole('navigation',{name:'Explore product chapters'});await tour.getByRole('button',{name:'Inventory',exact:true}).click();await page.getByRole('heading',{name:'Organize what you rent'}).waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Tour chapter causes overflow');
   await assertTourClear(page,width,'home-tour');
   const widget=page.getByRole('button',{name:'Contact Party Rental CRM',exact:true});await widget.click();const dialog=page.getByRole('dialog',{name:'How can we help?'});await dialog.waitFor();assert.equal(await dialog.locator('a[href="tel:+13158841498"]').count(),1);assert.equal(await dialog.locator('a[href="mailto:hello@partyrentalcrm.com"]').count(),1);await dialog.getByRole('button',{name:'Close contact widget'}).click();assert.equal(await dialog.isVisible(),false);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Contact controls overflow');
   await page.goto(base+'/demo');await page.locator('a[href="#product-tour"]').click();await assertTourClear(page,width,'dedicated-tour');
   await page.goto(base+'/buyer-guide');const result=page.getByTestId('buyer-plan-result');await result.getByRole('heading',{name:'Starter',exact:true}).waitFor();await page.getByRole('spinbutton',{name:'Office logins',exact:true}).fill('4');await result.getByRole('heading',{name:'Pro',exact:true}).waitFor();await page.getByRole('spinbutton',{name:'Business locations',exact:true}).fill('2');await result.getByRole('heading',{name:'Enterprise',exact:true}).waitFor();await page.getByRole('button',{name:'Add 20 × 40 event tent',exact:true}).click();assert.equal(await page.getByTestId('sample-total').innerText(),'$475.00');assert.equal(await page.getByTestId('sample-deposit').innerText(),'$118.75');assert.ok(await page.getByRole('button',{name:'Add Castle bounce house',exact:true}).isDisabled());await page.getByRole('button',{name:'Preview office order',exact:true}).click();await page.getByTestId('sample-office-preview').waitFor();await page.getByRole('button',{name:'Reset demo',exact:true}).click();assert.equal(await page.getByTestId('sample-total').innerText(),'$0.00');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Buyer guide overflow');
   await page.goto(base+'/pricing');await page.getByRole('button',{name:/Yearly/}).click();await page.waitForFunction(()=>document.querySelector('.pp-pricing-cards .pp-price strong')?.textContent==='$39');
   assert.deepEqual(await page.locator('.pp-pricing-cards .pp-price strong').allTextContents(),['$39','$79','$159']);
   await page.getByRole('button',{name:'Monthly',exact:true}).click();assert.deepEqual(await page.locator('.pp-pricing-cards .pp-price strong').allTextContents(),['$49','$99','$199']);
   await page.goto(base+'/contact?topic=enterprise');assert.equal(await page.locator('#contact-form select[name=topic]').inputValue(),'enterprise');
   const direct=page.locator('main [data-direct-phone="true"]');assert.equal(await direct.getAttribute('href'),'tel:+13158841498');assert.ok((await direct.innerText()).includes('(315) 884-1498'));assert.ok(await page.locator('.event-contact-direct a[href="mailto:hello@partyrentalcrm.com"]').isVisible());
   const contactWidget=page.getByRole('button',{name:'Contact Party Rental CRM',exact:true});await contactWidget.click();const contactPopup=page.getByRole('dialog',{name:'How can we help?'});await contactPopup.waitFor();assert.equal(await contactPopup.locator('a[href="tel:+13158841498"]').count(),1);await contactPopup.getByRole('button',{name:'Close contact widget'}).click();assert.equal(await contactPopup.isVisible(),false);assert.ok(await contactWidget.isVisible());
   if(width<1200){await page.getByRole('button',{name:'Open menu',exact:true}).click();await page.getByRole('navigation',{name:'Mobile navigation',exact:true}).getByRole('link',{name:'Contact',exact:true}).click();await page.waitForURL('**/contact');assert.equal(await page.getByRole('button',{name:'Open menu',exact:true}).getAttribute('aria-expanded'),'false')}
   await context.close();
  }
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),page=await ctx.newPage();
  const favicon=await ctx.request.get(base+'/icon.svg');assert.equal(favicon.status(),200);assert.match(await favicon.text(),/<svg/);
  await page.goto(base+'/');await page.getByRole('button',{name:'Contact Party Rental CRM',exact:true}).click();const contactDialog=page.getByRole('dialog',{name:'How can we help?'});await contactDialog.locator('input[name=name]').fill('CI Widget Inquiry');await contactDialog.locator('input[name=email]').fill('widget-fixture@example.invalid');await contactDialog.locator('textarea[name=message]').fill('Isolated CI test from the contact widget.');await contactDialog.getByRole('button',{name:'Send inquiry',exact:true}).click();await contactDialog.getByRole('heading',{name:"We've received your inquiry."}).waitFor();assert.equal(await db.platformContactInquiry.count({where:{email:'widget-fixture@example.invalid'}}),1);await contactDialog.getByRole('button',{name:'Close contact widget'}).click();
  await page.goto(base+'/contact?topic=migration');await page.locator('input[name=name]').fill('CI Inquiry Fixture');await page.locator('input[name=business]').fill('CI Example Rentals');await page.locator('input[name=email]').fill('contact-fixture@example.invalid');await page.locator('textarea[name=message]').fill('Isolated test inquiry about moving inventory to the rental CRM.');
  await page.getByRole('button',{name:'Send inquiry',exact:true}).click();await page.getByRole('heading',{name:"We've received your inquiry."}).waitFor();
  const row=await db.platformContactInquiry.findFirst({where:{email:'contact-fixture@example.invalid'}});
  assert.ok(row);assert.equal(row.topic,'migration');assert.equal(row.status,'new');
  assert.equal(await db.platformContactInquiry.count({where:{email:row.email}}),1);
  const original={requestId:row.id,name:row.name,business:row.business||'',email:row.email,topic:row.topic,message:row.message,website:''};
  const send=data=>ctx.request.post(base+'/api/contact',{data});
  const retry=await send(original);assert.equal(retry.status(),201);assert.equal(await db.platformContactInquiry.count({where:{email:row.email}}),1);
  assert.equal((await send({...original,message:'Changed message after submission.'})).status(),409);
  assert.equal((await send({...original,requestId:randomUUID(),website:'bot'})).status(),400);
  assert.equal((await send({...original,requestId:randomUUID(),email:'not-an-email'})).status(),400);
  assert.equal((await ctx.request.post(base+'/t/ci-demo-1/api/contact',{data:{...original,requestId:randomUUID()}})).status(),403);
  assert.equal((await ctx.request.post(base+'/api/contact',{headers:{Origin:'https://untrusted.example'},data:{...original,requestId:randomUUID()}})).status(),403);
  for(let i=0;i<2;i++)assert.equal((await send({...original,requestId:randomUUID(),message:'Additional fixture inquiry '+i})).status(),201);
  assert.equal((await send({...original,requestId:randomUUID()})).status(),429);
  const privateResponse=await ctx.request.get(base+'/api/admin/contact-inquiries',{maxRedirects:0});assert.ok([302,303,307,308,401,403].includes(privateResponse.status()));assert.ok(!(await privateResponse.text()).includes(row.email));
  await page.goto(base+'/platform-login');await page.getByPlaceholder('Platform admin username').fill(process.env.PLATFORM_ADMIN_USERNAME);await page.locator('input[type=password]').fill(process.env.PLATFORM_ADMIN_PASSWORD);await page.getByRole('button',{name:'Enter Platform Control Center'}).click();await page.waitForURL('**/admin',{timeout:30000});
  const inbox=await ctx.request.get(base+'/api/admin/contact-inquiries');assert.equal(inbox.status(),200);assert.ok((await inbox.json()).rows.some(r=>r.id===row.id));
  const update=await ctx.request.patch(base+'/api/admin/contact-inquiries',{data:{id:row.id,status:'reviewing',revision:row.updatedAt.toISOString()}});assert.equal(update.status(),200,await update.text());
  assert.equal((await db.platformContactInquiry.findUnique({where:{id:row.id}})).status,'reviewing');
  await page.goto(base+'/admin/communications/inquiries');await page.getByRole('heading',{name:'Website inquiries'}).waitFor();await page.getByText('contact-fixture@example.invalid',{exact:true}).first().waitFor();
  await page.screenshot({path:out+'/390-inquiry-inbox.png',fullPage:true,animations:'disabled'});
  await ctx.close();
  assert.deepEqual(errors,[]);
  console.log('Premium public website: 12 pages at 4 widths; plan toggle, contact form, duplicate protection, rate limits, tenant scope and private administrator inbox verified.');
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
