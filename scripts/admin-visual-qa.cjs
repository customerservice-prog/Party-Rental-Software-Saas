// Visual and interaction coverage against the local CI app only.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
if(process.env.CI!=='true'||process.env.DATABASE_URL!=='postgresql://test:test@localhost:5432/test'||process.env.NEXTAUTH_URL!=='http://localhost:3000')throw Error('Visual checks are restricted to the local CI environment.');
if(process.env.STRIPE_SECRET_KEY)throw Error('Live provider credentials are prohibited in visual QA.');
const report={environment:'Local CI fixtures — not production data',checks:[],errors:[]};
const out='test-results/visual';fs.mkdirSync(out,{recursive:true});
async function main(){
 const browser=await chromium.launch({headless:true});
 try{
  for(const viewport of [{name:'wide',width:1440,height:1000},{name:'tablet',width:768,height:1024},{name:'narrow',width:360,height:800}]){
   const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},reducedMotion:'reduce'}),page=await context.newPage();
   page.on('pageerror',error=>report.errors.push(`${viewport.name}: ${error.message}`));
   page.on('response',response=>{if(response.url().startsWith('http://localhost:3000')&&response.status()>=500)report.errors.push(`${viewport.name}: HTTP ${response.status()} ${response.url()}`)});
   async function inspect(route,label){
    const target='http://localhost:3000'+route;
    const response=await page.goto(target);
    if(response)assert.ok(response.status()<400,`${route}: HTTP ${response.status()}`);
    else {
      const expected=new URL(target);
      const actual=new URL(page.url());
      assert.equal(actual.pathname,expected.pathname,`${route}: navigation did not reach expected path`);
      assert.equal(actual.hash,expected.hash,`${route}: navigation did not reach expected hash`);
    }
    await page.waitForTimeout(350);
    const overflow=await page.evaluate(()=>({width:innerWidth,document:document.documentElement.scrollWidth}));
    assert.ok(overflow.document<=overflow.width+1,`${viewport.name}: horizontal page overflow on ${route}: ${JSON.stringify(overflow)}`);
    await page.screenshot({path:`${out}/${viewport.name}-${label}.png`,fullPage:true,animations:'disabled'});
    report.checks.push(`${viewport.name}: ${route} rendered without document overflow`);
   }
   for(const [route,label] of [['/','homepage'],['/demo','tour'],['/features','features'],['/pricing','pricing'],['/signup','signup'],['/login','tenant-login']])await inspect(route,label);
   if(viewport.width<1024){
    await page.goto('http://localhost:3000/');await page.getByRole('button',{name:'Open menu',exact:true}).click();
    await page.getByRole('navigation',{name:'Mobile navigation',exact:true}).getByRole('link',{name:'Features',exact:true}).click();
    await page.waitForURL('**/features');assert.equal(await page.getByRole('button',{name:'Open menu',exact:true}).getAttribute('aria-expanded'),'false');
    report.checks.push(`${viewport.name}: public navigation opens, navigates and closes`);
   }
   await page.goto('http://localhost:3000/platform-login');
   await page.getByPlaceholder('Platform admin username').fill(process.env.PLATFORM_ADMIN_USERNAME);
   await page.locator('input[type=password]').fill(process.env.PLATFORM_ADMIN_PASSWORD);
   await page.getByRole('button',{name:'Enter Platform Control Center'}).click();await page.waitForURL('**/admin');
   const paths=['/admin','/admin/organizations','/admin/users','/admin/billing','/admin/onboarding','/admin/analytics','/admin/health','/admin/integrations','/admin/alerts','/admin/communications','/admin/catalog-templates','/admin/feature-flags','/admin/security','/admin/data','/admin/settings','/admin/audit-log'];
   for(const route of paths)await inspect(route,route.slice(1).replaceAll('/','-'));
   await page.getByRole('button',{name:'Find a tool',exact:false}).click();
   await page.getByRole('dialog',{name:'Find a platform tool'}).waitFor();
   await page.getByRole('searchbox',{name:'Search platform tools'}).fill('billing');
   await page.getByRole('navigation',{name:'Tool search results'}).getByRole('link',{name:/Billing & revenue/}).click();
   await page.waitForURL('**/admin/billing');assert.equal(await page.getByRole('dialog',{name:'Find a platform tool'}).count(),0);
   await page.getByRole('button',{name:'Find a tool',exact:false}).waitFor();await page.waitForTimeout(150);await page.keyboard.press('Control+k');await page.getByRole('dialog',{name:'Find a platform tool'}).waitFor();await page.keyboard.press('Escape');
   assert.equal(await page.getByRole('dialog',{name:'Find a platform tool'}).count(),0);
   report.checks.push(`${viewport.name}: tool search navigates; Ctrl+K and Escape work`);
   await page.goto('http://localhost:3000/admin/organizations?q=CI%20DEMO%20Rental%2001');
   await page.getByTestId('tenant-control-center').waitFor();
   await page.getByRole('heading',{name:'Tenant control center',exact:true}).waitFor();
   await page.getByRole('navigation',{name:'Tenant review filters'}).waitFor();
   if(viewport.width<640){assert.equal(await page.locator('table').first().getAttribute('data-admin-cards'),'true');assert.ok(await page.locator('td[data-label="Organization"]').count()>0);report.checks.push(`${viewport.name}: organization table has labeled mobile cards`);}
   const phase4TenantRow=page.locator('tbody tr').filter({hasText:'CI DEMO Rental 01'}).first();
   const accountHref=await phase4TenantRow.getByRole('link',{name:'CI DEMO Rental 01',exact:true}).getAttribute('href');
   assert.ok(accountHref&&accountHref.startsWith('/admin/organizations/'));
   await inspect(accountHref+'/support','platform-tenant-support-v2');
   await page.getByTestId('support-workspace-v2').waitFor();
   const helperButton=page.getByRole('button',{name:'Open tenant helper',exact:true});
   await helperButton.click();
   const helperDialog=page.getByRole('dialog',{name:'Tenant Helper',exact:true});
   await helperDialog.waitFor({state:'visible'});
   const helperProgress=helperDialog.getByLabel('Recorded setup milestones',{exact:true});
   const workspaceProgress=page.locator('progress[aria-label="Tenant setup completion"]');
   assert.equal(Number(await helperProgress.getAttribute('max')),7);
   assert.equal(Math.round(Number(await helperProgress.getAttribute('value'))/7*100),Number(await workspaceProgress.getAttribute('value')));
   const bounds=await helperDialog.boundingBox();
   assert.ok(bounds&&bounds.x>=-1&&bounds.y>=-1&&bounds.x+bounds.width<=viewport.width+1&&bounds.y+bounds.height<=viewport.height+1,viewport.name+': helper drawer fits viewport');
   assert.equal(await helperDialog.getByRole('list',{name:'Tenant setup checklist'}).getByRole('listitem').count(),7);
   await page.screenshot({path:`${out}/${viewport.name}-platform-tenant-helper.png`,animations:'disabled'});
   await helperDialog.getByRole('button',{name:/^Troubleshoot/}).click();
   await helperDialog.locator('[aria-label="Tenant troubleshooting signals"]').waitFor();
   await page.screenshot({path:`${out}/${viewport.name}-platform-tenant-helper-troubleshoot.png`,animations:'disabled'});
   const refreshed=page.waitForResponse(response=>response.url().includes('/api/admin/organizations/')&&response.url().endsWith('/support')&&response.request().method()==='GET');
   await helperDialog.getByRole('button',{name:'Refresh account checks',exact:true}).click();
   assert.equal((await refreshed).status(),200);
   await helperDialog.getByRole('button',{name:'Refresh account checks',exact:true}).waitFor();
   await page.keyboard.press('Escape');
   await helperDialog.waitFor({state:'hidden'});
   await helperButton.click();
   await helperDialog.getByRole('button',{name:'Close tenant helper'}).click();
   await helperDialog.waitFor({state:'hidden'});
   await helperButton.click();
   await helperDialog.getByRole('link',{name:'Tenant diagnostics',exact:true}).click();
   await page.waitForURL('**/diagnostics');
   assert.equal(await page.getByRole('button',{name:'Open tenant helper',exact:true}).count(),0);
   await page.goto('http://localhost:3000'+accountHref+'/support');
   await page.getByTestId('support-workspace-v2').waitFor();
   report.checks.push(viewport.name+': floating tenant helper checklist, troubleshooting, refresh, dismissal and tenant-scoped navigation');

   const accountNav=page.getByRole('navigation',{name:'Tenant account controls'});
   await accountNav.getByRole('link',{name:/Billing & invoices/}).click();
   await page.waitForURL('**/admin/billing/*');
   await page.getByRole('button',{name:'Read subscription & invoices from Stripe'}).waitFor();
   await accountNav.getByRole('link',{name:/Feature access/}).click();
   await page.getByRole('heading',{name:'Feature assignments',exact:true}).waitFor();
   await accountNav.getByRole('link',{name:/Users & support/}).click();
   await page.getByRole('button',{name:'View as tenant owner'}).waitFor();
   await page.getByRole('button',{name:'Reset password',exact:true}).first().click();
   await page.getByLabel('Temporary password',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Cancel',exact:true}).click();
   await page.getByRole('button',{name:'View as tenant owner'}).click();await page.waitForURL('**/dashboard');
   for(const [route,label] of [
    ['/dashboard','workspace'],
    ['/dashboard/orders','orders'],
    ['/dashboard/customers','customers'],
    ['/dashboard/inventory','inventory'],
    ['/dashboard/categories','categories'],
    ['/dashboard/inventory/new','new-item'],
    ['/dashboard/deliveries','delivery'],
    ['/dashboard/deliveries/product-status-report','product-status'],
    ['/dashboard/deliveries/product-attention-report','product-attention'],
    ['/dashboard/deliveries/print-invoices','print-invoices'],
    ['/dashboard/deliveries/print-contracts','print-contracts'],
    ['/dashboard/deliveries/truck-tracker','truck-tracker'],
    ['/dashboard/rainchecks','rainchecks'],
    ['/dashboard/scheduling','scheduling'],
    ['/dashboard/do-not-rent','do-not-rent'],
    ['/dashboard/reports','reports-library'],
    ['/dashboard/reports/overview','reports-detail'],
    ['/dashboard/analytics','analytics'],
    ['/dashboard/marketing','marketing'],
    ['/dashboard/marketing/campaigns','marketing-campaigns'],
    ['/dashboard/marketing/scheduler','marketing-scheduler'],
    ['/dashboard/marketing/campaigns-builder','marketing-builder-gap'],
    ['/dashboard/website','website-builder'],
    ['/dashboard/settings','settings-hub'],
    ['/dashboard/settings/business','settings-business'],
    ['/dashboard/settings/business#company-info','settings-company-info'],
    ['/dashboard/settings/business#order-pricing','settings-order-pricing'],
    ['/dashboard/settings/business#closed-dates','settings-closed-dates'],
    ['/dashboard/settings/google-integration','settings-google-integration-gap'],
    ['/dashboard/settings/navigation-editor','settings-navigation-editor'],
   ])await inspect(route,'tenant-'+label);
   await page.goto('http://localhost:3000/dashboard');
   const populatedDay=page.getByRole('button',{name:/Open orders for/}).filter({has:page.locator('text=1 delivery')}).first();
   if(await populatedDay.count()){
     await populatedDay.click();
     await page.getByRole('heading',{name:/Orders for/}).waitFor();
     await page.screenshot({path:`${out}/${viewport.name}-tenant-home-day-orders.png`,fullPage:true,animations:'disabled'});
     assert.ok(await page.getByRole('link',{name:'CI Visual Customer',exact:true}).isVisible());
     await page.getByRole('button',{name:'Close day orders'}).click();
   }
   await page.goto('http://localhost:3000/dashboard/inventory');
   const itemLink=page.getByRole('link',{name:'CI Phase 4 Tent',exact:true});
   await itemLink.waitFor();
   const itemHref=await itemLink.getAttribute('href');
   assert.ok(itemHref&&itemHref.startsWith('/dashboard/inventory/'),'Dedicated item workspace link is missing');
   await inspect(itemHref,'tenant-item-workspace');
   await page.goto('http://localhost:3000/dashboard/customers');
   const customerHref=await page.getByRole('link',{name:'CI Visual Customer',exact:true}).getAttribute('href');
   assert.ok(customerHref&&customerHref.startsWith('/dashboard/customers/'),'Customer detail link is missing');
   await inspect(customerHref,'tenant-customer-detail');
   await page.getByText('Contacts, Credits & Rainchecks',{exact:true}).waitFor();
   report.checks.push(viewport.name+': customer detail keeps contacts and credits in the main workspace');
   await page.goto('http://localhost:3000/dashboard');
   if(viewport.width>=1024){
     const nav=page.getByRole('navigation',{name:'Tenant navigation'});
     for(const label of ['Home','Edit Website','Admin','Scheduling','Customers','Do Not Rent','Delivery','Reports','Analytics','Marketing']) await nav.getByRole('link',{name:label,exact:true}).waitFor();
     assert.equal(await page.locator('.tenant-parity-more').count(),0,'Desktop tenant navigation should not add a More tab that Friendly admin does not have');
   }else{
     await page.getByRole('button',{name:'Toggle menu'}).click();
     const mobileMenu=page.locator('#tenant-mobile-menu');
     for(const label of ['Home','Edit Website','Admin','Scheduling','Customers','Do Not Rent','Delivery','Reports','Analytics','Marketing']) await mobileMenu.getByRole('link',{name:label,exact:true}).waitFor();
     await page.getByRole('button',{name:'Toggle menu'}).click();
   }
   await page.getByRole('region',{name:'Daily rental tools'}).waitFor();
   await page.getByRole('link',{name:'Daily shortcut: Walk-in Order'}).waitFor();
   const allTools=page.locator('details').filter({hasText:'All tools'});
   await allTools.locator('summary').click();
   await allTools.getByRole('link',{name:'Orders',exact:true}).waitFor();
   await allTools.getByRole('link',{name:'Items',exact:true}).waitFor();
   await allTools.getByRole('textbox',{name:'Search all tools'}).fill('Packing Lists');
   await allTools.getByRole('link',{name:'Packing Lists',exact:true}).waitFor();
   assert.equal(await allTools.getByRole('link',{name:'Orders',exact:true}).count(),0);
   await allTools.getByRole('textbox',{name:'Search all tools'}).fill('');
   report.checks.push(viewport.name+': Friendly-style ten-tab navigation plus Home all-tools hub rendered');
   await page.goto('http://localhost:3000/dashboard/website');
   await page.getByText('Website tools',{exact:true}).waitFor();
   await page.getByRole('link',{name:'Inventory',exact:true}).waitFor();
   report.checks.push(viewport.name+': website builder exposes real management tools');
   await page.goto('http://localhost:3000/dashboard/orders');
   const orderHref=await page.getByRole('link',{name:'CI-ORDER-1001',exact:true}).getAttribute('href');
   assert.ok(orderHref&&orderHref.startsWith('/dashboard/orders/'),'Order detail link is missing');
   await inspect(orderHref,'tenant-order-detail');
   report.checks.push(viewport.name+': Friendly parity tenant routes and populated detail screens rendered');
   await page.getByRole('region',{name:'Tenant impersonation'}).waitFor();await page.getByRole('button',{name:'Exit tenant view'}).click();await page.waitForURL('**/support');
   report.checks.push(`${viewport.name}: tenant workspace, core directories and support exit`);
   await context.close();
  }
  assert.deepEqual(report.errors,[],'Browser runtime errors were recorded');
 }finally{await browser.close()}
}
main().catch(error=>{report.errors.push(error.stack);process.exitCode=1}).finally(()=>{fs.writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));});
