import { prisma } from "./prisma";
import { parseDeliveryPolicy } from "./deliveryZones";
import { automationState } from "./adminReadiness";
import { platformFeatureEnabled } from "./platformControl";

// Tenant troubleshooting checks run from the platform console. Every result
// comes from the tenant's actual records; nothing is estimated. Secrets are
// only checked for presence and never returned.
export type DiagnosticState = "ok" | "warning" | "problem" | "info";
export type DiagnosticLink = { label: string; href: string; scope: "admin" | "tenant" };
export type Diagnostic = {
  id: string; group: string; title: string; checked: string; state: DiagnosticState;
  finding: string; meaning?: string; cause?: string; fix?: string; links?: DiagnosticLink[];
};

const TENANT_VIEW_NOTE = "Tenant pages open through View as tenant in the support workspace.";
const money = (n: number) => "$" + n.toFixed(2);
const DAY = 86400000;

function list(names: string[], max = 5) {
  return names.slice(0, max).join(", ") + (names.length > max ? " and " + (names.length - max) + " more" : "");
}

export async function runTenantDiagnostics(organizationId: string, now = new Date()): Promise<{ tenant: { id: string; name: string; slug: string; planTier: string } | null; results: Diagnostic[]; ranAt: string }> {
  const org = await prisma.organization.findFirst({ where: { id: organizationId, slug: { not: "_platform_internal" } }, include: { subscription: true, website: true } });
  if (!org) return { tenant: null, results: [], ranAt: now.toISOString() };
  const sw = (path: string) => "/admin/organizations/" + org.id + path;
  const support: DiagnosticLink = { label: "Support workspace (users, View as tenant)", href: sw("/support"), scope: "admin" };
  const since30 = new Date(now.getTime() - 30 * DAY), next60 = new Date(now.getTime() + 60 * DAY);
  const [users, roles, items, categories, depositRules, hours, closedUpcoming, drivers, failedMessages, blocked, incomplete, balanceOrders, badDateOrders, consents] = await Promise.all([
    prisma.user.findMany({ where: { organizationId: org.id }, select: { id: true, name: true, username: true, role: true, isActive: true, forcePasswordReset: true, lastLoginAt: true, tenantRoleId: true } }),
    prisma.tenantRole.findMany({ where: { organizationId: org.id }, select: { id: true, name: true, isActive: true } }),
    prisma.item.findMany({ where: { organizationId: org.id }, select: { id: true, name: true, cost: true, quantity: true, picture: true, displayToCustomer: true, status: true, blockBookingsUntil: true, categoryId: true } }),
    prisma.category.findMany({ where: { organizationId: org.id }, select: { id: true, name: true, displayToCustomer: true } }),
    prisma.depositRule.findMany({ where: { organizationId: org.id, isActive: true }, select: { type: true, amount: true } }),
    prisma.businessHours.findMany({ where: { organizationId: org.id }, select: { dayOfWeek: true, isClosed: true } }),
    prisma.closedDate.count({ where: { organizationId: org.id, date: { gte: now, lt: next60 } } }),
    prisma.driver.findMany({ where: { organizationId: org.id }, select: { name: true, isActive: true, pin: true } }),
    prisma.sentMessage.findMany({ where: { organizationId: org.id, status: "failed", createdAt: { gte: since30 } }, orderBy: { createdAt: "desc" }, take: 50, select: { channel: true, providerError: true, createdAt: true } }),
    prisma.blockedBookingAttempt.count({ where: { organizationId: org.id, createdAt: { gte: since30 } } }),
    prisma.order.count({ where: { organizationId: org.id, status: { in: ["pending", "incomplete"] }, createdAt: { gte: since30 } } }),
    prisma.order.findMany({ where: { organizationId: org.id, status: { in: ["confirmed", "active", "completed"] } }, select: { totalAmount: true, amountPaid: true } }),
    prisma.order.findMany({ where: { organizationId: org.id, eventEndDate: { not: null } }, select: { orderNumber: true, eventDate: true, eventEndDate: true }, take: 2000 }),
    prisma.marketingConsent.groupBy({ by: ["status"], where: { organizationId: org.id }, _count: { _all: true } }),
  ]);
  const raw = async <T,>(sql: string, ...args: unknown[]): Promise<T[] | null> => { try { return await prisma.$queryRawUnsafe<T[]>(sql, ...args); } catch { return null; } };
  const [domainRows, automationFailures, failedJobs] = await Promise.all([
    raw<{ state: string; detail: string; checkedAt: Date; certificateExpiresAt: Date | null }>(`SELECT "state","detail","checkedAt","certificateExpiresAt" FROM "PlatformDomainCheck" WHERE "organizationId"=$1 LIMIT 1`, org.id),
    raw<{ count: bigint }>(`SELECT COUNT(*)::bigint AS count FROM "AutomationDelivery" WHERE "organizationId"=$1 AND "state"='failed' AND "attemptedAt">=$2`, org.id, since30),
    raw<{ kind: string; finishedAt: Date | null }>(`SELECT "kind","finishedAt" FROM "PlatformOperationRun" WHERE "organizationId"=$1 AND "state"='failed' AND "startedAt">=$2 ORDER BY "startedAt" DESC LIMIT 10`, org.id, since30),
  ]);
  const requirePublishFlag = await platformFeatureEnabled("storefront_require_publish", org.id, org.planTier, false).catch(() => false);
  const R: Diagnostic[] = [];

  // ---- Account access
  R.push(org.status === "suspended"
    ? { id: "account_status", group: "Account access", title: "Account status", checked: "Tenant account status", state: "problem", finding: "This account is suspended.", meaning: "The storefront, tenant sign-in and online checkout are all blocked.", cause: "A platform administrator suspended the account, usually for billing or a policy review.", fix: "Reactivate the account from the tenant account page once the reason is resolved.", links: [{ label: "Tenant account (status)", href: sw(""), scope: "admin" }] }
    : { id: "account_status", group: "Account access", title: "Account status", checked: "Tenant account status", state: "ok", finding: "Account is " + org.status + "." });
  const owners = users.filter((u) => u.role === "owner"), activeOwners = owners.filter((u) => u.isActive);
  if (!activeOwners.length) R.push({ id: "owner_access", group: "Account access", title: "Owner access", checked: "Active owner accounts", state: "problem", finding: "There is no active owner account.", meaning: "Nobody can change company settings, staff accounts or billing.", cause: "The owner was disabled or ownership was never assigned.", fix: "Enable the owner or transfer ownership to an active employee in the support workspace.", links: [support] });
  else if (activeOwners.every((u) => u.forcePasswordReset)) R.push({ id: "owner_access", group: "Account access", title: "Owner access", checked: "Active owner accounts", state: "warning", finding: "The owner still has a temporary password (" + activeOwners.map((u) => "@" + u.username).join(", ") + ").", meaning: "The owner must sign in and choose a new password before using the dashboard.", cause: "The account was just created or its password was reset by support.", fix: "Ask the owner to sign in at /login with the temporary password. If it was lost, use Reset password in the support workspace.", links: [support] });
  else R.push({ id: "owner_access", group: "Account access", title: "Owner access", checked: "Active owner accounts", state: "ok", finding: activeOwners.length + " active owner" + (activeOwners.length === 1 ? "" : "s") + "; last owner sign-in " + (activeOwners.map((u) => u.lastLoginAt).filter(Boolean).sort((a, b) => b!.getTime() - a!.getTime())[0]?.toLocaleDateString() || "never") + "." });
  const disabled = users.filter((u) => !u.isActive && u.role !== "platform_admin");
  R.push(disabled.length
    ? { id: "disabled_users", group: "Account access", title: "Disabled employees", checked: "Inactive user accounts", state: "warning", finding: disabled.length + " disabled account" + (disabled.length === 1 ? "" : "s") + ": " + list(disabled.map((u) => u.name + " (@" + u.username + ")")) + ".", meaning: "Disabled users cannot sign in.", cause: "An owner or support disabled them. This is often accidental when someone says an employee suddenly cannot log in.", fix: "Use Enable next to the employee in the support workspace if the account should work.", links: [support] }
    : { id: "disabled_users", group: "Account access", title: "Disabled employees", checked: "Inactive user accounts", state: "ok", finding: "No disabled accounts." });
  const staffReset = users.filter((u) => u.isActive && u.role === "staff" && u.forcePasswordReset);
  if (staffReset.length) R.push({ id: "staff_reset", group: "Account access", title: "Employees with temporary passwords", checked: "Active employees flagged to change password", state: "info", finding: list(staffReset.map((u) => "@" + u.username)) + " must change a temporary password at next sign-in.", fix: "Normal after an owner or support resets a password. The employee signs in with the temporary password and picks a new one." });
  const staff = users.filter((u) => u.isActive && u.role === "staff"), inactiveRoleIds = new Set(roles.filter((r) => !r.isActive).map((r) => r.id));
  const noRole = staff.filter((u) => !u.tenantRoleId), badRole = staff.filter((u) => u.tenantRoleId && inactiveRoleIds.has(u.tenantRoleId));
  R.push(badRole.length || noRole.length
    ? { id: "staff_permissions", group: "Account access", title: "Employee permissions", checked: "Permission roles assigned to active employees", state: badRole.length ? "problem" : "warning", finding: [badRole.length ? list(badRole.map((u) => "@" + u.username)) + " use a disabled role" : "", noRole.length ? list(noRole.map((u) => "@" + u.username)) + " have no permission role" : ""].filter(Boolean).join("; ") + ".", meaning: "These employees will see few or no tools and get permission errors.", cause: "No role was chosen when the account was created, or the role was later turned off.", fix: "The owner assigns a role in Admin → Users, or reactivates the role in Roles & Permissions.", links: [support, { label: "Staff Accounts (tenant)", href: "/dashboard/staff", scope: "tenant" }] }
    : { id: "staff_permissions", group: "Account access", title: "Employee permissions", checked: "Permission roles assigned to active employees", state: "ok", finding: staff.length ? "All " + staff.length + " active employees have an active role." : "No employee accounts yet." });

  // ---- Subscription
  const sub = org.subscription, subStatus = sub?.status || null;
  const trialEnded = !!org.trialEndsAt && org.trialEndsAt.getTime() <= now.getTime() && (subStatus === "trialing" || org.status === "trial");
  const trialSoon = !!org.trialEndsAt && !trialEnded && org.trialEndsAt.getTime() - now.getTime() <= 7 * DAY && (subStatus === "trialing" || org.status === "trial");
  const billingProblem = subStatus && ["past_due", "unpaid", "canceled", "trial_ended"].includes(subStatus);
  R.push(!sub ? { id: "subscription", group: "Subscription", title: "Subscription record", checked: "Platform subscription record", state: "warning", finding: "No subscription record exists for this tenant.", meaning: "Plan limits and billing status cannot be confirmed.", fix: "Create or review the subscription from the billing page.", links: [{ label: "Billing inspection", href: "/admin/billing/" + org.id, scope: "admin" }] }
    : billingProblem || trialEnded ? { id: "subscription", group: "Subscription", title: "Subscription status", checked: "Platform subscription status and trial end date", state: "problem", finding: trialEnded ? "The free trial ended " + org.trialEndsAt!.toLocaleDateString() + "." : "Subscription status is " + subStatus + ".", meaning: "The tenant may be locked out of parts of the dashboard until billing is resolved.", cause: trialEnded ? "The trial period ran out without an active plan." : "A payment failed or the plan was canceled.", fix: "Review the subscription and contact the owner about their plan. Upgrades and changes are made in billing.", links: [{ label: "Billing inspection", href: "/admin/billing/" + org.id, scope: "admin" }, { label: "Tenant account (plan & trial)", href: sw(""), scope: "admin" }] }
    : { id: "subscription", group: "Subscription", title: "Subscription status", checked: "Platform subscription status and trial end date", state: trialSoon ? "warning" : "ok", finding: "Plan " + (sub.planTier || org.planTier) + ", status " + subStatus + (org.trialEndsAt && (subStatus === "trialing" || org.status === "trial") ? ", trial ends " + org.trialEndsAt.toLocaleDateString() : "") + ".", ...(trialSoon ? { meaning: "The trial ends within 7 days.", fix: "Contact the owner about choosing a plan.", links: [{ label: "Billing inspection", href: "/admin/billing/" + org.id, scope: "admin" }] } : {}) });

  // ---- Website
  const published = !!org.website?.publishedAt;
  R.push(published ? { id: "website_published", group: "Website", title: "Website published", checked: "Website publish history", state: "ok", finding: "Last published " + org.website!.publishedAt!.toLocaleString() + "." }
    : { id: "website_published", group: "Website", title: "Website published", checked: "Website publish history", state: requirePublishFlag ? "problem" : "warning", finding: "The website has never been published." + (requirePublishFlag ? " This tenant is set to hide its storefront until it publishes, so customers see a coming-soon page and cannot book online." : " Customers see a default storefront."), meaning: "Customers do not see the tenant's own homepage design.", cause: "Edits in Edit Website stay in draft until Publish is clicked.", fix: "In Edit Website, review the page and click Publish. " + TENANT_VIEW_NOTE, links: [support, { label: "Edit Website (tenant)", href: "/dashboard/website", scope: "tenant" }] });
  if (published && org.website!.draftSections !== org.website!.publishedSections) R.push({ id: "website_draft", group: "Website", title: "Unpublished website changes", checked: "Draft compared with published website", state: "info", finding: "There are saved edits that are not published yet.", meaning: "If the tenant says their website changes are not showing, this is why.", fix: "Click Publish in Edit Website.", links: [{ label: "Edit Website (tenant)", href: "/dashboard/website", scope: "tenant" }] });
  R.push(org.logoUrl ? { id: "logo", group: "Website", title: "Logo", checked: "Company logo", state: "ok", finding: "A logo is set." }
    : { id: "logo", group: "Website", title: "Logo", checked: "Company logo", state: "warning", finding: "No logo is set.", meaning: "The dashboard header and storefront show a placeholder instead of the company logo.", fix: "Add the logo in Admin → Business Settings (company info) or Edit Website.", links: [{ label: "Business Settings (tenant)", href: "/dashboard/settings/business#company-info", scope: "tenant" }] });
  const domain = domainRows?.[0];
  if (org.customDomain) R.push(domain ? { id: "custom_domain", group: "Website", title: "Custom domain", checked: "Last recorded domain and certificate check for " + org.customDomain, state: domain.state === "certificate_valid" ? "ok" : domain.state === "blocked" ? "problem" : "warning", finding: "State " + domain.state + " (checked " + domain.checkedAt.toLocaleString() + "): " + domain.detail.slice(0, 300), ...(domain.state === "certificate_valid" ? {} : { fix: "Confirm the tenant's DNS points to the platform and re-run the domain check from the operations center.", links: [{ label: "Operations center", href: "/admin/operations", scope: "admin" as const }] }) }
    : { id: "custom_domain", group: "Website", title: "Custom domain", checked: "Domain check history for " + org.customDomain, state: "info", finding: "A custom domain is set but it has not been checked yet.", fix: "Run a domain check from the operations center.", links: [{ label: "Operations center", href: "/admin/operations", scope: "admin" }] });
  else R.push({ id: "custom_domain", group: "Website", title: "Custom domain", checked: "Custom domain setting", state: "info", finding: "No custom domain; the storefront uses the platform address /t/" + org.slug + "." });

  // ---- Inventory
  const visibleCats = new Set(categories.filter((c) => c.displayToCustomer).map((c) => c.id));
  R.push(items.length ? { id: "inventory_count", group: "Inventory", title: "Inventory", checked: "Rental items", state: "ok", finding: items.length + " items in " + categories.length + " categories." }
    : { id: "inventory_count", group: "Inventory", title: "Inventory", checked: "Rental items", state: "problem", finding: "No rental items exist.", meaning: "Nothing can be booked or shown on the website.", fix: "Add items in Inventory, or copy them from the global catalog templates.", links: [{ label: "Inventory (tenant)", href: "/dashboard/inventory", scope: "tenant" }] });
  const unpriced = items.filter((i) => i.displayToCustomer && !(i.cost > 0));
  if (items.length) R.push(unpriced.length ? { id: "pricing", group: "Inventory", title: "Rental prices", checked: "Customer-facing items with a rental price above $0", state: "warning", finding: unpriced.length + " visible item(s) have no price: " + list(unpriced.map((i) => i.name)) + ".", meaning: "These items book at $0, so totals and deposits will be wrong.", fix: "Set a rental price on each item in Inventory.", links: [{ label: "Inventory (tenant)", href: "/dashboard/inventory", scope: "tenant" }] } : { id: "pricing", group: "Inventory", title: "Rental prices", checked: "Customer-facing items with a rental price above $0", state: "ok", finding: "All customer-facing items have a price." });
  const noPhoto = items.filter((i) => i.displayToCustomer && !i.picture);
  if (items.length) R.push(noPhoto.length ? { id: "photos", group: "Inventory", title: "Product photos", checked: "Customer-facing items with a photo", state: "warning", finding: noPhoto.length + " visible item(s) have no photo: " + list(noPhoto.map((i) => i.name)) + ".", fix: "Add photos in each item's page in Inventory.", links: [{ label: "Inventory (tenant)", href: "/dashboard/inventory", scope: "tenant" }] } : { id: "photos", group: "Inventory", title: "Product photos", checked: "Customer-facing items with a photo", state: "ok", finding: "Every customer-facing item has a photo." });
  const blockedItems = items.filter((i) => ["missing", "out_of_service", "retired"].includes(i.status) || i.quantity <= 0 || (i.blockBookingsUntil && i.blockBookingsUntil > now));
  if (items.length) R.push(blockedItems.length ? { id: "availability", group: "Inventory", title: "Items that cannot be booked", checked: "Item status, quantity and booking blocks", state: "info", finding: list(blockedItems.map((i) => i.name + (i.quantity <= 0 ? " (quantity 0)" : i.blockBookingsUntil && i.blockBookingsUntil > now ? " (blocked until " + i.blockBookingsUntil.toLocaleDateString() + ")" : " (" + i.status.replace(/_/g, " ") + ")"))) + ".", meaning: "These items show as unavailable for every date.", cause: "The item is marked missing, out of service or retired, has quantity 0, or has a booking block.", fix: "Update the status, quantity or booking block on the item page in Inventory.", links: [{ label: "Inventory (tenant)", href: "/dashboard/inventory", scope: "tenant" }] } : { id: "availability", group: "Inventory", title: "Items that cannot be booked", checked: "Item status, quantity and booking blocks", state: "ok", finding: "No items are fully blocked." });
  const hiddenByCategory = items.filter((i) => i.displayToCustomer && (!i.categoryId || !visibleCats.has(i.categoryId)));
  if (items.length) R.push(hiddenByCategory.length ? { id: "website_products", group: "Website", title: "Products missing from the website", checked: "Customer-facing items inside a category shown to customers", state: "warning", finding: hiddenByCategory.length + " item(s) are not in a visible category: " + list(hiddenByCategory.map((i) => i.name)) + ".", meaning: "These items will not appear on the website even though they are marked visible.", cause: "Their category is hidden from customers, or they have no category.", fix: "Turn on 'display to customer' for the category, or move the items into a visible category.", links: [{ label: "Categories (tenant)", href: "/dashboard/categories", scope: "tenant" }] } : { id: "website_products", group: "Website", title: "Products missing from the website", checked: "Customer-facing items inside a category shown to customers", state: "ok", finding: "All customer-facing items are in visible categories." });

  // ---- Pricing, taxes, deposits
  R.push(org.taxRate > 25 ? { id: "tax_rate", group: "Taxes & deposits", title: "Sales tax rate", checked: "Sales tax rate", state: "problem", finding: "Sales tax is set to " + org.taxRate + "%.", meaning: "That is far above any US sales tax rate, so every order is overcharged.", cause: "The rate was probably typed without a decimal point (for example 875 instead of 8.75).", fix: "Correct the rate in Admin → Business Settings → Order & pricing.", links: [{ label: "Order & pricing (tenant)", href: "/dashboard/settings/business#order-pricing", scope: "tenant" }] }
    : org.taxRate <= 0 ? { id: "tax_rate", group: "Taxes & deposits", title: "Sales tax rate", checked: "Sales tax rate", state: "warning", finding: "Sales tax is 0%.", meaning: "No sales tax is added to orders.", fix: "If the tenant must collect sales tax, set the rate in Admin → Business Settings → Order & pricing.", links: [{ label: "Order & pricing (tenant)", href: "/dashboard/settings/business#order-pricing", scope: "tenant" }] }
    : { id: "tax_rate", group: "Taxes & deposits", title: "Sales tax rate", checked: "Sales tax rate", state: "ok", finding: "Sales tax is " + org.taxRate + "%." });
  const badDeposit = depositRules.filter((r) => r.amount < 0 || (/percent/i.test(r.type) && r.amount > 100));
  R.push(badDeposit.length ? { id: "deposits", group: "Taxes & deposits", title: "Deposit rules", checked: "Active deposit rules", state: "problem", finding: "A deposit rule is set to " + badDeposit.map((r) => r.amount + (/percent/i.test(r.type) ? "%" : "")).join(", ") + ".", meaning: "Deposits will be calculated incorrectly.", fix: "Correct the rule in Admin → Deposit Rules.", links: [{ label: "Deposit rules (tenant)", href: "/dashboard/settings/business#order-pricing", scope: "tenant" }] }
    : { id: "deposits", group: "Taxes & deposits", title: "Deposit rules", checked: "Active deposit rules", state: depositRules.length > 1 ? "info" : "ok", finding: depositRules.length ? depositRules.length + " active rule(s): " + depositRules.map((r) => r.type + " " + r.amount).join(", ") + "." : "No deposit rule; customers pay as configured at checkout.", ...(depositRules.length > 1 ? { meaning: "More than one active rule can make deposits confusing. Confirm which one the tenant expects." } : {}) });

  // ---- Delivery
  const policy = parseDeliveryPolicy(org.deliveryPolicy);
  R.push(!policy ? { id: "delivery", group: "Delivery", title: "Delivery pricing", checked: "Delivery fee and ZIP service areas", state: "problem", finding: "The saved service-area settings cannot be read.", fix: "Open Admin → Service Areas and save the settings again.", links: [{ label: "Service Areas (tenant)", href: "/dashboard/settings/service-areas", scope: "tenant" }] }
    : policy.enabled && !policy.zones.length ? { id: "delivery", group: "Delivery", title: "Delivery pricing", checked: "Delivery fee and ZIP service areas", state: "problem", finding: "ZIP service areas are turned on but no areas are defined.", meaning: "Every delivery address is treated as outside the service area (" + (policy.outside === "contact" ? "customers are asked to contact the business" : "flat fee " + money(org.flatDeliveryFee) + " applies") + ").", fix: "Add ZIP areas or turn service areas off.", links: [{ label: "Service Areas (tenant)", href: "/dashboard/settings/service-areas", scope: "tenant" }] }
    : { id: "delivery", group: "Delivery", title: "Delivery pricing", checked: "Delivery fee and ZIP service areas", state: "ok", finding: policy.enabled ? policy.zones.length + " ZIP area(s): " + list(policy.zones.map((z) => z.name + " " + money(z.feeCents / 100))) + ". Outside the areas: " + (policy.outside === "contact" ? "customer must contact the business" : "flat fee " + money(org.flatDeliveryFee)) + "." : "Flat delivery fee " + money(org.flatDeliveryFee) + " for every delivery (ZIP areas off). ZIP codes never measure driving distance." });

  // ---- Business hours & calendar
  const closedDays = hours.filter((h) => h.isClosed).length;
  R.push(hours.length && closedDays >= 7 ? { id: "hours", group: "Hours & calendar", title: "Business hours", checked: "Weekly business hours", state: "problem", finding: "Every day of the week is marked closed.", meaning: "Customers cannot book any date online.", fix: "Open the days the business operates in Admin → Business Settings → Business hours.", links: [{ label: "Business hours (tenant)", href: "/dashboard/settings/business#business-hours", scope: "tenant" }] }
    : { id: "hours", group: "Hours & calendar", title: "Business hours", checked: "Weekly business hours and upcoming closed dates", state: "ok", finding: (hours.length ? 7 - closedDays + " open day(s) per week" : "No weekly hours saved (all days bookable)") + "; " + closedUpcoming + " closed date(s) in the next 60 days." });
  const badDates = badDateOrders.filter((o) => o.eventEndDate && o.eventEndDate < o.eventDate);
  R.push(badDates.length ? { id: "calendar", group: "Hours & calendar", title: "Order dates", checked: "Orders whose end date is before their start date", state: "problem", finding: badDates.length + " order(s): " + list(badDates.map((o) => "#" + o.orderNumber)) + ".", meaning: "These orders display incorrectly on the calendar and may hold inventory on the wrong days.", fix: "Open each order and correct the rental dates.", links: [{ label: "Orders (tenant)", href: "/dashboard/orders", scope: "tenant" }] }
    : { id: "calendar", group: "Hours & calendar", title: "Order dates", checked: "Orders whose end date is before their start date", state: "ok", finding: "All multi-day orders have valid dates." });

  // ---- Bookings & checkout
  R.push({ id: "bookings", group: "Bookings & checkout", title: "Booking activity (30 days)", checked: "Unfinished checkouts and Do Not Rent blocks in the last 30 days", state: blocked || incomplete > 5 ? "info" : "ok", finding: incomplete + " unfinished checkout(s) and " + blocked + " booking(s) blocked by Do Not Rent rules.", ...(blocked ? { meaning: "A customer saying they cannot book may match a Do Not Rent restriction.", links: [{ label: "Do Not Rent (tenant)", href: "/dashboard/do-not-rent", scope: "tenant" as const }] } : {}) });

  // ---- Payments
  R.push(org.stripeAccountId ? { id: "stripe", group: "Payments", title: "Online card payments", checked: "Payment processor connection", state: "ok", finding: "A Stripe account is connected." }
    : { id: "stripe", group: "Payments", title: "Online card payments", checked: "Payment processor connection", state: "warning", finding: "No payment processor is connected.", meaning: "Customers cannot pay by card online; payments must be recorded manually.", fix: "The owner connects Stripe in Admin → Business Settings → Payments. Live payments stay off until the platform owner approves billing.", links: [{ label: "Payments (tenant)", href: "/dashboard/settings/business#payments", scope: "tenant" }] });
  const owing = balanceOrders.filter((o) => o.totalAmount - o.amountPaid > 0.01), owed = owing.reduce((s, o) => s + o.totalAmount - o.amountPaid, 0);
  R.push({ id: "balances", group: "Payments", title: "Outstanding balances", checked: "Booked orders with unpaid balances (recorded payments)", state: owing.length ? "info" : "ok", finding: owing.length ? owing.length + " booked order(s) owe " + money(owed) + " in total." : "No booked orders have an unpaid balance." });

  // ---- Email & SMS
  const emailReady = !!org.resendApiKey && !!org.senderEmail;
  R.push(emailReady ? { id: "email", group: "Email & text messages", title: "Email sending", checked: "Email provider key and sender address (presence only)", state: "ok", finding: "Email is configured to send from " + org.senderEmail + "." }
    : { id: "email", group: "Email & text messages", title: "Email sending", checked: "Email provider key and sender address (presence only)", state: "warning", finding: !org.resendApiKey ? "No email provider key is saved." : "No sender email address is saved.", meaning: "Invoices, confirmations and reminders cannot be emailed to customers.", fix: "The owner adds email settings in Admin → Business Settings → Email.", links: [{ label: "Email settings (tenant)", href: "/dashboard/settings/business#email", scope: "tenant" }] });
  const smsReady = !!org.twilioAccountSid && !!org.twilioAuthToken && !!org.twilioFromNumber;
  R.push({ id: "sms", group: "Email & text messages", title: "Text messages", checked: "SMS provider settings (presence only)", state: smsReady ? "ok" : "info", finding: smsReady ? "Text messaging is configured." : "Text messaging is not configured.", ...(smsReady ? {} : { links: [{ label: "SMS settings (tenant)", href: "/dashboard/settings/business#sms", scope: "tenant" as const }] }) });
  const failedEmail = failedMessages.filter((m) => m.channel === "email"), failedSms = failedMessages.filter((m) => m.channel !== "email");
  R.push(failedMessages.length ? { id: "failed_messages", group: "Email & text messages", title: "Failed messages (30 days)", checked: "Messages with status failed in the last 30 days", state: "problem", finding: failedEmail.length + " email(s) and " + failedSms.length + " text(s) failed. Latest error: " + (failedMessages[0].providerError || "not recorded").slice(0, 200), meaning: "Customers did not receive these messages (for example invoices).", cause: "Usually a missing or invalid provider key, an unverified sender address, or a bad recipient address.", fix: "Check the email/SMS settings, then resend from the order or Messages page.", links: [{ label: "Messages (tenant)", href: "/dashboard/messages", scope: "tenant" }] }
    : { id: "failed_messages", group: "Email & text messages", title: "Failed messages (30 days)", checked: "Messages with status failed in the last 30 days", state: "ok", finding: "No failed messages recorded." });
  const autoState = automationState(org), autoFailed = automationFailures ? Number(automationFailures[0]?.count || 0) : null;
  R.push({ id: "automation", group: "Marketing & automation", title: "Automatic messages", checked: "Automation switches, last run and failed deliveries (30 days)", state: autoState === "stale" || autoState === "invalid timestamp" || (autoFailed || 0) > 0 ? "warning" : "ok", finding: "Automations " + autoState + (org.automationsLastRunAt ? " (last run " + org.automationsLastRunAt.toLocaleString() + ")" : "") + "; " + (autoFailed === null ? "delivery history unavailable" : autoFailed + " failed deliveries") + ".", ...(autoState === "stale" ? { meaning: "Automatic confirmations or reminders are on but have not run in over a day.", fix: "Check the automation scheduler.", links: [{ label: "Automation scheduler", href: "/admin/automation-worker", scope: "admin" as const }] } : {}) });
  const consentCounts = Object.fromEntries(consents.map((c) => [c.status, c._count._all]));
  R.push({ id: "marketing", group: "Marketing & automation", title: "Marketing permissions", checked: "Recorded marketing consent, opt-outs and exclusions", state: "info", finding: (consentCounts.opted_in || 0) + " opted in, " + (consentCounts.opted_out || 0) + " unsubscribed, " + (consentCounts.excluded || 0) + " excluded. Imported customers are not treated as subscribed." });

  // ---- Drivers
  const activeDrivers = drivers.filter((d) => d.isActive), noPin = activeDrivers.filter((d) => !d.pin);
  R.push(noPin.length ? { id: "drivers", group: "Drivers", title: "Driver app access", checked: "Active drivers with a PIN", state: "problem", finding: list(noPin.map((d) => d.name)) + " cannot sign in to the driver app (no PIN).", fix: "Set a PIN for each driver in Drivers.", links: [{ label: "Drivers (tenant)", href: "/dashboard/drivers", scope: "tenant" }] }
    : { id: "drivers", group: "Drivers", title: "Driver app access", checked: "Active drivers with a PIN", state: "ok", finding: activeDrivers.length ? activeDrivers.length + " active driver(s), all with a PIN. Drivers sign in at /driver." : "No drivers set up." });

  // ---- Background jobs
  R.push(failedJobs === null ? { id: "jobs", group: "Background jobs", title: "Failed platform jobs", checked: "Platform operation runs for this tenant (30 days)", state: "info", finding: "Job history could not be read." }
    : failedJobs.length ? { id: "jobs", group: "Background jobs", title: "Failed platform jobs", checked: "Platform operation runs for this tenant (30 days)", state: "warning", finding: failedJobs.length + " failed job(s): " + list(failedJobs.map((j) => j.kind)) + ".", fix: "Review and retry from the operations center.", links: [{ label: "Operations center", href: "/admin/operations", scope: "admin" }] }
    : { id: "jobs", group: "Background jobs", title: "Failed platform jobs", checked: "Platform operation runs for this tenant (30 days)", state: "ok", finding: "No failed jobs." });

  return { tenant: { id: org.id, name: org.name, slug: org.slug, planTier: org.planTier }, results: R, ranAt: now.toISOString() };
}

export function diagnosticSummary(results: Diagnostic[]) {
  return { problem: results.filter((r) => r.state === "problem").length, warning: results.filter((r) => r.state === "warning").length, ok: results.filter((r) => r.state === "ok").length, info: results.filter((r) => r.state === "info").length };
}
