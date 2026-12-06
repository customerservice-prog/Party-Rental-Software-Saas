const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client'),bcrypt=require('bcryptjs'),{chromium}=require('playwright');
if(process.env.CI!=='true'||process.env.DATABASE_URL!=='postgresql://test:test@localhost:5432/test'||process.env.NEXTAUTH_URL!=='http://localhost:3000'||process.env.STRIPE_SECRET_KEY)throw Error('Isolated localhost CI only.');
const db=new PrismaClient(),base='http://localhost:3000',password='isolated-counter-fixture-password';
async function main(){
 const browser=await chromium.launch({headless:true});
 try{
  const hash=await bcrypt.hash(password,10);
  const org=await db.organization.create({data:{name:'CI Counter Rental',slug:'ci-counter-rental',status:'active',planTier:'growth',taxRate:8,flatDeliveryFee:75,autoConfirmationEnabled:false,autoReminderEnabled:false,autoBalanceReminderEnabled:false,deliveryPolicy:{enabled:true,outside:'contact',zones:[{name:'Counter local',zipCodes:['13039'],feeCents:9900}]},users:{create:{name:'Counter owner',username:'owner',role:'owner',password:hash}}}});
  const cat=await db.category.create({data:{organizationId:org.id,name:'Counter inventory',slug:'counter'}});
  const item=await db.item.create({data:{organizationId:org.id,categoryId:cat.id,name:'Counter tent',slug:'counter-tent',cost:100,quantity:3,status:'available'}});
  await db.depositRule.create({data:{organizationId:org.id,type:'percentage',amount:25,isActive:true}});
  const role=await db.tenantRole.create({data:{organizationId:org.id,name:'Counter price only',slug:'counter-price',permissions:['orders.view','orders.manage','inventory.view']}});
  await db.user.create({data:{organizationId:org.id,name:'Counter price employee',username:'price-staff',role:'staff',password:hash,tenantRoleId:role.id}});
  async function login(ctx,username){const page=await ctx.newPage();await page.goto(base+'/login?business='+org.slug);await page.locator('input[autocomplete=username]').fill(username);await page.locator('input[type=password]').fill(password);await page.getByRole('button',{name:'Sign in to my business'}).click();await page.waitForURL('**/dashboard');return page;}
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),page=await login(ctx,'owner');
  const ref=await db.tenantSettingRecord.create({data:{organizationId:org.id,kind:'references',name:'Counter referral'}});
  const surface=await db.tenantSettingRecord.create({data:{organizationId:org.id,kind:'setup-surfaces',name:'Indoor'}});
  const date=new Date(Date.now()+60*86400000).toISOString().slice(0,10),input={items:[{itemId:item.id,quantity:2}],eventDate:date,eventEndDate:date,deliveryType:'delivery',deliveryAddress:'12 Fixture Road, NY 13039'};
  const result=await ctx.request.post(base+'/api/orders',{data:{action:'preview',...input,amountPaid:900,firstName:'Never',lastName:'Save',email:'never-save@example.invalid',status:'confirmed'}});
  assert.equal(result.status(),200,await result.text());const estimate=await result.json();assert.equal(estimate.preview,true);assert.equal(estimate.subtotal,200);assert.equal(estimate.deliveryFee,99);assert.equal(estimate.taxAmount,16);assert.equal(estimate.totalAmount,315);assert.equal(estimate.deposit,78.75);
  assert.equal(await db.customer.count({where:{organizationId:org.id}}),0);assert.equal(await db.order.count({where:{organizationId:org.id}}),0);assert.equal(await db.payment.count({where:{organizationId:org.id}}),0);
  const conflict=await ctx.request.post(base+'/api/orders',{data:{action:'preview',...input,items:[{itemId:item.id,quantity:4}]}});assert.equal(conflict.status(),409);
  await page.goto(base+'/dashboard/orders/new?mode=price&date='+date);await page.getByRole('heading',{name:'Quick Price',exact:true}).waitFor();
  assert.equal(await page.locator('[data-coach="order-customer"]').count(),0);
  await page.getByRole('button',{name:'+ Add item',exact:true}).click();
  await page.getByLabel('Fulfillment',{exact:true}).selectOption('pickup');
  await page.getByRole('button',{name:'Check price & availability',exact:true}).click();await page.getByTestId('checked-price').waitFor();
  assert.equal((await page.getByTestId('order-estimated-total').innerText()).trim(),'$108.00');
  await page.getByRole('button',{name:'Continue to customer & booking',exact:true}).click();await page.locator('[data-coach="order-customer"]').waitFor();
  assert.equal((await page.getByTestId('order-estimated-total').innerText()).trim(),'$108.00');
  assert.equal(await db.order.count({where:{organizationId:org.id}}),0);
  await page.goto(base+'/dashboard/orders/new?mode=walk-in&date='+date);await page.getByRole('heading',{name:'Walk-in Order',exact:true}).waitFor();
  assert.equal(await page.getByLabel('Fulfillment',{exact:true}).inputValue(),'pickup');
  await page.getByLabel('How customer heard about us',{exact:true}).selectOption(ref.id);
  await page.getByLabel('Setup surface',{exact:true}).selectOption(surface.id);
  await page.getByRole('button',{name:'New',exact:true}).click();await page.getByPlaceholder('First name',{exact:true}).fill('Counter');await page.getByPlaceholder('Last name',{exact:true}).fill('Customer');await page.getByPlaceholder('Email',{exact:true}).fill('counter-customer@example.invalid');
  await page.getByRole('button',{name:'+ Add item',exact:true}).click();await page.getByRole('button',{name:'Create walk-in booking',exact:true}).click();
  await page.waitForURL(url=>url.pathname.startsWith('/dashboard/orders/')&&!url.pathname.endsWith('/new'));
  const order=await db.order.findFirstOrThrow({where:{organizationId:org.id}});assert.equal(order.status,'confirmed');assert.equal(order.deliveryType,'pickup');assert.equal(order.totalAmount,108);assert.equal(order.amountPaid,0);assert.equal(order.bookingReference,'Counter referral');assert.equal(order.setupSurface,'Indoor');
  const details=page.getByRole('region',{name:'Booking details'});await details.getByText('Counter referral',{exact:true}).waitFor();await details.getByRole('button',{name:'Edit booking details'}).click();await details.getByLabel('Setup surface',{exact:true}).selectOption('');await details.getByRole('button',{name:'Save details'}).click();await details.getByText('Booking details updated.').waitFor();
  const changedDetails=await db.order.findUniqueOrThrow({where:{id:order.id}});assert.equal(changedDetails.setupSurface,null);assert.equal(changedDetails.bookingReference,'Counter referral');assert.equal(changedDetails.totalAmount,108);
  assert.equal(await db.payment.count({where:{organizationId:org.id}}),0);
  const staffContext=await browser.newContext(),staffPage=await login(staffContext,'price-staff');
  for(const endpoint of ['/api/customers','/api/customers/export','/api/orders/export'])assert.equal((await staffContext.request.get(base+endpoint)).status(),403,endpoint);
  assert.equal((await staffContext.request.post(base+'/api/customers',{data:{firstName:'Denied',lastName:'Create',email:'denied@example.invalid'}})).status(),403);
  await staffPage.goto(base+'/dashboard/orders/new?mode=price&date='+date);await staffPage.getByRole('heading',{name:'Quick Price',exact:true}).waitFor();assert.equal(await staffPage.locator('[data-coach="order-customer"]').count(),0);
  const staffEstimate=await staffContext.request.post(base+'/api/orders',{data:{action:'preview',...input,items:[{itemId:item.id,quantity:1}]}});assert.equal(staffEstimate.status(),200,await staffEstimate.text());
  const staffCreate=await staffContext.request.post(base+'/api/orders',{data:{...input,items:[{itemId:item.id,quantity:1}],customerId:order.customerId,status:'quote'}});assert.equal(staffCreate.status(),403);
  assert.equal(await db.order.count({where:{organizationId:org.id}}),1);assert.equal(await db.sentMessage.count({where:{organizationId:org.id}}),0);
  // Card terminal: hidden until Party Rental CRM Payments opens; charging needs payments.charge, a same-site origin and a balance due.
  const cardApi=base+'/api/orders/'+order.id+'/card-payment',cardBody={amount:10,idempotencyKey:'ci-card-attempt-0000000001'};
  const cardStatus=await ctx.request.get(cardApi);assert.equal(cardStatus.status(),200);assert.equal((await cardStatus.json()).reason,'platform_not_ready');
  await page.reload();await page.locator('#payment-history').waitFor();await page.waitForTimeout(500);assert.equal(await page.getByTestId('card-terminal').count(),0);
  for(const [method,url,data] of [['post',cardApi,cardBody],['post',cardApi+'/confirm',{paymentIntentId:'pi_ciFixture123'}],['delete',base+'/api/orders/'+order.id+'/saved-cards?paymentMethodId=pm_ciFixture123',undefined]])assert.equal((await staffContext.request[method](url,data?{data}:{})).status(),403,'staff without payments.charge: '+url);
  assert.equal((await ctx.request.post(cardApi,{data:cardBody,headers:{origin:'https://attacker.example'}})).status(),403);
  assert.equal((await ctx.request.post(cardApi,{data:{...cardBody,amount:500}})).status(),400);
  const notReady=await ctx.request.post(cardApi,{data:cardBody});assert.equal(notReady.status(),409);assert.equal((await notReady.json()).code,'tenant_payments_not_ready');
  assert.equal(await db.auditLog.count({where:{organizationId:org.id,action:'payments.card.attempt'}}),0,'no attempt is claimed before payments open');
  const processed=await db.payment.create({data:{organizationId:org.id,orderId:order.id,amount:10,type:'payment',method:'card',tip:0,recordedBy:'Stripe',externalReference:'stripe:payment_intent:pi_ciFixture123'}});
  const removeProcessed=await ctx.request.delete(base+'/api/orders/'+order.id+'/payments?paymentId='+processed.id);assert.equal(removeProcessed.status(),409);assert.ok(await db.payment.findUnique({where:{id:processed.id}}));await db.payment.delete({where:{id:processed.id}});
  // Friendly settings lists: owner-managed, tenant-scoped, validated.
  const rec=await ctx.request.post(base+'/api/settings/records',{data:{kind:'special-request-fees',name:'Stair carry',data:{amount:25}}});assert.equal(rec.status(),201,await rec.text());const recId=(await rec.json()).record.id;
  assert.equal((await ctx.request.post(base+'/api/settings/records',{data:{kind:'special-request-fees',name:'Bad',data:{amount:-5}}})).status(),400);
  assert.equal((await ctx.request.post(base+'/api/settings/records',{data:{kind:'special-request-fees',name:'X',data:{amount:1}},headers:{origin:'https://attacker.example'}})).status(),403);
  assert.equal((await staffContext.request.get(base+'/api/settings/records?kind=special-request-fees')).status(),403);
  assert.deepEqual((await (await ctx.request.get(base+'/api/settings/records?kind=special-request-fees')).json()).records.map(r=>[r.name,r.data.amount]),[['Stair carry',25]]);
  await page.goto(base+'/dashboard/settings/company-types');await page.getByRole('heading',{name:'Company Types',exact:true}).waitFor();await page.getByLabel('Type',{exact:true}).fill('School');await page.getByRole('button',{name:'Add',exact:true}).click();await page.getByRole('cell',{name:'School',exact:true}).waitFor();
  assert.equal((await ctx.request.delete(base+'/api/settings/records?id='+recId)).status(),200);
  await staffContext.close();await ctx.close();console.log('Quick pricing, no-write estimates, counter booking, tenant-role restrictions, export denial and card terminal guards passed.');
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
