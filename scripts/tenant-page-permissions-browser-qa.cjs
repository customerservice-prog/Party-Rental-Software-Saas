const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client'),bcrypt=require('bcryptjs'),{chromium}=require('playwright');
if(process.env.CI!=='true'||process.env.DATABASE_URL!=='postgresql://test:test@localhost:5432/test'||process.env.NEXTAUTH_URL!=='http://localhost:3000'||process.env.STRIPE_SECRET_KEY)throw Error('Tenant page QA requires isolated localhost CI without payment credentials.');
const db=new PrismaClient(),base='http://localhost:3000',password='isolated-permission-fixture-password';
async function main(){
 const browser=await chromium.launch({headless:true});
 try{
  const hash=await bcrypt.hash(password,10),fixtures=[];
  for(const suffix of ['alpha','bravo']){
   const org=await db.organization.create({data:{name:'CI Permission '+suffix,slug:'ci-permission-'+suffix,status:'active',planTier:'growth',autoConfirmationEnabled:false,autoReminderEnabled:false,autoBalanceReminderEnabled:false,users:{create:{name:'Permission owner',username:'owner',password:hash,role:'owner'}}}});
   const customer=await db.customer.create({data:{organizationId:org.id,firstName:'PRIVATE-'+suffix.toUpperCase(),lastName:'Record',email:'private-'+suffix+'@example.invalid'}});
   const order=await db.order.create({data:{organizationId:org.id,customerId:customer.id,orderNumber:'PERM-'+suffix.toUpperCase(),eventDate:new Date(Date.UTC(2026,11,10)),status:'active',deliveryType:'delivery',totalAmount:1234,amountPaid:0}});
   fixtures.push({org,customer,order});
  }
  const a=fixtures[0],b=fixtures[1],role=await db.tenantRole.create({data:{organizationId:a.org.id,name:'Order viewer',slug:'order-viewer',permissions:['orders.view']}});
  const staff=await db.user.create({data:{organizationId:a.org.id,username:'viewer',name:'Permission viewer',role:'staff',password:hash,tenantRoleId:role.id}});
  async function tenantLogin(ctx,slug,username){
   const page=await ctx.newPage();await page.goto(base+'/login?business='+slug);
   await page.locator('input[autocomplete=username]').fill(username);await page.locator('input[type=password]').fill(password);
   await page.getByRole('button',{name:'Sign in to my business'}).click();await page.waitForURL('**/dashboard');
   return page;
  }
  async function assertDenied(page,route){
   const response=await page.goto(base+route);assert.ok(response&&response.status()<500,route+' returned a server error');
   await page.getByTestId('tenant-page-denied').waitFor();
   assert.equal(await page.getByText('PRIVATE-ALPHA Record',{exact:true}).count(),0);
   assert.equal(await page.getByText('PRIVATE-BRAVO Record',{exact:true}).count(),0);
  }
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),page=await tenantLogin(ctx,a.org.slug,'viewer');
  await page.getByTestId('staff-home-scope').waitFor();
  assert.equal(await page.getByText('Net Payments Today',{exact:true}).count(),0);
  assert.equal(await page.getByText('Net Payments Received by Month',{exact:true}).count(),0);
  assert.equal(await page.getByText('Inventory Count (items)',{exact:true}).count(),0);
  await page.goto(base+'/dashboard/orders');await page.getByRole('link',{name:'PERM-ALPHA',exact:true}).waitFor();assert.equal(await page.getByText('PERM-BRAVO',{exact:true}).count(),0);
  for(const route of ['/dashboard/customers','/dashboard/customers/'+a.customer.id,'/dashboard/customers/'+a.customer.id+'/relationships','/dashboard/deliveries','/dashboard/deliveries/packing-list','/dashboard/warehouse','/dashboard/warehouse/orders/'+a.order.id,'/dashboard/returns/orders/'+a.order.id,'/dashboard/operations'])await assertDenied(page,route);
  const foreign=await ctx.request.get(base+'/dashboard/orders/'+b.order.id);assert.ok(foreign.status()<500);assert.doesNotMatch(await foreign.text(),/PERM-BRAVO|PRIVATE-BRAVO/);
  await db.tenantRole.update({where:{id:role.id},data:{isActive:false}});
  await assertDenied(page,'/dashboard/orders');
  const denied=await ctx.request.get(base+'/api/fulfillment?orderId='+a.order.id);assert.equal(denied.status(),403);
  await page.goto(base+'/dashboard');await page.getByTestId('staff-home-scope').waitFor();assert.equal(await page.locator('[data-coach="home-calendar"]').count(),0);
  await db.tenantRole.update({where:{id:role.id},data:{isActive:true}});
  const adminContext=await browser.newContext(),adminPage=await adminContext.newPage();await adminPage.goto(base+'/platform-login');await adminPage.getByPlaceholder('Platform admin username').fill(process.env.PLATFORM_ADMIN_USERNAME);await adminPage.locator('input[type=password]').fill(process.env.PLATFORM_ADMIN_PASSWORD);await adminPage.getByRole('button',{name:'Enter Platform Control Center'}).click();await adminPage.waitForURL('**/admin');
  const support=await adminContext.request.post(base+'/api/admin/organizations/'+a.org.id+'/support-session',{data:{userId:staff.id}});assert.equal(support.status(),200,await support.text());
  await assertDenied(adminPage,'/dashboard/customers');
  await adminPage.goto(base+'/dashboard/orders');await adminPage.getByRole('link',{name:'PERM-ALPHA',exact:true}).waitFor();await adminPage.getByRole('region',{name:'Tenant impersonation'}).waitFor();
  await adminPage.getByRole('button',{name:'Exit tenant view'}).click();await adminPage.waitForURL('**/support');
  await adminContext.close();await ctx.close();
  const ownerContext=await browser.newContext(),ownerPage=await tenantLogin(ownerContext,a.org.slug,'owner');
  await ownerPage.getByText('Net Payments Today',{exact:true}).waitFor();await ownerPage.goto(base+'/dashboard/customers');await ownerPage.getByText('PRIVATE-ALPHA Record',{exact:true}).waitFor();assert.equal(await ownerPage.getByText('PRIVATE-BRAVO Record',{exact:true}).count(),0);
  assert.equal(await db.sentMessage.count({where:{organizationId:a.org.id}}),0);
  // Website inquiries: a visitor's question reaches only that company's inbox.
  const visitor=await browser.newContext(),vp=await visitor.newPage();await vp.goto(base+'/t/'+b.org.slug+'/inquiry');
  await vp.getByLabel('Name').fill('Visitor Bravo');await vp.getByLabel('Email').fill('visitor-bravo@example.invalid');await vp.getByLabel('Your question').fill('Do you have a 20x40 tent for June?');
  await vp.getByRole('button',{name:'Send question'}).click();await vp.getByText('Thanks, your question was sent.').waitFor();
  const trap=await visitor.request.post(base+'/t/'+b.org.slug+'/api/storefront/inquiries',{data:{requestId:'11111111-1111-4111-8111-111111111111',name:'Bot',email:'bot@example.invalid',message:'Buy cheap things now please',website:'spam'}});assert.equal(trap.status(),400);
  assert.equal((await visitor.request.post(base+'/t/'+b.org.slug+'/api/storefront/inquiries',{data:{requestId:'22222222-2222-4222-8222-222222222222',name:'X',email:'x@example.invalid',message:'short'}})).status(),400);
  await visitor.close();
  const saved=await db.websiteInquiry.findMany({where:{organizationId:{in:[a.org.id,b.org.id]}}});assert.equal(saved.length,1);assert.equal(saved[0].organizationId,b.org.id);
  await ownerPage.goto(base+'/dashboard/inquiries');await ownerPage.getByTestId('website-inquiries').waitFor();assert.equal(await ownerPage.getByText('Visitor Bravo').count(),0,'another company never sees the inquiry');
  assert.equal((await ownerContext.request.patch(base+'/api/inquiries',{data:{id:saved[0].id,reviewed:true}})).status(),404);
  const bravoOwner=await browser.newContext(),bp=await tenantLogin(bravoOwner,b.org.slug,'owner');await bp.goto(base+'/dashboard/inquiries');await bp.getByText('Visitor Bravo').waitFor();
  await bp.getByRole('button',{name:'Mark reviewed'}).click();await bp.getByRole('button',{name:'Mark new'}).waitFor();assert.equal((await db.websiteInquiry.findUniqueOrThrow({where:{id:saved[0].id}})).status,'reviewed');await bravoOwner.close();
  assert.equal(await db.sentMessage.count({where:{organizationId:b.org.id}}),0,'an inquiry never sends messages');
  await ownerContext.close();console.log('Tenant page isolation: restricted staff, live role changes, support-as-staff, cross-company order IDs and owner access verified.');
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
