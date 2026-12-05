// Additive Support Center storage. Creates tables only when missing and seeds
// platform-owned help articles once (existing articles are never changed).
// No tenant records, credentials or provider settings are modified.
const {PrismaClient}=require('@prisma/client');const {randomUUID}=require('node:crypto');const db=new PrismaClient();

const TABLES=[
 `CREATE TABLE IF NOT EXISTS "SupportTicket" ("id" TEXT PRIMARY KEY,"number" SERIAL NOT NULL,"organizationId" TEXT NOT NULL,"createdByUserId" TEXT,"createdByName" TEXT NOT NULL,"openedByStaff" BOOLEAN NOT NULL DEFAULT false,"subject" TEXT NOT NULL,"category" TEXT NOT NULL,"area" TEXT,"priority" TEXT NOT NULL DEFAULT 'normal',"status" TEXT NOT NULL DEFAULT 'open',"assignedToUserId" TEXT,"tenantUnread" BOOLEAN NOT NULL DEFAULT false,"staffUnread" BOOLEAN NOT NULL DEFAULT true,"firstResponseAt" TIMESTAMP(3),"lastTenantMessageAt" TIMESTAMP(3),"lastStaffMessageAt" TIMESTAMP(3),"resolvedAt" TIMESTAMP(3),"closedAt" TIMESTAMP(3),"reopenCount" INTEGER NOT NULL DEFAULT 0,"satisfaction" INTEGER,"satisfactionComment" TEXT,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL)`,
 `CREATE UNIQUE INDEX IF NOT EXISTS "SupportTicket_number_key" ON "SupportTicket"("number")`,
 `CREATE INDEX IF NOT EXISTS "SupportTicket_organizationId_createdAt_idx" ON "SupportTicket"("organizationId","createdAt")`,
 `CREATE INDEX IF NOT EXISTS "SupportTicket_status_updatedAt_idx" ON "SupportTicket"("status","updatedAt")`,
 `CREATE INDEX IF NOT EXISTS "SupportTicket_assignedToUserId_status_idx" ON "SupportTicket"("assignedToUserId","status")`,
 `CREATE TABLE IF NOT EXISTS "SupportMessage" ("id" TEXT PRIMARY KEY,"ticketId" TEXT NOT NULL,"authorType" TEXT NOT NULL,"authorUserId" TEXT,"authorName" TEXT NOT NULL,"body" TEXT NOT NULL,"internal" BOOLEAN NOT NULL DEFAULT false,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
 `CREATE INDEX IF NOT EXISTS "SupportMessage_ticketId_createdAt_idx" ON "SupportMessage"("ticketId","createdAt")`,
 `CREATE TABLE IF NOT EXISTS "SupportAttachment" ("id" TEXT PRIMARY KEY,"ticketId" TEXT NOT NULL,"messageId" TEXT NOT NULL,"fileName" TEXT NOT NULL,"contentType" TEXT NOT NULL,"size" INTEGER NOT NULL,"data" BYTEA NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
 `CREATE INDEX IF NOT EXISTS "SupportAttachment_ticketId_idx" ON "SupportAttachment"("ticketId")`,
 `CREATE INDEX IF NOT EXISTS "SupportAttachment_messageId_idx" ON "SupportAttachment"("messageId")`,
 `CREATE TABLE IF NOT EXISTS "SupportSavedResponse" ("id" TEXT PRIMARY KEY,"title" TEXT NOT NULL,"body" TEXT NOT NULL,"createdBy" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL)`,
 `CREATE TABLE IF NOT EXISTS "SupportArticle" ("id" TEXT PRIMARY KEY,"slug" TEXT NOT NULL,"title" TEXT NOT NULL,"category" TEXT NOT NULL,"summary" TEXT NOT NULL,"body" TEXT NOT NULL,"published" BOOLEAN NOT NULL DEFAULT false,"createdBy" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL)`,
 `CREATE UNIQUE INDEX IF NOT EXISTS "SupportArticle_slug_key" ON "SupportArticle"("slug")`,
 `CREATE INDEX IF NOT EXISTS "SupportArticle_published_category_idx" ON "SupportArticle"("published","category")`,
];

// Starter help articles describing real screens in the tenant dashboard.
const ARTICLES=[
 ['employee-cannot-sign-in','An employee cannot sign in','account','Check the business name, username and password your employee is using, and reset their password if needed.',
`1. Your employee signs in at the Tenant Login page with three things: your business website name (Company ID), their username and their password.
2. As the owner, open Admin → Users (Staff Accounts). Find the employee and confirm their username.
3. To give them a new password, edit the employee, enter a temporary password (8+ characters) and save. Their old sign-ins are signed out automatically.
4. If the employee still sees "Your account is no longer available", their account may be disabled. Submit a support request and we will check it for you.`],
 ['forgot-password','I forgot my password','account','Owners who cannot sign in can ask support to reset access. Employees can ask their owner.',
`- Employees: ask your company owner to set a new password from Admin → Users.
- Owners: use "Need sign-in help?" on the Tenant Login page, or submit a request here if you are still signed in on another device. Support can issue a temporary password; you will be asked to choose your own after signing in.
- We never ask for your password in a support conversation.`],
 ['customer-cannot-book','My customer cannot complete a booking','bookings','Most online booking problems come from an unpublished website, closed dates, business hours, inventory quantity or delivery area rules.',
`Check these in order:
1. Website: open Edit Website and confirm your site is published.
2. Closed dates and hours: Admin → Business Settings → Business hours and Closed dates. Customers cannot book a closed day.
3. Inventory: open Inventory and confirm the item has enough quantity and is not marked Out of Service for that date.
4. Delivery area: Admin → Service Areas. A customer outside your delivery ZIP codes may be blocked or charged differently.
5. Do Not Rent: a matching restriction will block the booking.
If everything looks right, submit a request with the customer's name, the date and a screenshot of the message they saw.`],
 ['item-showing-unavailable','An item is showing unavailable','inventory','Availability counts confirmed orders, item quantity and units that are out of service.',
`1. Open Inventory and select the item. Check the total quantity you own.
2. Look for units marked Out of Service or under maintenance — these are removed from availability.
3. Open Scheduling and check the date: other confirmed orders (including multi-day rentals) may already be using your units.
4. Packages count their component items too, so a package can be unavailable when one component is fully booked.`],
 ['delivery-prices-wrong','My delivery prices are wrong','delivery','Delivery charges come from your delivery fee settings and ZIP-code service areas.',
`1. Admin → Service Areas lists the ZIP codes you serve and any fee or rule for each area, plus what happens outside your area.
2. Admin → Business Settings → Order & pricing holds your standard delivery fee.
3. ZIP codes do not measure driving distance. Distance-based pricing is not available yet, so set fees per ZIP area.
4. Orders already placed keep the fee they were booked with. Change the fee on the order itself if needed.`],
 ['website-changes-not-showing','My website changes are not showing','website','Edits are saved as a draft until you click Publish.',
`1. Open Edit Website. If you see unpublished changes, click Publish.
2. Refresh your public website (or open it in a private browser window) to see the published version.
3. Products appear on your website only from categories set to display to customers, and only active items with prices.`],
 ['import-customers','How do I import my existing customers?','customers','Upload a CSV file of your customers, review the preview, then confirm the import.',
`1. Open Customers → Import Customers.
2. Upload a CSV with columns such as first name, last name, email and phone.
3. Review the preview for duplicates and errors before confirming. Nothing is saved until you confirm.
4. Imported customers are not automatically subscribed to marketing emails.
Need help moving orders from another rental system? Submit a request with the category "Data import".`],
 ['sales-tax-wrong','My sales tax is wrong','payments','Sales tax uses the tax rate saved in your business settings.',
`1. Admin → Business Settings → Order & pricing: confirm your sales tax rate (for example 8 for 8%).
2. Check whether individual items or fees are marked taxable.
3. Existing orders keep the tax they were created with; new orders use the updated rate.`],
];

async function main(){
 for(const sql of TABLES)await db.$executeRawUnsafe(sql);
 for(const [slug,title,category,summary,body] of ARTICLES){
  await db.$executeRawUnsafe(`INSERT INTO "SupportArticle" ("id","slug","title","category","summary","body","published","createdBy","createdAt","updatedAt") VALUES ($6,$1,$2,$3,$4,$5,true,'platform-seed',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT ("slug") DO NOTHING`,slug,title,category,summary,body,randomUUID());
 }
}
main().catch(error=>{console.error('Support storage preparation failed:',error.message);process.exitCode=1}).finally(()=>db.$disconnect());
