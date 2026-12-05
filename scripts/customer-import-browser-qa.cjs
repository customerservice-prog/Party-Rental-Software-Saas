const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client'),{chromium}=require('playwright'),bcrypt=require('bcryptjs');
if(process.env.CI!=='true'||process.env.DATABASE_URL!=='postgresql://test:test@localhost:5432/test'||process.env.NEXTAUTH_URL!=='http://localhost:3000'||process.env.STRIPE_SECRET_KEY)throw Error('Customer import QA requires isolated localhost CI.');
const db=new PrismaClient(),base='http://localhost:3000';
const endpoint=base+'/api/customers/import',password='isolated-import-fixture-password';
async function main(){
 const browser=await chromium.launch({headless:true});
 try{
  const hash=await bcrypt.hash(password,10);
  const orgs=[];
  for(const suffix of ['alpha','bravo']){
   const org=await db.organization.create({data:{name:'CI Import '+suffix,slug:'ci-import-'+suffix,status:'active',planTier:'growth',autoConfirmationEnabled:false,autoReminderEnabled:false,autoBalanceReminderEnabled:false,users:{create:{name:'Fixture owner',username:'owner',password:hash,role:'owner'}}}});
   orgs.push(org);
  }
  await db.customer.create({data:{organizationId:orgs[0].id,firstName:'Existing',lastName:'Contact',email:'OLD@example.invalid'}});
  const csv='First Name,Last Name,Email,ZIP\nNew,Contact,new@example.invalid,00501\nOld,Contact,old@example.invalid,12345\nDuplicate,Name,NEW@example.invalid,12345\nBad,,invalid,12345';
  const anonymous=await browser.newContext();assert.equal((await anonymous.request.post(endpoint,{data:{action:'preview',csv}})).status(),401);await anonymous.close();
  let otherToken;
  for(let i=0;i<orgs.length;i++){
   const org=orgs[i],context=await browser.newContext(),page=await context.newPage();
   await page.goto(base+'/login?business='+org.slug);
   await page.locator('input[autocomplete=username]').fill('owner');await page.locator('input[type=password]').fill(password);
   await page.getByRole('button',{name:'Sign in to my business'}).click();await page.waitForURL('**/dashboard');
   const call=data=>context.request.post(endpoint,{data});
   const preview=await call({action:'preview',csv});assert.equal(preview.status(),200,await preview.text());const plan=await preview.json();
   assert.equal(plan.ready,i===0?1:2);assert.equal(plan.duplicates,i===0?2:1);assert.equal(plan.invalid,1);
   assert.equal(await db.customer.count({where:{organizationId:org.id}}),i===0?1:0);
   assert.equal((await call({action:'import',csv})).status(),400);
   if(otherToken)assert.equal((await call({action:'import',csv,token:otherToken})).status(),409);
   const imported=await call({action:'import',csv,token:plan.token});assert.equal(imported.status(),200,await imported.text());assert.equal((await imported.json()).created,plan.ready);
   assert.equal(await db.customer.count({where:{organizationId:org.id}}),2);
   const saved=await db.customer.findFirst({where:{organizationId:org.id,email:'new@example.invalid'}});assert.equal(saved.zip,'00501');
   assert.equal((await call({action:'import',csv,token:plan.token})).status(),409);
   const rerun=await call({action:'preview',csv});assert.equal((await rerun.json()).ready,0);
   const staleCsv='First Name,Last Name,Email\nThird,Person,stale@example.invalid';
   const stalePlan=await (await call({action:'preview',csv:staleCsv})).json();assert.equal(stalePlan.ready,1);
   await db.customer.create({data:{organizationId:org.id,firstName:'Other',lastName:'Creation',email:'stale@example.invalid'}});
   assert.equal((await call({action:'import',csv:staleCsv,token:stalePlan.token})).status(),409);
   assert.equal(await db.customer.count({where:{organizationId:org.id}}),3);
   assert.equal(await db.order.count({where:{organizationId:org.id}}),0);assert.equal(await db.sentMessage.count({where:{organizationId:org.id}}),0);
   await page.goto(base+'/dashboard/customers/import');await page.getByRole('heading',{name:'Customer migration center'}).waitFor();
   otherToken=plan.token;await context.close();
  }
  const limited=await db.tenantRole.create({data:{organizationId:orgs[0].id,name:'CSV limited staff',slug:'csv-limited-staff',permissions:['customers.view','customers.manage']}});
  await db.user.create({data:{organizationId:orgs[0].id,name:'Limited import staff',username:'limited-import',password:hash,role:'staff',tenantRoleId:limited.id}});
  const staffContext=await browser.newContext(),staffPage=await staffContext.newPage();await staffPage.goto(base+'/login?business='+orgs[0].slug);await staffPage.locator('input[autocomplete=username]').fill('limited-import');await staffPage.locator('input[type=password]').fill(password);await staffPage.getByRole('button',{name:'Sign in to my business'}).click();await staffPage.waitForURL('**/dashboard');
  const staffRead=await staffContext.request.post(endpoint,{data:{action:'preview',csv}});assert.equal(staffRead.status(),403);await staffPage.goto(base+'/dashboard/customers/import');await staffPage.getByRole('heading',{name:'Owner access required'}).waitFor();await staffContext.close();
  assert.equal(await db.customer.count({where:{organizationId:orgs[0].id,email:'old@example.invalid'}}),0);
  console.log('Customer CSV import: isolated tenant previews, duplicate protection, stale plan rejection, and no order/message writes passed.');
 }finally{await browser.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>db.$disconnect());
