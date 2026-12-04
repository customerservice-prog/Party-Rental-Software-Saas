const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client'),{chromium}=require('playwright');
if(process.env.CI!=='true'||process.env.DATABASE_URL!=='postgresql://test:test@localhost:5432/test'||process.env.NEXTAUTH_URL!=='http://localhost:3000'||process.env.STRIPE_SECRET_KEY)throw Error('Launch QA must run against isolated CI without payment credentials.');
const db=new PrismaClient(),base='http://localhost:3000';
async function main(){
 const browser=await chromium.launch({headless:true});
 try {
  for(const [suffix,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
   const context=await browser.newContext({viewport}),page=await context.newPage(),slug='ci-launch-'+suffix;
   const password='isolated-ci-launch-only';
   const res=await context.request.post(base+'/api/signup',{data:{businessName:'CI Launch '+suffix,slug,ownerName:'CI Owner',username:'owner',password,contactEmail:slug+'@example.invalid'}});
   assert.equal(res.status(),200,await res.text());
   const org=await db.organization.findUniqueOrThrow({where:{slug},include:{website:true}});
   assert.ok(org.website?.draftSections);assert.equal(org.website.publishedAt,null);
   assert.equal(await db.item.count({where:{organizationId:org.id}}),0);
   await page.goto(base+'/login?business='+slug+'&signup=success');
   await page.locator('input[autocomplete=username]').fill('owner');
   await page.locator('input[type=password]').fill(password);
   await page.getByRole('button',{name:'Sign in to my business'}).click();
   await page.waitForURL('**/dashboard');
   assert.match(await page.locator('.tenant-parity-brand').getAttribute('href'),new RegExp('/t/'+slug+'$'));
   await page.getByRole('link',{name:'Open setup center'}).click();
   await page.waitForURL('**/dashboard/launch');
   await page.getByTestId('setup-count').waitFor();assert.equal(await page.getByTestId('setup-count').innerText(),'1 of 9 saved setup checks');
   await page.getByTestId('setup-draft').getByText('Saved',{exact:true}).waitFor();
   await page.getByTestId('setup-published').getByText('Needs attention').waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
   await page.getByRole('button',{name:'Open Coach help and training'}).click();
   await page.getByRole('dialog').getByRole('heading',{name:'Business Setup Center',exact:true}).waitFor();
   await page.getByRole('button',{name:'Next step',exact:true}).click();
   await page.getByRole('heading',{name:'Check what is verified'}).waitFor();
   await page.getByRole('button',{name:'Close Coach'}).click();
   await db.organization.update({where:{id:org.id},data:{contactPhone:'3155550100',address:'100 CI Test Way',city:'Test City',state:'NY',zip:'00000'}});
   await page.reload();await page.getByTestId('setup-count').waitFor();assert.equal(await page.getByTestId('setup-count').innerText(),'2 of 9 saved setup checks');
   await context.close();
  }
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
