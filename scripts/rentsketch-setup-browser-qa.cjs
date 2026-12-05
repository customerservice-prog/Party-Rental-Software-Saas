const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client'),bcrypt=require('bcryptjs'),{chromium}=require('playwright');
if(process.env.CI!=='true'||process.env.DATABASE_URL!=='postgresql://test:test@localhost:5432/test'||process.env.NEXTAUTH_URL!=='http://localhost:3000'||process.env.RENTSKETCH_PROVISION_KEY)throw Error('RentSketch setup QA must run on isolated CI without provider credentials.');
const db=new PrismaClient(),base='http://localhost:3000',password='isolated-rentsketch-fixture';
async function main(){
 const browser=await chromium.launch({headless:true});
 try{
  const hash=await bcrypt.hash(password,10);
  const org=await db.organization.create({data:{name:'CI RentSketch Alpha',slug:'ci-rentsketch-alpha',status:'active',planTier:'starter',autoConfirmationEnabled:false,autoReminderEnabled:false,autoBalanceReminderEnabled:false,users:{create:[{name:'Owner',username:'owner',password:hash,role:'owner'},{name:'Staff',username:'staff',password:hash,role:'staff'}]}}});
  const anonymous=await browser.newContext();assert.equal((await anonymous.request.get(base+'/api/apps/rentsketch')).status(),401);await anonymous.close();
  async function login(ctx,username){const page=await ctx.newPage();await page.goto(base+'/login?business='+org.slug);await page.locator('input[autocomplete=username]').fill(username);await page.locator('input[type=password]').fill(password);await page.getByRole('button',{name:'Sign in to my business'}).click();await page.waitForURL('**/dashboard');return page;}
  const ownerCtx=await browser.newContext({viewport:{width:390,height:844}}),owner=await login(ownerCtx,'owner');
  await owner.goto(base+'/dashboard/settings');await owner.getByRole('link',{name:'Apps & Add-ons',exact:true}).click();
  await owner.waitForURL('**/dashboard/apps');await owner.getByText('Setup not enabled',{exact:true}).waitFor();
  assert.equal(await owner.getByRole('link',{name:'Preview public demo'}).getAttribute('href'),'https://rentsketch.com/demo/');
  assert.equal(await owner.getByRole('button',{name:'Create locked workspace'}).count(),0);
  const state=await ownerCtx.request.get(base+'/api/apps/rentsketch');assert.equal(state.status(),200);
  assert.equal(state.headers()['cache-control'],'private, no-store');assert.deepEqual(await state.json(),{state:'not_enabled',canCreate:false,supportView:false});
  const api=base+'/api/apps/rentsketch';
  assert.equal((await ownerCtx.request.post(api,{data:{confirm:'CREATE_LOCKED_WORKSPACE',organizationId:'foreign-org'}})).status(),400);
  assert.equal((await ownerCtx.request.post(api,{data:{confirm:'CREATE_LOCKED_WORKSPACE'},headers:{origin:'https://foreign.example.test','sec-fetch-site':'cross-site'}})).status(),403);
  assert.equal((await ownerCtx.request.post(api,{data:{confirm:'CREATE_LOCKED_WORKSPACE'}})).status(),403);
  assert.equal(await db.auditLog.count({where:{organizationId:org.id,action:'marketplace.rentsketch.setup_requested'}}),0);
  const staffCtx=await browser.newContext(),staff=await login(staffCtx,'staff');
  await staff.goto(base+'/dashboard/apps');await staff.waitForURL('**/dashboard');
  assert.equal((await staffCtx.request.get(api)).status(),403);
  assert.equal((await staffCtx.request.post(api,{data:{confirm:'CREATE_LOCKED_WORKSPACE'}})).status(),403);
  await ownerCtx.close();await staffCtx.close();
  console.log('RentSketch locked setup: owner access, feature flag, staff and anonymous denial, cross-origin rejection, forged organization rejection, no provider writes verified.');
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
