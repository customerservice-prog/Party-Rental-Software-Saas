const assert=require('node:assert/strict'),{PrismaClient}=require('@prisma/client'),bcrypt=require('bcryptjs'),{chromium}=require('playwright');
if(process.env.CI!=='true'||process.env.DATABASE_URL!=='postgresql://test:test@localhost:5432/test'||process.env.NEXTAUTH_URL!=='http://localhost:3000'||process.env.STRIPE_SECRET_KEY)throw Error('Support Center QA requires isolated localhost CI without payment credentials.');

// End-to-end Support Center: a tenant owner reports a problem with a
// screenshot, an employee and another company cannot see it, platform support
// adds an internal note and replies, the owner sees only the reply, marks it
// solved and rates it. Disposable CI database only; nothing is emailed.
const db=new PrismaClient(),base='http://localhost:3000',password='isolated-support-fixture-password';
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
const SUBJECT='CI: bounce house shows unavailable',NOTE='CI internal note: check quantity and booking blocks.',REPLY='CI reply: the item quantity was 0. Set it to 2 and it books now.';

async function main(){
 const browser=await chromium.launch({headless:true});
 try{
  const hash=await bcrypt.hash(password,10),orgs={};
  for(const suffix of ['alpha','bravo']){
   orgs[suffix]=await db.organization.create({data:{name:'CI Support '+suffix,slug:'ci-support-'+suffix,status:'active',planTier:'starter',autoConfirmationEnabled:false,autoReminderEnabled:false,autoBalanceReminderEnabled:false,users:{create:{name:'Support owner '+suffix,username:'owner',password:hash,role:'owner'}}}});
  }
  await db.user.create({data:{organizationId:orgs.alpha.id,username:'frontdesk',name:'Front desk',role:'staff',password:hash}});
  async function tenantLogin(ctx,slug,username){
   const page=await ctx.newPage();await page.goto(base+'/login?business='+slug);
   await page.locator('input[autocomplete=username]').fill(username);await page.locator('input[type=password]').fill(password);
   await page.getByRole('button',{name:'Sign in to my business'}).click();await page.waitForURL('**/dashboard');
   return page;
  }

  // 1. Owner reports a problem with a screenshot (mobile width).
  const ownerCtx=await browser.newContext({viewport:{width:390,height:844}}),owner=await tenantLogin(ownerCtx,orgs.alpha.slug,'owner');
  assert.ok(await owner.locator('a[href="/dashboard/help"]').count()>0,'Help & Support is linked from the tenant header');
  await owner.goto(base+'/dashboard/help');
  await owner.getByText('An employee cannot sign in').waitFor();
  await owner.getByRole('button',{name:/Report a problem/}).click();
  await owner.locator('select[name=category]').selectOption('inventory');
  await owner.locator('input[name=subject]').fill(SUBJECT);
  await owner.locator('textarea[name=body]').fill('Customers see the castle bounce house as unavailable on every date.');
  await owner.locator('input[name=files]').setInputFiles({name:'screenshot.png',mimeType:'image/png',buffer:PNG});
  await owner.getByRole('button',{name:'Send request'}).click();
  await owner.getByText(/Thanks! Request #\d+ was sent/).waitFor();
  const ticket=await db.supportTicket.findFirstOrThrow({where:{organizationId:orgs.alpha.id,subject:SUBJECT}});
  assert.equal(ticket.status,'open');assert.equal(ticket.category,'inventory');assert.equal(ticket.staffUnread,true);
  const attachment=await db.supportAttachment.findFirstOrThrow({where:{ticketId:ticket.id}});
  assert.equal(attachment.contentType,'image/png');

  // 2. An employee of the same company and another company cannot see it.
  const staffCtx=await browser.newContext(),staff=await tenantLogin(staffCtx,orgs.alpha.slug,'frontdesk');
  await staff.goto(base+'/dashboard/help');await staff.getByText("You haven't sent any support requests yet.").waitFor();
  assert.equal(await staff.getByText(SUBJECT).count(),0);
  assert.equal((await staffCtx.request.get(base+'/api/support/tickets/'+ticket.id)).status(),404);
  const otherCtx=await browser.newContext(),other=await tenantLogin(otherCtx,orgs.bravo.slug,'owner');
  assert.equal((await otherCtx.request.get(base+'/api/support/tickets/'+ticket.id)).status(),404);
  assert.equal((await otherCtx.request.get(base+'/api/support/attachments/'+attachment.id)).status(),404);
  const otherList=await (await otherCtx.request.get(base+'/api/support/tickets')).json();
  assert.equal(JSON.stringify(otherList).includes(SUBJECT),false);
  await other.close();await staffCtx.close();await otherCtx.close();

  // 3. Platform support finds it, sees the screenshot, adds a note and replies.
  const adminCtx=await browser.newContext({viewport:{width:1440,height:900}}),admin=await adminCtx.newPage();
  await admin.goto(base+'/platform-login');await admin.getByPlaceholder('Platform admin username').fill(process.env.PLATFORM_ADMIN_USERNAME);await admin.locator('input[type=password]').fill(process.env.PLATFORM_ADMIN_PASSWORD);await admin.getByRole('button',{name:'Enter Platform Control Center'}).click();await admin.waitForURL('**/admin');
  await admin.goto(base+'/admin/support');
  await admin.getByText(SUBJECT).first().click();
  await admin.waitForURL('**/admin/support/'+ticket.id);
  const shot=await adminCtx.request.get(base+'/api/admin/support/attachments/'+attachment.id);
  assert.equal(shot.status(),200);assert.equal(shot.headers()['content-type'],'image/png');assert.equal(shot.headers()['x-content-type-options'],'nosniff');
  await admin.getByRole('button',{name:'Internal note'}).click();
  await admin.getByPlaceholder('Only the platform team can see internal notes.').fill(NOTE);
  await admin.getByRole('button',{name:'Save note'}).click();
  await admin.getByText('Internal note saved. The tenant cannot see it.').waitFor();
  await admin.locator('ol > li').filter({hasText:NOTE}).waitFor();
  await admin.getByRole('button',{name:'Reply to tenant'}).click();
  await admin.getByPlaceholder('Write your reply to the tenant…').fill(REPLY);
  await admin.getByRole('button',{name:'Send reply'}).click();
  await admin.getByText('Reply sent. The tenant will see it in Help & Support.').waitFor();
  await admin.locator('ol > li').filter({hasText:REPLY}).waitFor();
  const messages=await db.supportMessage.findMany({where:{ticketId:ticket.id},orderBy:{createdAt:'asc'}});
  assert.equal(messages.length,3);assert.equal(messages[1].internal,true);assert.equal(messages[2].internal,false);
  const replied=await db.supportTicket.findUniqueOrThrow({where:{id:ticket.id}});
  assert.equal(replied.status,'pending');assert.equal(replied.tenantUnread,true);assert.ok(replied.firstResponseAt);

  // 4. The owner sees the reply but never the internal note, then resolves and rates.
  await owner.goto(base+'/dashboard/help');
  await owner.getByText('NEW REPLY',{exact:true}).waitFor();
  await owner.getByText(SUBJECT).click();
  await owner.locator('ol > li').filter({hasText:REPLY}).waitFor();
  assert.equal(await owner.getByText(NOTE).count(),0,'internal notes never reach the tenant');
  const ownerJson=await (await ownerCtx.request.get(base+'/api/support/tickets/'+ticket.id)).text();
  assert.equal(ownerJson.includes(NOTE),false);
  await owner.getByRole('button',{name:'My problem is solved'}).click();
  await owner.getByText('Marked as resolved').waitFor();
  await owner.getByRole('radiogroup',{name:'Rate support from 1 to 5'}).getByRole('radio',{name:'5 out of 5'}).click();
  await owner.getByRole('button',{name:'Send rating'}).click();
  await owner.getByText('Thanks for your feedback!').waitFor();
  const finished=await db.supportTicket.findUniqueOrThrow({where:{id:ticket.id}});
  assert.equal(finished.status,'resolved');assert.equal(finished.satisfaction,5);assert.ok(finished.resolvedAt);

  // 5. Metrics come from the recorded ticket; nothing was emailed.
  const queue=await (await adminCtx.request.get(base+'/api/admin/support/tickets?status=all')).json();
  assert.equal(queue.metrics.satisfactionAverage,5);assert.ok(queue.metrics.resolvedLast30>=1);
  assert.equal(await db.sentMessage.count({where:{organizationId:{in:[orgs.alpha.id,orgs.bravo.id]}}}),0);
  const audit=await db.auditLog.findMany({where:{organizationId:orgs.alpha.id,action:{contains:'support'}},select:{action:true}});
  assert.ok(audit.some((a)=>a.action==='tenant.support.ticket_created'),JSON.stringify(audit));
  await adminCtx.close();await ownerCtx.close();
  console.log('Support Center: tenant request with screenshot, employee and cross-company isolation, internal notes hidden, reply, resolve, rating and metrics verified.');
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
