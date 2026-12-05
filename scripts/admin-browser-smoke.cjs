// Runs only against an ephemeral CI database and local application.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {PrismaClient}=require('@prisma/client');
const bcrypt=require('bcryptjs');
const {chromium}=require('playwright');
if(process.env.CI!=='true'||process.env.DATABASE_URL!=='postgresql://test:test@localhost:5432/test'||process.env.NEXTAUTH_URL!=='http://localhost:3000')throw Error('Browser fixtures are restricted to the isolated CI database.');
if(process.env.STRIPE_SECRET_KEY)throw Error('Provider credentials must not be present during browser tests.');
const db=new PrismaClient(),report={environment:'Isolated CI fixtures — not production customers',checks:[],errors:[]};
async function main(){
 fs.mkdirSync('test-results',{recursive:true});
 const password=await bcrypt.hash('fixture-owner-password',12);
 let tenant;
 for(let n=1;n<=27;n++){
  const org=await db.organization.create({data:{name:`CI DEMO Rental ${String(n).padStart(2,'0')}`,slug:`ci-demo-${n}`,status:'active',planTier:'growth',autoConfirmationEnabled:false,autoReminderEnabled:false,autoBalanceReminderEnabled:false,users:{create:{username:`ci-owner-${n}`,name:`CI Demo Owner ${n}`,role:'owner',password}},subscription:{create:{planTier:'growth',status:n===1?'active':'trialing',billingInterval:'monthly'}}}});
  if(n===1)tenant=org;
 }
 const phase4Category=await db.category.create({data:{organizationId:tenant.id,name:'CI Phase 4 Inventory',slug:'ci-phase-4-inventory',description:'Browser QA fixture for dedicated inventory workspaces'}});
 const phase4Item=await db.item.create({data:{organizationId:tenant.id,categoryId:phase4Category.id,name:'CI Phase 4 Tent',slug:'ci-phase-4-tent',description:'Browser QA fixture',cost:250,quantity:4,displayToCustomer:true}});
 const visualCustomer=await db.customer.create({data:{organizationId:tenant.id,firstName:'CI Visual',lastName:'Customer',email:'ci-visual@example.invalid',phone:'3155550142',address:'123 Visual QA Way',city:'Minoa',state:'NY',zip:'13116',leadSource:'website'}});
 const visualOrder=await db.order.create({data:{organizationId:tenant.id,orderNumber:'CI-ORDER-1001',customerId:visualCustomer.id,status:'active',source:'staff',eventDate:new Date(),deliveryType:'delivery',deliveryAddress:'123 Visual QA Way, Minoa, NY 13116',subtotal:500,deliveryFee:50,totalAmount:550,amountPaid:200,items:{create:{itemId:phase4Item.id,quantity:2,price:250}}}});
 report.checks.push('Created isolated Phase 4 inventory, customer and order visual fixtures for CI Demo Rental 01');
 const browser=await chromium.launch({headless:true});
 try{
  const anonymous=await browser.newContext();const anon=await anonymous.newPage();
  await anon.goto('http://localhost:3000/admin');await anon.waitForURL('**/platform-login');
  report.checks.push('Unauthenticated admin navigation redirects to platform login');
  const dashboardResponse=await anon.goto('http://localhost:3000/dashboard');
  await anon.waitForURL('**/login');
  assert.ok(dashboardResponse.status()<500,`Anonymous dashboard returned ${dashboardResponse.status()}`);
  report.checks.push('Unauthenticated tenant dashboard redirects to tenant login without a server error');await anonymous.close();
  for(const viewport of [{name:'desktop',width:1440,height:1000},{name:'mobile',width:390,height:844}]){
   const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height}}),page=await context.newPage();
   page.on('pageerror',error=>report.errors.push(`${viewport.name}: ${error.message}`));
   page.on('response',response=>{if(response.url().startsWith('http://localhost:3000')&&response.status()>=500)report.errors.push(`${viewport.name}: HTTP ${response.status()} ${response.url()}`)});
   await page.goto('http://localhost:3000/platform-login');
   await page.getByPlaceholder('Platform admin username').fill(process.env.PLATFORM_ADMIN_USERNAME);
   await page.locator('input[type=password]').fill(process.env.PLATFORM_ADMIN_PASSWORD);
   await page.getByRole('button',{name:'Enter Platform Control Center'}).click();
   await page.waitForURL('**/admin',{timeout:30000});report.checks.push(`${viewport.name}: actual platform sign-in`);
   const platformHelper=page.getByRole('button',{name:'Open platform helper',exact:true});
   await platformHelper.waitFor({state:'visible'});
   const launcher=await platformHelper.boundingBox();
   assert.ok(launcher&&launcher.x>=0&&launcher.y>=0&&launcher.x+launcher.width<=viewport.width+1&&launcher.y+launcher.height<=viewport.height+1,viewport.name+': floating Helper launcher visible in viewport');
   await page.screenshot({path:`test-results/${viewport.name}-platform-helper-launcher.png`,animations:'disabled'});
   await platformHelper.click();
   const helperPanel=page.getByRole('dialog',{name:'Platform Helper',exact:true});
   await helperPanel.waitFor({state:'visible'});
   const helperBounds=await helperPanel.boundingBox();
   assert.ok(helperBounds&&helperBounds.x>=-1&&helperBounds.y>=-1&&helperBounds.x+helperBounds.width<=viewport.width+1&&helperBounds.y+helperBounds.height<=viewport.height+1,viewport.name+': platform Helper fits viewport');
   await page.screenshot({path:`test-results/${viewport.name}-platform-helper.png`,animations:'disabled'});
   const helperSearch=helperPanel.getByRole('searchbox',{name:'Search helper tools'});
   await helperPanel.getByRole('button',{name:'Payments & billing',exact:true}).click();
   await helperPanel.getByRole('button',{name:/Direct deposit missing or payout delayed/}).waitFor();
   await helperPanel.getByRole('button',{name:'All issues',exact:true}).click();
   await helperSearch.fill("customer can't book");
   await helperPanel.getByRole('button',{name:/Customer cannot complete a booking/}).click();
   const detail=helperPanel.getByRole('article',{name:'Troubleshooting guide'});
   await detail.waitFor();
   await detail.getByRole('region',{name:'Information to collect'}).waitFor();
   await detail.getByRole('checkbox').first().check();
   assert.equal(await detail.getByLabel('Reviewed troubleshooting steps').getAttribute('value'),'1');
   await detail.getByRole('region',{name:'Verify the result'}).waitFor();
   await detail.getByRole('region',{name:'When to escalate'}).waitFor();
   await page.screenshot({path:`test-results/${viewport.name}-platform-helper-playbook.png`,animations:'disabled'});
   await detail.getByRole('button',{name:'Back to guides'}).click();
   await helperSearch.fill('password');
   await helperPanel.getByRole('button',{name:/Tenant cannot sign in/}).waitFor();
   report.checks.push(viewport.name+': platform playbooks search, categories, detailed checklist, verification and escalation');

   await helperSearch.fill('no-such-tool-123');
   await helperPanel.getByText('No matching tools. Try a different search.').waitFor();
   await helperSearch.fill('Stripe invoice');
   await helperPanel.getByRole('navigation',{name:'Helper tools'}).getByRole('link',{name:/Billing & revenue/}).click();
   await page.waitForURL('**/admin/billing');await helperPanel.waitFor({state:'hidden'});
   await platformHelper.click();await helperPanel.waitFor({state:'visible'});
   assert.match(await helperPanel.innerText(),/Current workspace\s+Billing & revenue/i);
   await page.keyboard.press('Escape');await helperPanel.waitFor({state:'hidden'});
   await platformHelper.click();await helperPanel.getByRole('button',{name:'Close platform helper'}).click();await helperPanel.waitFor({state:'hidden'});
   report.checks.push(viewport.name+': platform Helper visible on overview, search, navigation, contextual guidance and keyboard dismissal');
   const paths=['/admin','/admin/organizations','/admin/users','/admin/billing','/admin/onboarding','/admin/integrations','/admin/health','/admin/analytics','/admin/alerts','/admin/communications','/admin/feature-flags','/admin/catalog-templates','/admin/security','/admin/data','/admin/settings','/admin/audit-log',`/admin/organizations/${tenant.id}`,`/admin/organizations/${tenant.id}/support`,`/admin/billing/${tenant.id}`];
   const redesigned=['/admin','/admin/users','/admin/billing','/admin/onboarding','/admin/integrations','/admin/health'];
   for(const route of paths){
    const response=await page.goto('http://localhost:3000'+route);assert.ok(response.status()<400,`${route}: ${response.status()}`);
    await page.locator('h1').first().waitFor();await page.waitForTimeout(400);
    assert.ok(!page.url().includes('platform-login'),`Unexpected sign-out on ${route}`);
    if(redesigned.includes(route)){
     const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
     assert.equal(overflow,false,`${viewport.name} document overflow on ${route}`);
     await page.screenshot({path:`test-results/${viewport.name}-${route.replaceAll('/','-')}.png`,fullPage:true});
    }
    assert.equal(await page.getByRole('button',{name:'Open platform helper',exact:true}).count(),/^\/admin\/organizations\/[^/]+\/support\/?$/.test(route)?0:1,route+': correct Helper scope');
    report.checks.push(`${viewport.name}: rendered ${route}`);
   }
   await page.goto('http://localhost:3000/admin/users?q=CI+Demo+Owner+1');
   assert.ok(await page.getByRole('heading',{name:'CI Demo Owner 1',exact:true}).isVisible());
   await page.goto('http://localhost:3000/admin/integrations?page=2');
   assert.match(await page.getByRole('navigation',{name:'Pagination'}).innerText(),/page 2 of 2/);
   await page.getByRole('button',{name:'Check providers',exact:true}).first().click();
   await page.getByText('No connected account saved.',{exact:true}).waitFor();
   report.checks.push(`${viewport.name}: tenant search, page 2, provider check with no credentials`);
   await page.goto(`http://localhost:3000/admin/billing/${tenant.id}`);
   await page.getByRole('button',{name:'Read subscription & invoices from Stripe'}).click();
   await page.getByRole('alert').filter({hasText:'No Stripe subscription is linked'}).waitFor();
   report.checks.push(`${viewport.name}: unlinked billing is not presented as paid`);
   if(viewport.name==='mobile'){
    await page.locator('summary').filter({hasText:'Open menu'}).click();
    await page.getByRole('navigation',{name:'Mobile platform navigation'}).getByRole('link',{name:'Tenant users',exact:true}).click();
    await page.waitForURL('**/admin/users');assert.equal(await page.locator('header details').getAttribute('open'),null);
    report.checks.push('Mobile menu navigates and closes on route change');
   }
   await page.goto(`http://localhost:3000/admin/organizations/${tenant.id}`);
   await page.getByRole('button',{name:'View as tenant',exact:true}).click();
   await page.waitForURL('**/dashboard',{timeout:30000});
   await page.getByRole('region',{name:'Tenant impersonation'}).waitFor();
   assert.match(await page.getByRole('region',{name:'Tenant impersonation'}).innerText(),/CI Demo Owner 1/);
   await page.screenshot({path:`test-results/${viewport.name}-tenant-support.png`,fullPage:true});
   await page.getByRole('button',{name:'Exit tenant view'}).click();await page.waitForURL(`**/admin/organizations/${tenant.id}/support`);
   report.checks.push(`${viewport.name}: tenant owner impersonation banner and exit`);
   await context.close();
  }
  assert.deepEqual(report.errors,[],'Browser/runtime errors found');
  assert.equal(await db.sentMessage.count(),0,'Browser checks must not send or queue customer messages');
  report.checks.push('No customer message records created');
 }finally{await browser.close()}
}
main().catch(error=>{report.errors.push(error.stack);process.exitCode=1}).finally(async()=>{fs.mkdirSync('test-results',{recursive:true});fs.writeFileSync('test-results/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));await db.$disconnect()});
