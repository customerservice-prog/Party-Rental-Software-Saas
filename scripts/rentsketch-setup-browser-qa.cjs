const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client'),bcrypt=require('bcryptjs'),{chromium}=require('playwright');
if(process.env.CI!=='true'||process.env.DATABASE_URL!=='postgresql://test:test@localhost:5432/test'||process.env.NEXTAUTH_URL!=='http://localhost:3000'||process.env.RENTSKETCH_PROVISION_KEY)throw Error('RentSketch release-lock QA must run on isolated CI without provider credentials.');
const db=new PrismaClient(),base='http://localhost:3000',password='isolated-rentsketch-fixture',flagId='ci-rentsketch-release-lock',api=base+'/api/apps/rentsketch';
async function main(){
 const browser=await chromium.launch({headless:true});
 try{
  const hash=await bcrypt.hash(password,10);
  const org=await db.organization.create({data:{name:'CI RentSketch Alpha',slug:'ci-rentsketch-alpha',status:'active',planTier:'starter',autoConfirmationEnabled:false,autoReminderEnabled:false,autoBalanceReminderEnabled:false,users:{create:[{name:'Owner',username:'owner',password:hash,role:'owner'},{name:'Staff',username:'staff',password:hash,role:'staff'}]}}});
  // A globally enabled legacy flag must NOT override the owner's paid-release hold.
  await db.$executeRawUnsafe('INSERT INTO "PlatformFeatureFlag" ("id","key","label","enabledGlobally") VALUES ($1,$2,$3,TRUE)',flagId,'rentsketch_locked_setup','Isolated RentSketch release-lock fixture');
  const anonymous=await browser.newContext();
  assert.equal((await anonymous.request.get(api)).status(),404);
  assert.equal((await anonymous.request.post(api,{data:{confirm:'CREATE_LOCKED_WORKSPACE'}})).status(),404);
  await anonymous.close();
  async function login(ctx,username){const page=await ctx.newPage();await page.goto(base+'/login?business='+org.slug);await page.locator('input[autocomplete=username]').fill(username);await page.locator('input[type=password]').fill(password);await page.getByRole('button',{name:'Sign in to my business'}).click();await page.waitForURL('**/dashboard');return page;}
  for(const width of [1440,768,390]){
   const ctx=await browser.newContext({viewport:{width,height:900}}),owner=await login(ctx,'owner');
   await owner.goto(base+'/dashboard/settings');
   assert.equal(await owner.getByRole('link',{name:'Apps & Add-ons',exact:true}).count(),0);
   assert.equal(await owner.getByText('RentSketch',{exact:true}).count(),0);
   await owner.goto(base+'/dashboard/apps');await owner.waitForURL('**/dashboard');
   assert.equal(await owner.getByRole('link',{name:'Preview public demo'}).count(),0);
   assert.equal(await owner.getByRole('button',{name:'Create locked workspace'}).count(),0);
   const state=await ctx.request.get(api);assert.equal(state.status(),404);
   assert.equal(state.headers()['cache-control'],'private, no-store');assert.deepEqual(await state.json(),{error:'Not found.'});
   for(const data of [{confirm:'CREATE_LOCKED_WORKSPACE'},{confirm:'CREATE_LOCKED_WORKSPACE',organizationId:'foreign-org'}]){
    assert.equal((await ctx.request.post(api,{data})).status(),404);
   }
   assert.equal((await ctx.request.post(api,{data:{confirm:'CREATE_LOCKED_WORKSPACE'},headers:{origin:'https://foreign.example.test','sec-fetch-site':'cross-site'}})).status(),404);
   await ctx.close();
  }
  const staffCtx=await browser.newContext(),staff=await login(staffCtx,'staff');
  await staff.goto(base+'/dashboard/apps');await staff.waitForURL('**/dashboard');
  assert.equal((await staffCtx.request.get(api)).status(),404);
  assert.equal((await staffCtx.request.post(api,{data:{confirm:'CREATE_LOCKED_WORKSPACE'}})).status(),404);
  assert.equal(await db.auditLog.count({where:{organizationId:org.id,action:{startsWith:'marketplace.rentsketch.'}}}),0);
  await staffCtx.close();
  console.log('RentSketch paid-release hold: no tenant menu, direct route blocked, owner/staff/anonymous APIs denied even with a globally enabled legacy flag, no provider writes.');
 }finally{await db.$executeRawUnsafe('DELETE FROM "PlatformFeatureFlag" WHERE "id"=$1',flagId);await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
