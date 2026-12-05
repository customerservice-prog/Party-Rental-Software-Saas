const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client'),{chromium}=require('playwright');
if(process.env.CI!=='true'||process.env.DATABASE_URL!=='postgresql://test:test@localhost:5432/test'||process.env.NEXTAUTH_URL!=='http://localhost:3000'||process.env.STRIPE_SECRET_KEY)throw Error('Launch QA must run against isolated CI without payment credentials.');
const db=new PrismaClient(),base='http://localhost:3000';
async function main(){
 const browser=await chromium.launch({headless:true});
 try {
  let previousDraft=null;
  for(const [suffix,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
   const context=await browser.newContext({viewport}),page=await context.newPage(),slug='ci-launch-'+suffix;
   const password='isolated-ci-launch-only';
   const res=await context.request.post(base+'/api/signup',{data:{businessName:'CI Launch '+suffix,slug,ownerName:'CI Owner',username:'owner',password,contactEmail:slug+'@example.invalid',requestedDomain:suffix==='desktop'?'www.example.com':''}});
   assert.equal(res.status(),200,await res.text());
   const org=await db.organization.findUniqueOrThrow({where:{slug},include:{website:true}});
   assert.ok(org.website?.draftSections);assert.equal(org.website.publishedAt,null);assert.equal(org.customDomain,null);
   const gate=await db.$queryRawUnsafe('SELECT "organizationIds" FROM "PlatformFeatureFlag" WHERE "key"=$1','storefront_require_publish');assert.ok(gate[0].organizationIds.includes(org.id));
   const initialDomain=await db.supportTicket.findFirst({where:{organizationId:org.id,category:'website',subject:{startsWith:'Domain connection: '}}});
   assert.equal(Boolean(initialDomain),suffix==='desktop');
   if(initialDomain){assert.equal(initialDomain.subject,'Domain connection: www.example.com');assert.equal(initialDomain.status,'open');}
   const before=await browser.newContext();const publicBefore=await before.newPage();await publicBefore.goto(base+'/t/'+slug);await publicBefore.getByText('Our online rental website is coming soon.',{exact:false}).waitFor();assert.equal(await publicBefore.getByRole('link',{name:'Rentals',exact:true}).count(),0);await before.close();
   assert.equal(await db.item.count({where:{organizationId:org.id}}),0);
   await page.goto(base+'/login?business='+slug+'&signup=success');
   await page.locator('input[autocomplete=username]').fill('owner');
   await page.locator('input[type=password]').fill(password);
   await page.getByRole('button',{name:'Sign in to my business'}).click();
   await page.waitForURL('**/dashboard/launch');
   assert.match(await page.locator('.tenant-parity-brand').getAttribute('href'),new RegExp('/t/'+slug+'
   await page.getByTestId('setup-count').waitFor();assert.equal(await page.getByTestId('setup-count').innerText(),'1 of 9 saved setup checks');
   await page.getByTestId('setup-draft').getByText('Saved',{exact:true}).waitFor();
   await page.getByTestId('setup-published').getByText('Needs attention').waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
   await page.getByRole('button',{name:'Open Coach help and training'}).click();
   await page.getByRole('dialog').getByRole('heading',{name:'Business Setup Center',exact:true}).waitFor();
   await page.getByRole('button',{name:'Show me on this page'}).click();
   await page.locator('[data-coach-highlight="true"]').waitFor();
   await page.getByRole('button',{name:'Return to lesson'}).click();
   await page.getByRole('button',{name:'Next step',exact:true}).click();
   await page.getByRole('heading',{name:'Check what is verified'}).waitFor();
   await page.getByRole('button',{name:'Close Coach'}).click();
   await db.organization.update({where:{id:org.id},data:{contactPhone:'3155550100',address:'100 CI Test Way',city:'Test City',state:'NY',zip:'00000'}});
   await page.reload();await page.getByTestId('setup-count').waitFor();assert.equal(await page.getByTestId('setup-count').innerText(),'2 of 9 saved setup checks');
   const trainingBefore=await context.request.get(base+'/api/training/progress');assert.equal(trainingBefore.status(),200);assert.equal((await trainingBefore.json()).progress.length,0);
   const trainingSaved=await context.request.post(base+'/api/training/progress',{data:{topicId:'home',completed:true}});assert.equal(trainingSaved.status(),200);assert.equal((await trainingSaved.json()).completed,true);
   const trainingAfter=await context.request.get(base+'/api/training/progress');assert.deepEqual((await trainingAfter.json()).progress.map(p=>p.topicId),['home']);
   await page.goto(base+'/dashboard/training');await page.getByRole('heading',{name:'Rental Business Training Academy'}).waitFor();
   await page.waitForFunction(()=>/^1 of /.test(document.querySelector('[data-testid="training-progress"]')?.textContent||''));
   assert.match(await page.getByTestId('training-progress').innerText(),/^1 of /);
   const campaignsUrl=base+'/api/marketing/campaigns',audiencesUrl=base+'/api/marketing/audiences',email=slug+'-contact@example.invalid';
   const initialDrafts=await context.request.get(campaignsUrl);assert.equal(initialDrafts.status(),200);assert.equal((await initialDrafts.json()).campaigns.length,0);
   await db.customer.create({data:{organizationId:org.id,firstName:'CI',lastName:'Marketing',email,leadSource:'website'}});
   const preview=async(excludedEmails=[])=>{const response=await context.request.post(campaignsUrl,{data:{action:'preview',excludeUpcoming:false,excludedEmails}});assert.equal(response.status(),200,await response.text());return response.json();};
   assert.equal((await preview()).eligibleCount,0);
   const consent=await context.request.post(audiencesUrl,{data:{email,status:'opted_in',evidence:'Isolated CI fixture consent'}});assert.equal(consent.status(),200,await consent.text());
   assert.equal((await preview()).eligibleCount,1);assert.equal((await preview([email])).eligibleCount,0);
   const draftData={action:'save',name:'CI campaign '+suffix,subject:'CI draft',body:'Isolated draft, never sent',excludeUpcoming:false,excludedEmails:[]};
   const saved=await context.request.post(campaignsUrl,{data:draftData});assert.equal(saved.status(),200,await saved.text());const draft=(await saved.json()).campaign;
   assert.equal(draft.organizationId,org.id);
   if(previousDraft){const foreign=await context.request.post(campaignsUrl,{data:{...draftData,id:previousDraft.id,expectedUpdatedAt:previousDraft.updatedAt}});assert.equal(foreign.status(),409);const remove=await context.request.post(campaignsUrl,{data:{action:'delete',id:previousDraft.id}});assert.equal(remove.status(),404);}
   const optOut=await context.request.post(audiencesUrl,{data:{email,status:'opted_out',evidence:'Isolated CI fixture opt out'}});assert.equal(optOut.status(),200,await optOut.text());assert.equal((await preview()).eligibleCount,0);
   assert.equal(await db.sentMessage.count({where:{organizationId:org.id}}),0);
   previousDraft=draft;
   const publish=await context.request.post(base+'/api/website',{data:{action:'publish'}});assert.equal(publish.status(),200,await publish.text());assert.ok((await publish.json()).publishedAt);
   const anonymous=await browser.newContext();const publicPage=await anonymous.newPage();
   const homepage=await publicPage.goto(base+'/t/'+slug);assert.equal(homepage.status(),200);
   const rentalsHref=await publicPage.getByRole('link',{name:'Rentals',exact:true}).first().getAttribute('href');assert.equal(rentalsHref,'/t/'+slug+'/book');
   await publicPage.goto(base+rentalsHref);await publicPage.getByRole('heading',{name:'CI Launch '+suffix,exact:true}).waitFor();
   await anonymous.close();await context.close();
  }
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
));
   const domainCard=page.getByTestId('domain-setup-card');await domainCard.waitFor();
   assert.equal(await domainCard.getByTestId('included-domain').getAttribute('href'),'https://'+slug+'.partyrentalcrm.com');
   if(initialDomain){await domainCard.getByText('Domain connection: www.example.com',{exact:true}).waitFor();}else{
    await domainCard.getByLabel('Domain you own').fill('rental.example.org');
    await domainCard.getByRole('button',{name:'Request domain connection'}).click();
    await domainCard.getByText('Domain request submitted to our hosting team.').waitFor();
    const ticket=await db.supportTicket.findFirst({where:{organizationId:org.id,subject:'Domain connection: rental.example.org'}});assert.ok(ticket);assert.equal(ticket.openedByStaff,false);
    assert.equal((await db.organization.findUniqueOrThrow({where:{id:org.id}})).customDomain,null);
   }
   await page.screenshot({path:'test-results/hosted-onboarding-'+suffix+'.png',fullPage:true});
   await page.getByTestId('setup-count').waitFor();assert.equal(await page.getByTestId('setup-count').innerText(),'1 of 9 saved setup checks');
   await page.getByTestId('setup-draft').getByText('Saved',{exact:true}).waitFor();
   await page.getByTestId('setup-published').getByText('Needs attention').waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
   await page.getByRole('button',{name:'Open Coach help and training'}).click();
   await page.getByRole('dialog').getByRole('heading',{name:'Business Setup Center',exact:true}).waitFor();
   await page.getByRole('button',{name:'Show me on this page'}).click();
   await page.locator('[data-coach-highlight="true"]').waitFor();
   await page.getByRole('button',{name:'Return to lesson'}).click();
   await page.getByRole('button',{name:'Next step',exact:true}).click();
   await page.getByRole('heading',{name:'Check what is verified'}).waitFor();
   await page.getByRole('button',{name:'Close Coach'}).click();
   await db.organization.update({where:{id:org.id},data:{contactPhone:'3155550100',address:'100 CI Test Way',city:'Test City',state:'NY',zip:'00000'}});
   await page.reload();await page.getByTestId('setup-count').waitFor();assert.equal(await page.getByTestId('setup-count').innerText(),'2 of 9 saved setup checks');
   const trainingBefore=await context.request.get(base+'/api/training/progress');assert.equal(trainingBefore.status(),200);assert.equal((await trainingBefore.json()).progress.length,0);
   const trainingSaved=await context.request.post(base+'/api/training/progress',{data:{topicId:'home',completed:true}});assert.equal(trainingSaved.status(),200);assert.equal((await trainingSaved.json()).completed,true);
   const trainingAfter=await context.request.get(base+'/api/training/progress');assert.deepEqual((await trainingAfter.json()).progress.map(p=>p.topicId),['home']);
   await page.goto(base+'/dashboard/training');await page.getByRole('heading',{name:'Rental Business Training Academy'}).waitFor();
   await page.waitForFunction(()=>/^1 of /.test(document.querySelector('[data-testid="training-progress"]')?.textContent||''));
   assert.match(await page.getByTestId('training-progress').innerText(),/^1 of /);
   const campaignsUrl=base+'/api/marketing/campaigns',audiencesUrl=base+'/api/marketing/audiences',email=slug+'-contact@example.invalid';
   const initialDrafts=await context.request.get(campaignsUrl);assert.equal(initialDrafts.status(),200);assert.equal((await initialDrafts.json()).campaigns.length,0);
   await db.customer.create({data:{organizationId:org.id,firstName:'CI',lastName:'Marketing',email,leadSource:'website'}});
   const preview=async(excludedEmails=[])=>{const response=await context.request.post(campaignsUrl,{data:{action:'preview',excludeUpcoming:false,excludedEmails}});assert.equal(response.status(),200,await response.text());return response.json();};
   assert.equal((await preview()).eligibleCount,0);
   const consent=await context.request.post(audiencesUrl,{data:{email,status:'opted_in',evidence:'Isolated CI fixture consent'}});assert.equal(consent.status(),200,await consent.text());
   assert.equal((await preview()).eligibleCount,1);assert.equal((await preview([email])).eligibleCount,0);
   const draftData={action:'save',name:'CI campaign '+suffix,subject:'CI draft',body:'Isolated draft, never sent',excludeUpcoming:false,excludedEmails:[]};
   const saved=await context.request.post(campaignsUrl,{data:draftData});assert.equal(saved.status(),200,await saved.text());const draft=(await saved.json()).campaign;
   assert.equal(draft.organizationId,org.id);
   if(previousDraft){const foreign=await context.request.post(campaignsUrl,{data:{...draftData,id:previousDraft.id,expectedUpdatedAt:previousDraft.updatedAt}});assert.equal(foreign.status(),409);const remove=await context.request.post(campaignsUrl,{data:{action:'delete',id:previousDraft.id}});assert.equal(remove.status(),404);}
   const optOut=await context.request.post(audiencesUrl,{data:{email,status:'opted_out',evidence:'Isolated CI fixture opt out'}});assert.equal(optOut.status(),200,await optOut.text());assert.equal((await preview()).eligibleCount,0);
   assert.equal(await db.sentMessage.count({where:{organizationId:org.id}}),0);
   previousDraft=draft;
   const anonymous=await browser.newContext();const publicPage=await anonymous.newPage();
   const homepage=await publicPage.goto(base+'/t/'+slug);assert.equal(homepage.status(),200);
   const rentalsHref=await publicPage.getByRole('link',{name:'Rentals',exact:true}).first().getAttribute('href');assert.equal(rentalsHref,'/t/'+slug+'/book');
   await publicPage.goto(base+rentalsHref);await publicPage.getByRole('heading',{name:'CI Launch '+suffix,exact:true}).waitFor();
   await anonymous.close();await context.close();
  }
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
