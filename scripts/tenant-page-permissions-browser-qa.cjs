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
   const driver=await db.driver.create({data:{organizationId:org.id,name:'Fixture driver '+suffix}});
   const collectionDriver=await db.driver.create({data:{organizationId:org.id,name:'Fixture collection '+suffix}});
   fixtures.push({org,customer,order,driver,collectionDriver});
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
  assert.equal(await page.getByText('Monthly Payments Received',{exact:true}).count(),0);
  assert.equal(await page.getByText('Net Payments Received by Month',{exact:true}).count(),0);
  assert.equal(await page.getByText('Inventory Count',{exact:true}).count(),0);
  assert.equal(await page.getByText('Inventory Count (items)',{exact:true}).count(),0);
  await page.goto(base+'/dashboard/orders');await page.getByRole('link',{name:'PERM-ALPHA',exact:true}).waitFor();assert.equal(await page.getByText('PERM-BRAVO',{exact:true}).count(),0);
  for(const route of ['/dashboard/customers','/dashboard/customers/'+a.customer.id,'/dashboard/customers/'+a.customer.id+'/relationships','/dashboard/deliveries','/dashboard/deliveries/packing-list','/dashboard/warehouse','/dashboard/warehouse/orders/'+a.order.id,'/dashboard/returns/orders/'+a.order.id,'/dashboard/operations'])await assertDenied(page,route);
  assert.equal((await ctx.request.patch(base+'/api/orders/'+a.order.id+'/assign-driver',{data:{driverId:a.driver.id}})).status(),403);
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
  // Independent assignment legs, actual controls, owner audit, tenant boundaries.
  await ownerPage.goto(base+'/dashboard/deliveries?month=11&year=2026&date=2026-12-10');
  const delivery=ownerPage.getByRole('combobox',{name:'Delivery driver',exact:true}),collection=ownerPage.getByRole('combobox',{name:'Pickup driver',exact:true});
  await delivery.waitFor();await collection.waitFor();
  async function assignLeg(control,driverId,leg){
   const response=ownerPage.waitForResponse(r=>r.url().endsWith('/assign-driver')&&r.request().method()==='PATCH');
   await control.selectOption(driverId);
   const result=await response;assert.equal(result.status(),200,await result.text());
   assert.equal((await db.order.findUniqueOrThrow({where:{id:a.order.id}}))[leg==='collection'?'pickupDriverId':'deliveryDriverId'],driverId||null);
   await ownerPage.reload();
   assert.equal(await control.inputValue(),driverId);
  }
  await assignLeg(delivery,a.driver.id,'delivery');await assignLeg(collection,a.collectionDriver.id,'collection');
  const both=await db.order.findUniqueOrThrow({where:{id:a.order.id}});assert.equal(both.deliveryDriverId,a.driver.id);assert.equal(both.pickupDriverId,a.collectionDriver.id);
  assert.equal((await ownerContext.request.patch(base+'/api/orders/'+a.order.id+'/assign-driver',{data:{driverId:b.driver.id,leg:'collection'}})).status(),404);
  assert.equal((await ownerContext.request.patch(base+'/api/orders/'+b.order.id+'/assign-driver',{data:{driverId:a.driver.id}})).status(),404);
  assert.equal((await ownerContext.request.patch(base+'/api/orders/'+a.order.id+'/assign-driver',{data:{driverId:a.driver.id,leg:'invalid'}})).status(),400);
  // The same-day fixture has two distinct assignment legs. Verify actual calendar counts,
  // selected row controls, navigation, and fail-closed foreign roster IDs.
  const driverFilter=ownerPage.getByRole('combobox',{name:'Order-assigned driver filter'});
  const day=ownerPage.getByRole('link',{name:'Open deliveries for 2026-12-10',exact:true});
  assert.equal(await driverFilter.locator('option').filter({hasText:'Fixture driver bravo'}).count(),0);
  await driverFilter.selectOption(a.driver.id);
  await ownerPage.waitForURL(url=>url.searchParams.get('driver')===a.driver.id);
  await delivery.waitFor();
  assert.equal(await collection.count(),0);
  assert.equal(await day.locator('[data-job-kind="delivery"]').textContent(),'1');
  assert.equal(await day.locator('[data-job-kind="collection"]').count(),0);
  assert.ok((await ownerPage.getByRole('link',{name:'Next',exact:true}).getAttribute('href')).includes('driver='+a.driver.id));
  await driverFilter.selectOption(a.collectionDriver.id);
  await ownerPage.waitForURL(url=>url.searchParams.get('driver')===a.collectionDriver.id);
  await collection.waitFor();assert.equal(await delivery.count(),0);
  assert.equal(await day.locator('[data-job-kind="collection"]').textContent(),'1');
  assert.equal(await day.locator('[data-job-kind="delivery"]').count(),0);
  const jobFilter=ownerPage.getByRole('combobox',{name:'Delivery calendar filter'});
  await jobFilter.selectOption('active:delivery');
  await ownerPage.waitForURL(url=>url.searchParams.get('type')==='delivery'&&url.searchParams.get('driver')===a.collectionDriver.id);
  await ownerPage.getByText('No orders match this day and filter.',{exact:true}).waitFor();
  await ownerPage.goto(base+'/dashboard/deliveries?month=11&year=2026&date=2026-12-10&driver='+b.driver.id);
  await ownerPage.getByText('No orders match this day and filter.',{exact:true}).waitFor();
  assert.equal(await day.locator('[data-job-kind]').count(),0);
  assert.equal(await driverFilter.inputValue(),'__unavailable');
  await ownerPage.goto(base+'/dashboard/deliveries?month=11&year=2026&date=2026-12-10');
  await assignLeg(collection,'','collection');
  assert.equal((await db.order.findUniqueOrThrow({where:{id:a.order.id}})).deliveryDriverId,a.driver.id);
  assert.equal((await db.order.findUniqueOrThrow({where:{id:b.order.id}})).deliveryDriverId,null);
  const assignmentAudit=await db.auditLog.findMany({where:{organizationId:a.org.id,action:'order.driver.assigned'}});
  assert.equal(assignmentAudit.length,3);
  assert.ok(assignmentAudit.every(row=>JSON.parse(row.details).orderId===a.order.id));
  // Friendly Do Not Rent status workflow: synthetic records, real owner UI and server audit.
  const outsider=await db.doNotRentRestriction.create({data:{organizationId:b.org.id,name:'Foreign restriction',email:'foreign-restriction@example.invalid'}});
  const ownerUser=await db.user.findFirstOrThrow({where:{organizationId:a.org.id,username:'owner'}});
  assert.ok(assignmentAudit.every(row=>row.performedBy===ownerUser.id));
  await ownerPage.goto(base+'/dashboard/do-not-rent');
  await ownerPage.getByRole('button',{name:'+ Add Restriction',exact:true}).click();
  await ownerPage.getByLabel('Name',{exact:true}).fill('Synthetic restriction');
  await ownerPage.getByLabel('Email',{exact:true}).fill('synthetic-restriction@example.invalid');
  await ownerPage.getByLabel('Internal notes').fill('Isolated browser fixture');
  await ownerPage.getByRole('button',{name:'Create Restriction'}).click();
  const restrictionRow=ownerPage.getByTestId('restriction-record').filter({hasText:'Synthetic restriction'});
  await restrictionRow.waitFor();
  const restriction=await db.doNotRentRestriction.findFirstOrThrow({where:{organizationId:a.org.id,email:'synthetic-restriction@example.invalid'}});
  assert.equal(await ownerPage.getByText('Foreign restriction',{exact:true}).count(),0);
  await restrictionRow.getByText('Payment Issue',{exact:true}).click();
  await restrictionRow.getByText('Payment Issue: Isolated browser fixture',{exact:true}).waitFor();
  const missingReason=await ownerContext.request.patch(base+'/api/do-not-rent',{data:{id:restriction.id,isActive:false}});
  assert.equal(missingReason.status(),400);
  ownerPage.once('dialog',d=>d.accept('Fixture issue resolved'));
  await restrictionRow.getByText('Active',{exact:true}).waitFor();
  await restrictionRow.getByRole('button',{name:'Deactivate restriction',exact:true}).click();
  await restrictionRow.waitFor({state:'detached'});
  await ownerPage.getByLabel('Status',{exact:true}).selectOption('inactive');
  await restrictionRow.getByText('Inactive',{exact:true}).waitFor();
  await restrictionRow.getByRole('button',{name:'Reactivate restriction',exact:true}).click();
  await restrictionRow.waitFor({state:'detached'});
  await ownerPage.getByLabel('Status',{exact:true}).selectOption('active');
  await restrictionRow.waitFor();
  await restrictionRow.getByText('Payment Issue',{exact:true}).click();
  ownerPage.once('dialog',d=>d.accept());
  await restrictionRow.getByRole('button',{name:'Delete',exact:true}).click();
  await restrictionRow.waitFor({state:'detached'});
  assert.equal(await db.doNotRentRestriction.count({where:{id:restriction.id}}),0);
  for(const action of ['created','deactivated','reactivated','deleted']){
   const entry=await db.auditLog.findFirst({where:{organizationId:a.org.id,performedBy:ownerUser.id,action:'do_not_rent.'+action}});
   assert.ok(entry,action+' audit missing');assert.equal(JSON.parse(entry.details).restrictionId,restriction.id);
   if(action==='deactivated')assert.equal(JSON.parse(entry.details).reason,'Fixture issue resolved');
  }
  const foreignPatch=await ownerContext.request.patch(base+'/api/do-not-rent',{data:{id:outsider.id,isActive:false,reason:'Forbidden fixture'}});
  assert.equal(foreignPatch.status(),404);
  assert.equal((await ownerContext.request.delete(base+'/api/do-not-rent?id='+outsider.id)).status(),404);
  assert.equal((await db.doNotRentRestriction.findUniqueOrThrow({where:{id:outsider.id}})).isActive,true);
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
