const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client'),{chromium}=require('playwright'),bcrypt=require('bcryptjs');
if(process.env.CI!=='true'||process.env.DATABASE_URL!=='postgresql://test:test@localhost:5432/test'||process.env.NEXTAUTH_URL!=='http://localhost:3000'||process.env.STRIPE_SECRET_KEY)throw Error('Delivery zone QA requires isolated localhost CI, no payment credentials.');
const db=new PrismaClient(),base='http://localhost:3000',password='isolated-delivery-fixture-password';
async function main(){
 const browser=await chromium.launch({headless:true});
 try{
  const hash=await bcrypt.hash(password,10),orgs=[];
  for(const suffix of ['alpha','bravo']){
   const org=await db.organization.create({data:{name:'CI Delivery '+suffix,slug:'ci-delivery-'+suffix,status:'active',planTier:'growth',flatDeliveryFee:75,taxRate:0,autoConfirmationEnabled:false,autoReminderEnabled:false,autoBalanceReminderEnabled:false,users:{create:{name:'Fixture owner',username:'owner',password:hash,role:'owner'}}}});
   const cat=await db.category.create({data:{organizationId:org.id,name:'CI Equipment',slug:'equipment'}});
   const item=await db.item.create({data:{organizationId:org.id,categoryId:cat.id,name:'CI rental',slug:'rental',cost:100,quantity:10,status:'available',displayToCustomer:true}});
   await db.depositRule.create({data:{organizationId:org.id,type:'flat',amount:0,isActive:true}});
   orgs.push({org,item});
  }
  const {org,item}=orgs[0],ctx=await browser.newContext(),page=await ctx.newPage(),settings=base+'/api/settings/service-areas';
  await page.goto(base+'/login?business='+org.slug);
  await page.locator('input[autocomplete=username]').fill('owner');await page.locator('input[type=password]').fill(password);
  await page.getByRole('button',{name:'Sign in to my business'}).click();await page.waitForURL('**/dashboard');
  const read=await ctx.request.get(settings);assert.equal(read.status(),200,await read.text());const before=await read.json();assert.equal(before.policy.enabled,false);
  const policy={enabled:true,outside:'contact',zones:[{name:'CI local zone',zipCodes:['00501'],feeCents:9900},{name:'CI outer zone',zipCodes:['13039'],feeCents:14900}]};
  const invalid=await ctx.request.put(settings,{data:{revision:before.revision,policy:{...policy,zones:[...policy.zones,{name:'Duplicate',zipCodes:['00501'],feeCents:100}]}}});assert.equal(invalid.status(),400);
  const saved=await ctx.request.put(settings,{data:{policy,revision:before.revision}});assert.equal(saved.status(),200,await saved.text());const savedData=await saved.json();assert.deepEqual(savedData.policy,policy);
  const stale=await ctx.request.put(settings,{data:{policy:{...policy,enabled:false},revision:before.revision}});assert.equal(stale.status(),409);
  await page.goto(base+'/dashboard/settings/service-areas');await page.getByRole('heading',{name:'Delivery service areas'}).waitFor();await page.getByRole('button',{name:'Save delivery settings'}).waitFor();
  const other=await db.organization.findUnique({where:{id:orgs[1].org.id}});assert.equal(other.deliveryPolicy,null);
  const referral=await ctx.request.post(base+'/api/settings/records',{data:{kind:'references',name:'Local referral'}});assert.equal(referral.status(),201,await referral.text());const ref=(await referral.json()).record;
  const surfaceResult=await ctx.request.post(base+'/api/settings/records',{data:{kind:'setup-surfaces',name:'Grass'}});assert.equal(surfaceResult.status(),201,await surfaceResult.text());const surface=(await surfaceResult.json()).record;
  const foreign=await db.tenantSettingRecord.create({data:{organizationId:orgs[1].org.id,kind:'references',name:'Foreign referral'}});
  const inactive=await db.tenantSettingRecord.create({data:{organizationId:org.id,kind:'setup-surfaces',name:'Inactive surface',isActive:false}});
  const anonymous=await browser.newContext();
  const url=base+'/t/'+org.slug;
  assert.equal((await anonymous.request.get(url+'/api/settings/service-areas')).status(),401);
  const bootstrap=await anonymous.request.get(url+'/api/storefront/checkout-data?itemId='+item.id);assert.equal(bootstrap.status(),200,await bootstrap.text());const bootstrapData=await bootstrap.json();assert.deepEqual(bootstrapData.checkout.deliveryPolicy,policy);
  assert.deepEqual(bootstrapData.bookingOptions,{references:[{id:ref.id,name:'Local referral'}],setupSurfaces:[{id:surface.id,name:'Grass'}]});
  const publicPage=await anonymous.newPage();await publicPage.goto(url+'/checkout?itemId='+item.id);
  await publicPage.locator('select[name=referenceId]').waitFor();await publicPage.locator('select[name=setupSurfaceId]').waitFor();
  assert.equal(await publicPage.locator('select[name=referenceId] option').count(),2);
  assert.equal(await publicPage.locator('select[name=setupSurfaceId] option').count(),2);
  await publicPage.close();
  assert.equal((await anonymous.request.get(url+'/api/orders/booking-options')).status(),401);
  const date=new Date(Date.now()+35*86400000).toISOString().slice(0,10);
  const order={items:[{itemId:item.id,quantity:1,addonIds:[]}],firstName:'CI',lastName:'Delivery',email:'delivery-fixture@example.invalid',eventDate:date,eventEndDate:date,signatureName:'CI Fixture',deliveryType:'delivery',deliveryAddress:'12 Test Street, NY 00501'};
  const outside=await anonymous.request.post(url+'/api/checkout',{data:{...order,deliveryAddress:'12 Test Street, NY 99999',deliveryFee:0}});assert.equal(outside.status(),400,await outside.text());assert.equal(await db.order.count({where:{organizationId:org.id}}),0);
  for(const bad of [{referenceId:foreign.id},{setupSurfaceId:inactive.id},{referenceId:surface.id},{referenceId:{id:ref.id}}]){
   const invalidChoice=await anonymous.request.post(url+'/api/checkout',{data:{...order,...bad}});assert.equal(invalidChoice.status(),400,await invalidChoice.text());
  }
  assert.equal(await db.order.count({where:{organizationId:org.id}}),0);assert.equal(await db.customer.count({where:{organizationId:org.id}}),0);
  const placed=await anonymous.request.post(url+'/api/checkout',{data:{...order,deliveryFee:0,referenceId:ref.id,setupSurfaceId:surface.id,bookingReference:'Forged label'}});assert.equal(placed.status(),200,await placed.text());const placedData=await placed.json();assert.equal(placedData.paid,false);
  const actual=await db.order.findUnique({where:{id:placedData.orderId}});assert.equal(actual.organizationId,org.id);assert.equal(actual.deliveryFee,99);assert.equal(actual.totalAmount,199);assert.equal(actual.amountPaid,0);assert.equal(actual.bookingReference,'Local referral');assert.equal(actual.setupSurface,'Grass');
  const manual=await ctx.request.post(base+'/api/orders',{data:{referenceId:ref.id,setupSurfaceId:surface.id,firstName:'CI',lastName:'Staff',email:'staff-delivery-fixture@example.invalid',items:[{itemId:item.id,quantity:1}],eventDate:date,eventEndDate:date,deliveryType:'delivery',deliveryAddress:'13 Test Street, NY 13039',status:'quote',deliveryFee:0}});assert.equal(manual.status(),200,await manual.text());const manualData=await manual.json();
  const actualManual=await db.order.findUnique({where:{id:manualData.id}});assert.equal(actualManual.deliveryFee,149);assert.equal(actualManual.totalAmount,249);assert.equal(actualManual.bookingReference,'Local referral');assert.equal(actualManual.setupSurface,'Grass');
  const edited=await ctx.request.patch(base+'/api/orders/'+actualManual.id,{data:{deliveryAddress:'13 Test Street, NY 00501'}});assert.equal(edited.status(),200,await edited.text());assert.equal((await edited.json()).order.deliveryFee,99);
  const metadataApi=base+'/api/orders/'+actualManual.id+'/booking-options';
  assert.equal((await ctx.request.patch(metadataApi,{data:{referenceId:foreign.id}})).status(),400);
  assert.equal((await ctx.request.patch(metadataApi,{data:{setupSurfaceId:inactive.id}})).status(),400);
  assert.equal((await ctx.request.patch(metadataApi,{data:{referenceId:null},headers:{origin:'https://attacker.example','sec-fetch-site':'cross-site'}})).status(),403);
  const otherCtx=await browser.newContext(),otherPage=await otherCtx.newPage();await otherPage.goto(base+'/login?business='+orgs[1].org.slug);
  await otherPage.locator('input[autocomplete=username]').fill('owner');await otherPage.locator('input[type=password]').fill(password);await otherPage.getByRole('button',{name:'Sign in to my business'}).click();await otherPage.waitForURL('**/dashboard');
  assert.equal((await otherCtx.request.patch(metadataApi,{data:{referenceId:foreign.id}})).status(),404);await otherCtx.close();
  const changed=await ctx.request.patch(metadataApi,{data:{setupSurfaceId:null}});assert.equal(changed.status(),200,await changed.text());
  const after=await db.order.findUniqueOrThrow({where:{id:actualManual.id}});assert.equal(after.bookingReference,'Local referral');assert.equal(after.setupSurface,null);assert.equal(after.totalAmount,199);
  await db.tenantSettingRecord.update({where:{id:ref.id},data:{name:'Renamed reference',isActive:false}});
  const stored=await db.order.findUniqueOrThrow({where:{id:actual.id}});assert.equal(stored.bookingReference,'Local referral');
  assert.equal((await ctx.request.patch(metadataApi,{data:{referenceId:ref.id}})).status(),400);
  assert.equal(await db.auditLog.count({where:{organizationId:org.id,action:'order.booking_details.updated'}}),1);
  const pickup=await anonymous.request.post(url+'/api/checkout',{data:{...order,email:'pickup@example.invalid',deliveryType:'pickup',deliveryAddress:''}});assert.equal(pickup.status(),200,await pickup.text());assert.equal((await db.order.findUnique({where:{id:(await pickup.json()).orderId}})).deliveryFee,0);
  assert.equal(await db.payment.count({where:{organizationId:org.id}}),0);
  const limited=await db.tenantRole.create({data:{organizationId:org.id,name:'Delivery limited staff',slug:'delivery-limited-staff',permissions:['orders.view','orders.manage','drivers.view']}});await db.user.create({data:{organizationId:org.id,name:'Limited delivery staff',username:'limited-delivery',password:hash,role:'staff',tenantRoleId:limited.id}});
  const staffCtx=await browser.newContext(),staffPage=await staffCtx.newPage();await staffPage.goto(base+'/login?business='+org.slug);await staffPage.locator('input[autocomplete=username]').fill('limited-delivery');await staffPage.locator('input[type=password]').fill(password);await staffPage.getByRole('button',{name:'Sign in to my business'}).click();await staffPage.waitForURL('**/dashboard');assert.equal((await staffCtx.request.get(settings)).status(),403);assert.equal((await staffCtx.request.put(settings,{data:{policy,revision:savedData.revision}})).status(),403);await staffCtx.close();
  await anonymous.close();await ctx.close();console.log('Delivery zones: owner controls, staff denial, stale revision, tenant isolation, public and staff pricing, pickup and address repricing passed.');
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
