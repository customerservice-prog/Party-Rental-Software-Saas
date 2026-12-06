const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client'),bcrypt=require('bcryptjs'),{chromium}=require('playwright');
if(process.env.CI!=='true'||process.env.DATABASE_URL!=='postgresql://test:test@localhost:5432/test'||process.env.NEXTAUTH_URL!=='http://localhost:3000'||process.env.STRIPE_SECRET_KEY)throw Error('Order review QA requires isolated localhost CI without provider credentials.');
const db=new PrismaClient(),base='http://localhost:3000',password='isolated-order-review-fixture';
async function main(){
 const browser=await chromium.launch({headless:true});
 try{
  const hash=await bcrypt.hash(password,10),orgs={};
  for(const suffix of ['alpha','bravo']){
   const org=await db.organization.create({data:{name:'CI Order Review '+suffix,slug:'ci-order-review-'+suffix,status:'active',planTier:'growth',timezone:'America/New_York',autoConfirmationEnabled:false,autoReminderEnabled:false,autoBalanceReminderEnabled:false,users:{create:{name:'Owner',username:'owner',password:hash,role:'owner'}}}});
   const customer=await db.customer.create({data:{organizationId:org.id,firstName:'Private fixture',lastName:suffix,email:'order-review-'+suffix+'@example.invalid'}});
   orgs[suffix]={org,customer};
  }
  const {org,customer}=orgs.alpha,now=new Date(),eventDate=new Date(now.getTime()+45*86400000);
  async function make(target,number,status,extra={}){return db.order.create({data:{organizationId:target.org.id,customerId:target.customer.id,orderNumber:number,status,eventDate,totalAmount:100,amountPaid:0,...extra}});}
  const old=await make(orgs.alpha,'CI-REVIEW-OLD','quote',{createdAt:new Date(+now-15*86400000)});
  await make(orgs.alpha,'CI-REVIEW-FRESH','pending');
  await make(orgs.alpha,'CI-REVIEW-CANCELED','canceled');
  await make(orgs.alpha,'CI-REVIEW-CANCELLED','cancelled');
  const signed=await make(orgs.alpha,'CI-REVIEW-SIGNED','confirmed',{createdAt:new Date('2026-11-02T04:30:00Z')});
  const unsigned=await make(orgs.alpha,'CI-REVIEW-UNSIGNED','active');
  const noContract=await make(orgs.alpha,'CI-REVIEW-MISSING','completed');
  await db.contract.create({data:{organizationId:org.id,orderId:signed.id,signedAt:now,signatureName:'Private fixture signer'}});
  await db.contract.create({data:{organizationId:org.id,orderId:unsigned.id}});
  const foreign=await make(orgs.bravo,'CI-REVIEW-FOREIGN','confirmed');
  await db.contract.create({data:{organizationId:orgs.bravo.org.id,orderId:foreign.id,signedAt:now,signatureName:'Foreign signer'}});
  for(const [slug,permissions] of [['reports-only',['reports.view']],['report-reader',['reports.view','orders.view']]]){
   const role=await db.tenantRole.create({data:{organizationId:org.id,name:slug,slug,permissions}});
   await db.user.create({data:{organizationId:org.id,name:slug,username:slug,role:'staff',password:hash,tenantRoleId:role.id}});
  }
  async function login(ctx,user,slug=org.slug){const page=await ctx.newPage();await page.goto(base+'/login?business='+slug);await page.locator('input[autocomplete=username]').fill(user);await page.locator('input[type=password]').fill(password);await page.getByRole('button',{name:'Sign in to my business'}).click();await page.waitForURL('**/dashboard');return page;}
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),page=await login(ctx,'owner'),url=base+'/dashboard/reports/order-review',api=base+'/api/reports/order-review/export';
  await page.goto(base+'/dashboard/reports');await page.getByRole('link',{name:/Quotes & Incomplete Orders/}).first().click();await page.waitForURL('**/reports/order-review?kind=open-quotes');
  const expected=[['open-quotes',['CI-REVIEW-OLD','CI-REVIEW-FRESH']],['aged-quotes',['CI-REVIEW-OLD']],['canceled',['CI-REVIEW-CANCELED','CI-REVIEW-CANCELLED']],['signed',['CI-REVIEW-SIGNED']],['unsigned',['CI-REVIEW-UNSIGNED','CI-REVIEW-MISSING']]];
  for(const [kind,numbers] of expected){
   await page.goto(url+'?kind='+kind);await page.getByRole('heading',{name:'Order Review Reports'}).waitFor();assert.equal(await page.getByTestId('order-review-count').innerText(),numbers.length+' '+(numbers.length===1?'order':'orders'));
   const links=await page.locator('tbody a').allTextContents();assert.deepEqual(links.sort(),numbers.sort());
   const exported=await ctx.request.get(api+'?kind='+kind);assert.equal(exported.status(),200,await exported.text());assert.equal(exported.headers()['cache-control'],'private, no-store');
   const csv=await exported.text();for(const number of numbers)assert.ok(csv.includes(number));assert.equal(csv.includes('CI-REVIEW-FOREIGN'),false);assert.equal(csv.includes('Private fixture'),false);
  }
  await page.goto(url+'?kind=signed&from=2026-11-01&to=2026-11-01');assert.equal(await page.getByTestId('order-review-count').innerText(),'1 order');
  const local=await ctx.request.get(api+'?kind=signed&from=2026-11-01&to=2026-11-01');assert.equal(local.status(),200);assert.ok((await local.text()).includes('"2026-11-01"'));
  assert.equal((await ctx.request.get(api+'?kind=signed&from=2026-02-30')).status(),400);
  assert.equal((await ctx.request.get(api+'?kind=signed&kind=canceled')).status(),400);
  const limited=await browser.newContext(),limitedPage=await login(limited,'reports-only');await limitedPage.goto(url+'?kind=signed');await limitedPage.getByTestId('tenant-page-denied').waitFor();assert.equal((await limited.request.get(api)).status(),403);await limited.close();
  const readOnly=await browser.newContext(),readPage=await login(readOnly,'report-reader');await readPage.goto(url+'?kind=signed');assert.equal(await readPage.getByTestId('order-review-count').innerText(),'1 order');assert.equal(await readPage.getByRole('link',{name:'Export CSV'}).count(),0);assert.equal((await readOnly.request.get(api)).status(),403);await readOnly.close();
  const other=await browser.newContext(),otherPage=await login(other,'owner',orgs.bravo.org.slug);await otherPage.goto(url+'?kind=signed');assert.deepEqual(await otherPage.locator('tbody a').allTextContents(),['CI-REVIEW-FOREIGN']);await other.close();
  const anonymous=await browser.newContext();assert.equal((await anonymous.request.get(api)).status(),401);await anonymous.close();
  assert.equal(await db.auditLog.count({where:{organizationId:org.id,action:'reports.order_review.exported'}}),6);await ctx.close();
  console.log('Order review reports: actual fixtures, date filters, signature classification, staff permissions, scoped exports and tenant isolation passed.');
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
