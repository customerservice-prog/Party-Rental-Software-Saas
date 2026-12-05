import { canNavigateAdmin } from "../../lib/adminNavigationAccess";
import type { PlatformAccessRole } from "../../lib/platformCapabilities";

export const helperCategories = [
  { id: "access", label: "Access & accounts", icon: "users" },
  { id: "rentals", label: "Bookings & inventory", icon: "box" },
  { id: "website", label: "Website & setup", icon: "globe" },
  { id: "payments", label: "Payments & billing", icon: "wallet" },
  { id: "support", label: "Support & messages", icon: "mail" },
  { id: "operations", label: "System & security", icon: "shield" },
  { id: "data", label: "Data & reporting", icon: "chart" },
] as const;
export type HelperCategory = typeof helperCategories[number]["id"];
type Target = "tenant" | "diagnostics" | "tenantSupport" | "tenantBilling" | "tenantFeatures" | "tenantData" | "tickets" | "library" | "users" | "onboarding" | "billing" | "merchant" | "revenue" | "operations" | "health" | "integrations" | "alerts" | "worker" | "communications" | "inquiries" | "catalog" | "catalogReadiness" | "features" | "security" | "sessions" | "access" | "audit" | "settings" | "data" | "erasure" | "analytics" | "insights";
type Playbook = {
  id: string;
  category: HelperCategory;
  title: string;
  keywords: string;
  summary: string;
  gather: string;
  steps: readonly [string, string, string];
  verify: string;
  escalate: string;
  targets: readonly Target[];
  careful?: string;
};

const guides: readonly Playbook[] = [
  {
    id:"login",category:"access",title:"Tenant cannot sign in",keywords:"login log in sign in password locked out credentials authentication wrong username account access",summary:"Find the correct account and distinguish credentials, restrictions and expired access.",
    gather:"Company name or slug, affected username, exact error and when it began. Never ask for the existing password.",
    steps:["Open the tenant account and verify its status and the user's active role.","Review the user's password-reset requirement, session revocation and relevant security or login protection records.","If authorized, use the existing audited recovery controls; have the user complete any required password change themselves."],
    verify:"The intended user signs in through their own tenant login and can open only their permitted pages.",
    escalate:"Identity cannot be verified, the lock repeatedly returns, or several unrelated accounts are affected.",
    careful:"Never disable login protection, share administrator credentials, or reset another tenant's user.",
    targets:["tenantSupport","security","sessions","tickets"],
  },
  {
    id:"expired-support",category:"access",title:"View as tenant is expired or unavailable",keywords:"impersonation support session expired 20 minutes view as tenant owner disabled",summary:"Recover authorized support access without extending or bypassing the session.",
    gather:"Tenant, requested user and the exact support-access error.",
    steps:["Confirm the company is not suspended and the intended account is an eligible active user.","If the support session expired, return to Users & support and request a new audited session.","Use the actual user's permissions while troubleshooting; exit tenant view when finished."],
    verify:"The support banner identifies the correct company and user, then Exit tenant view returns to the platform.",
    escalate:"No eligible owner exists, access keeps expiring unexpectedly, or the audit fails.",
    targets:["tenantSupport","tenant","tickets"],
  },
  {
    id:"employee-access",category:"access",title:"Staff cannot open a page or use a feature",keywords:"employee permissions role access denied missing menu button restricted staff owner",summary:"Check the person's assigned role and the company's entitlements.",
    gather:"Tenant, affected staff role, page or action and exact error.",
    steps:["Review the affected user's role and whether they are active.","Compare the requested workflow with its server-side permission and any applicable feature/plan restrictions.","Have an authorized owner or administrator change only the necessary grant if justified."],
    verify:"The affected user can perform the approved action; a restricted user still cannot.",
    escalate:"Correct permissions still fail or another company's records are visible.",
    careful:"Do not grant owner or platform administrator access simply to fix a missing button.",
    targets:["tenantSupport","tenantFeatures","features","access","tickets"],
  },
  {
    id:"account-status",category:"access",title:"Account suspended, trial ended or workspace locked",keywords:"suspension suspended inactive trial expired billing locked subscription past due unpaid account status",summary:"Separate subscription restrictions from sign-in problems.",
    gather:"Tenant, account status, plan, trial date and the exact lockout message.",
    steps:["Review Account & plan, subscription status and any recorded suspension reason.","Inspect authorized billing evidence to distinguish an expired trial, unpaid invoice or manual restriction.","Apply only the approved account or billing remedy; record the reason."],
    verify:"The account has the intended status, and the tenant can access only its approved subscription features.",
    escalate:"The subscription is paid but access remains blocked, or a security/compliance hold exists.",
    careful:"Do not bypass suspension or mark an unpaid subscription as paid.",
    targets:["tenant","tenantBilling","billing","tickets"],
  },
  {
    id:"new-tenant",category:"access",title:"Create or onboard a new rental company",keywords:"new tenant signup register create company setup onboarding welcome demo first customer",summary:"Set up a real tenant without duplicating accounts or activating unapproved services.",
    gather:"Legal/business name, approved owner contact, desired slug and selected plan.",
    steps:["Check Organizations for an existing matching account before provisioning.","Use the authorized signup or Create tenant workflow; verify owner access and review core onboarding milestones.","Review inventory, storefront and first-order readiness with the business; keep payments and messaging disabled until approved."],
    verify:"The new owner can sign in, data is isolated, and saved setup milestones reflect actual progress.",
    escalate:"Duplicate identity, unavailable slug, failed signup or an unresolved verification requirement.",
    targets:["tenant","onboarding","tickets"],
  },
  {
    id:"forgot-company",category:"access",title:"Find the right tenant or customer request",keywords:"find rental company owner account search slug tenant id ticket number wrong business duplicate",summary:"Resolve the correct tenant before troubleshooting anything.",
    gather:"Business name, known slug or ticket number; use only the minimum identifiers needed.",
    steps:["Search Organizations and compare company identity, slug and account status.","Use Support Center to locate the associated request or use Tenant users for the verified owner.","Open the selected account's diagnostics; confirm its identity before viewing private records."],
    verify:"The issue and the intended tenant refer to the same organization.",
    escalate:"Multiple records match, or requester authorization cannot be established.",
    targets:["tenant","tickets","users","diagnostics"],
  },
  {
    id:"cannot-book",category:"rentals",title:"Customer cannot complete a booking",keywords:"customer can't book cannot book reserve checkout cart stuck online booking unavailable error no order deposit",summary:"Follow the booking from availability through checkout and payment eligibility.",
    gather:"Tenant, item, date range, quantity, delivery/pickup choice, checkout error and order number if created. No card details.",
    steps:["Run tenant diagnostics and check availability, closed dates, restrictions and visible inventory.","Review delivery area, pricing/deposit rules and whether online card processing is actually enabled.","If an order exists, use the diagnostics order lookup to inspect recorded status and totals before trying again."],
    verify:"An approved isolated test confirms the expected booking path; no duplicate order or charge is created.",
    escalate:"Valid stock remains unavailable, checkout errors persist, or money was taken without a confirmed order.",
    careful:"Never retry a possibly successful card payment or remove rental restrictions just to complete a booking.",
    targets:["diagnostics","tenantSupport","tickets","integrations"],
  },
  {
    id:"item-unavailable",category:"rentals",title:"Item unavailable, missing stock or double-booking",keywords:"inventory item availability unavailable sold out quantity duplicate booking overlapping dates maintenance package stock",summary:"Check available quantities against actual date ranges, existing orders and restrictions.",
    gather:"Exact item or package, event dates, requested quantity and existing order numbers.",
    steps:["Open the tenant's diagnostics availability lookup and compare the requested dates and quantity.","Review the inventory record, active bookings, package component demand and maintenance/availability restrictions in the audited tenant workspace.","Correct verified inventory or order records only with the tenant's approval; don't invent stock."],
    verify:"The same item/date query shows the correct quantity and overlapping bookings remain protected.",
    escalate:"Availability calculations disagree with recorded demand or stock would become negative.",
    targets:["diagnostics","tenantSupport","tickets","catalog"],
  },
  {
    id:"missing-order",category:"rentals",title:"Missing order, quote or confirmation",keywords:"order lookup quote lost missing booking reservation confirmation not found invoice contract order number",summary:"Locate the recorded order and distinguish a quote from a confirmed booking.",
    gather:"Tenant, order number, event date and status shown to the customer.",
    steps:["Use tenant diagnostics order lookup to inspect status, recorded totals and confirmation evidence.","Check whether it is a quote, incomplete checkout, canceled order or confirmed booking.","Review the tenant's order record and message history; resend only after verifying the prior send and receiving approval."],
    verify:"The correct order and status are found and the customer receives an accurate explanation.",
    escalate:"A provider charge has no matching order or records appear inconsistent.",
    targets:["diagnostics","tenantSupport","tickets"],
  },
  {
    id:"wrong-total",category:"rentals",title:"Price, sales tax, deposit or delivery fee is wrong",keywords:"wrong price totals amount tax deposit calculation fee delivery discount coupon addon quote",summary:"Reconcile the stored quote and the tenant's actual configuration.",
    gather:"Order number, expected versus recorded amount, item quantities, address/ZIP and applicable policy.",
    steps:["Use the diagnostics order lookup to review the breakdown and saved totals.","In the authorized tenant workspace, inspect product pricing, tax, deposit, discounts, delivery zones and order options.","Reproduce the calculation without charging a card; review any correction before applying it."],
    verify:"The quote and invoice reflect the approved configuration and the corrected breakdown.",
    escalate:"Tax rules are uncertain, previous payments disagree with the ledger, or recalculation changes an existing contract.",
    careful:"Do not retroactively alter paid transactions or guess tax jurisdiction.",
    targets:["diagnostics","tenantSupport","tickets"],
  },
  {
    id:"delivery",category:"rentals",title:"Delivery, pickup or driver schedule problem",keywords:"delivery pickup collection return driver assignment dispatch routing packing list schedule warehouse zip code out of area",summary:"Check dates, delivery type and actual assignment/fulfillment records.",
    gather:"Order number, event/delivery/pickup dates, address or ZIP and affected driver.",
    steps:["Confirm the order's delivery or customer-pickup choice and dates.","Review the tenant's delivery/service-area rules, driver assignments and recorded movement or return status.","Correct approved scheduling details using the tenant's existing dispatch controls."],
    verify:"The correct movement appears on the intended day with the correct order and assignment.",
    escalate:"A completed movement would be reversed, inventory records disagree, or route pricing is unavailable.",
    targets:["diagnostics","tenantSupport","tickets"],
  },
  {
    id:"restricted-booking",category:"rentals",title:"Do Not Rent restriction blocked a booking",keywords:"do not rent DNR blacklist blocked customer email phone address restricted rental",summary:"Explain the actual restriction match without disclosing another customer's data.",
    gather:"Tenant, booking attempt date and restriction-related error; avoid collecting unnecessary private identifiers.",
    steps:["Check tenant diagnostics for blocked attempts and the actual rental restriction match.","Review the tenant's restriction reason and effective dates using authorized access.","Ask the rental company to review the policy decision; change restrictions only under its documented authorization."],
    verify:"The expected restriction remains enforced and the support request accurately reflects the outcome.",
    escalate:"A suspected false match persists, or the requester asks you to bypass a restriction.",
    targets:["diagnostics","tenantSupport","tickets"],
    careful:"Never silently override a business's Do Not Rent controls.",
  },
  {
    id:"storefront",category:"website",title:"Website is blank, unpublished or not loading",keywords:"website storefront coming soon unpublished publish blank page website offline 404 site down not showing",summary:"Determine whether the site is intentionally unpublished, misconfigured or unavailable.",
    gather:"Tenant, exact public URL, screenshot without private details, device and error.",
    steps:["Review the saved website publication status and any applicable storefront feature policy.","Run tenant diagnostics and compare public storefront behavior with the tenant's signed-in preview.","If authorized, correct approved website configuration or publication state; preserve an intentionally unpublished draft."],
    verify:"The intended public URL serves the approved version on desktop and mobile.",
    escalate:"An approved published site is still unavailable or the problem affects several domains.",
    careful:"Do not publish a test tenant or an unapproved website.",
    targets:["diagnostics","tenantSupport","tenantFeatures","health","tickets"],
  },
  {
    id:"domain",category:"website",title:"Custom domain or HTTPS certificate problem",keywords:"domain DNS SSL HTTPS certificate custom domain website URL redirect wrong host",summary:"Separate domain mapping and certificate issues from application failures.",
    gather:"Exact domain, intended tenant, error and whether the default storefront works.",
    steps:["Review the tenant's saved domain and run the existing diagnostic checks.","Use Operations center and Integrations to inspect recorded certificate and connection evidence if permitted.","Coordinate any required DNS correction with the authorized domain owner."],
    verify:"The intended domain resolves to the correct tenant and presents a valid HTTPS certificate.",
    escalate:"Certificate validation fails, the domain maps to the wrong company or ownership is uncertain.",
    careful:"Never change DNS or move domains without authorization.",
    targets:["diagnostics","operations","integrations","tickets"],
  },
  {
    id:"hidden-products",category:"website",title:"Products or categories missing from storefront",keywords:"hidden item category not showing product image photos display to customer empty catalog public inventory",summary:"Verify actual visibility flags, category placement and publication.",
    gather:"Tenant, item/category name, public page and expected visibility.",
    steps:["Run diagnostics to inspect hidden inventory and relevant visibility settings.","Compare the tenant's item and category settings with its saved storefront version.","Correct only the tenant-approved visibility, media or publication change; keep private stock private."],
    verify:"The expected item appears publicly and deliberately hidden items remain hidden.",
    escalate:"The item is correctly configured but still absent, or a private item becomes public.",
    targets:["diagnostics","tenantSupport","catalogReadiness","tickets"],
  },
  {
    id:"website-edit",category:"website",title:"Website changes not saved or published",keywords:"edit website builder draft save publish preview mobile layout logo homepage pages navigation changes missing",summary:"Distinguish unsaved edits, saved drafts and the currently published version.",
    gather:"Tenant, page or section, device, and the expected edited version.",
    steps:["Check the tenant's website editor in the audited workspace and confirm whether changes are saved as a draft.","Preview the draft on desktop and mobile; check navigation and relevant images.","Publish only after the tenant approves the correct version, then compare with the public page."],
    verify:"The approved version renders correctly at the public URL and existing pages still work.",
    escalate:"Saved edits disappear, publication fails or a rollback is required.",
    targets:["tenantSupport","diagnostics","tickets"],
  },
  {
    id:"catalog",category:"website",title:"Tenant needs inventory templates or catalog help",keywords:"catalog global template import inventory copy equipment item missing images categories bulk setup",summary:"Use approved starter catalog records without copying private inventory.",
    gather:"Tenant's requested categories, actual stock/prices and whether it wants starter templates.",
    steps:["Review the global catalog and catalog readiness for suitable approved templates.","Use the tenant's supported private copy/setup workflow, then confirm its own quantities, pricing and visibility.","Review onboarding and verify product photos and categories; no guessed stock or Friendly customer data."],
    verify:"The copied catalog is private to the tenant and public inventory matches its approved records.",
    escalate:"A copy modifies the shared catalog or another tenant, or a required import is unsupported.",
    targets:["catalog","catalogReadiness","onboarding","tenantSupport","tickets"],
  },
  {
    id:"tenant-payments",category:"payments",title:"Rental customer card payment declined or unavailable",keywords:"stripe connect merchant account rental card payment checkout disabled declined failed deposit not accepting cards verify bank onboarding",summary:"Check the rental company's own merchant eligibility, not the platform subscription.",
    gather:"Tenant, order number, timestamp and exact payment error. Never collect full card numbers, CVC or bank documents in a ticket.",
    steps:["Confirm whether the issue is a rental payment or a CRM subscription.","Review tenant diagnostics and authorized provider connection evidence for the correct connected account and live capabilities.","Have the business owner complete required secure merchant/bank verification; do not retry a charge if its outcome is uncertain."],
    verify:"The processor confirms the correct merchant is eligible and an approved sandbox transaction routes to that tenant.",
    escalate:"Processor restrictions, a possible successful charge with no order, or a tenant/account mismatch.",
    careful:"Do not collect rental funds into the platform account or bypass payment/payout verification.",
    targets:["merchant","diagnostics","integrations","tenantSupport","tickets"],
  },
  {
    id:"payout",category:"payments",title:"Direct deposit missing or payout delayed",keywords:"payout bank direct deposit settlement money not received pending balance bank verification statement voided check",summary:"Distinguish successful card collection from a verified bank payout.",
    gather:"Tenant, provider payout reference, expected date and status; no full bank details.",
    steps:["Confirm the tenant's correct merchant account and payout eligibility through authorized provider evidence.","Review the provider's pending, failed or restricted payout status and any required verification.","Direct the authorized owner to the processor's secure verification flow; reconcile the recorded payment and payout separately."],
    verify:"The processor confirms payout status and destination; the owner independently confirms receipt when applicable.",
    escalate:"Failed/reversed payout, an unknown destination, negative balance or a verification hold.",
    careful:"Never request statements, account numbers or login codes in ordinary support messages.",
    targets:["merchant","integrations","diagnostics","tenantSupport","tickets"],
  },
  {
    id:"subscription",category:"payments",title:"CRM subscription payment or invoice issue",keywords:"stripe invoice subscription billing renewal card monthly annual plan upgrade downgrade cancel failed charge paid unpaid receipt",summary:"Reconcile the CRM's own subscription invoices separately from tenant rental transactions.",
    gather:"Tenant, invoice or subscription reference, billing interval, date and error.",
    steps:["Open Billing & revenue and select the affected tenant's subscription record.","Use the authorized Stripe invoice inspection to compare actual provider state with local status.","If an event is missing, review the authorized reconciliation workflow or escalate; confirm any plan or payment change with the owner."],
    verify:"Provider invoice, subscription, local access state and receipt are consistent.",
    escalate:"Duplicate charge, wrong price, paid invoice with a locked account or unexplained provider mismatch.",
    careful:"Never mark a failed invoice paid or create a real charge as a test.",
    targets:["tenantBilling","billing","revenue","operations","tickets"],
  },
  {
    id:"refund",category:"payments",title:"Refund, duplicate charge or chargeback",keywords:"refund dispute chargeback duplicate payment double charged cancellation reimbursement reversal transfer payment disputed",summary:"Protect against a second financial action until the original transaction is verified.",
    gather:"Tenant, order/invoice number, provider reference, amount, date and the authorized request.",
    steps:["Determine whether the transaction is tenant rental money or platform subscription billing.","Compare recorded payments and provider evidence; distinguish a manual record from a real refund or dispute.","Route the request to the authorized merchant/provider process, including applicable fee and transfer reconciliation. Record the verified outcome."],
    verify:"Provider and local ledger agree on the amount, original transaction and refund/dispute status.",
    escalate:"A disputed transaction, uncertain charge status, cross-tenant mismatch or unauthorized refund request.",
    careful:"Do not issue duplicate refunds, ignore dispute deadlines or reverse funds without authorization.",
    targets:["merchant","diagnostics","tenantBilling","billing","operations","tickets"],
  },
  {
    id:"revenue",category:"payments",title:"Revenue, MRR or subscription totals look wrong",keywords:"revenue MRR ARR recurring subscriptions metrics pricing totals finance estimated verified revenue",summary:"Use actual subscription price evidence rather than tenant order totals.",
    gather:"Report period, metric name and the subscription or invoice references in question.",
    steps:["Compare estimated list-price totals in Billing with the Verified revenue page.","Review provider prices, discounts, trial/cancellation state and records excluded from the estimate.","Reconcile inconsistencies using the authorized billing/operations workflow."],
    verify:"The metric definition and source records agree; unknown coverage is explicitly identified.",
    escalate:"Provider evidence is unavailable or local and actual paid invoices disagree.",
    targets:["revenue","billing","analytics","operations"],
  },
  {
    id:"support-ticket",category:"support",title:"Handle a tenant support ticket or complaint",keywords:"ticket complaint request support response reply conversation urgent unresolved assignment SLA escalation customer",summary:"Resolve the problem using a structured support workflow.",
    gather:"Ticket number, verified tenant, exact symptoms, business impact and relevant time/order reference.",
    steps:["Open Support Center, review the conversation and choose the appropriate priority and assignment.","Open the tenant account or diagnostics for evidence; communicate the next action and avoid promising an unverified fix.","Record internal findings separately from the tenant reply; update the ticket after verifying resolution."],
    verify:"The tenant receives a clear answer and the ticket status accurately reflects the remaining work.",
    escalate:"Money or security is at risk, a deadline is approaching, or multiple tenants are affected.",
    targets:["tickets","diagnostics","library","alerts"],
  },
  {
    id:"no-email",category:"support",title:"Emails, SMS or order reminders not received",keywords:"email sms text message reminder confirmation receipt notification failed not delivered spam resend twilio",summary:"Distinguish recorded sending attempts, provider acceptance and actual delivery.",
    gather:"Tenant, message type, order reference, timestamp and provider error if available.",
    steps:["Review tenant diagnostics and recorded communication failures or missing provider configuration.","Inspect the tenant's authorized sender setup and integration checks; verify the relevant automation is enabled and the recipient is appropriate.","Reconcile prior delivery before any authorized test or resend; use a test recipient and honor opt-outs."],
    verify:"The provider and local message record agree; confirm receipt through an approved test channel.",
    escalate:"Repeated provider failure, a stuck queue, suppression/consent problems or uncertain delivery.",
    targets:["diagnostics","integrations","health","worker","tickets"],
  },
  {
    id:"marketing",category:"support",title:"Marketing campaign, opt-out or automatic message issue",keywords:"marketing campaign autoresponder automation unsubscribe don't send suppression exclusion queued sending email list consent",summary:"Inspect eligibility and scheduling before enabling or repeating sends.",
    gather:"Tenant, campaign or automation name, intended audience and recorded status.",
    steps:["Review the tenant's authorized marketing settings, consent, exclusions and sending state.","Check recorded job activity, limits and worker pause state where authorized.","Correct approved settings and verify a preview or isolated test; honor suppression and unsubscribe decisions."],
    verify:"Only eligible recipients would be included and no duplicate or unapproved live campaign is sent.",
    escalate:"Opt-outs are ignored, the audience crosses tenants, or a queued send cannot be explained.",
    careful:"Never treat imported contacts as automatically subscribed.",
    targets:["tenantSupport","worker","health","tickets"],
  },
  {
    id:"inquiry",category:"support",title:"Website inquiry missing or needs follow-up",keywords:"lead inquiry contact form website message sales customer lead missing follow up",summary:"Locate the recorded platform inquiry or distinguish a tenant booking question.",
    gather:"Submission date, contact channel and minimum identifying details.",
    steps:["Search the private Website inquiries inbox if this is a platform sales/support request.","If it belongs to a rental company's customer, locate the appropriate authorized tenant record or ticket instead.","Verify whether a reply was already sent and record the approved next action."],
    verify:"The inquiry is correctly routed and its recorded status is up to date.",
    escalate:"Submission appears missing or messages were routed to the wrong company.",
    targets:["inquiries","tickets","tenantSupport"],
  },
  {
    id:"announcements",category:"support",title:"Send a platform announcement or maintenance notice",keywords:"announcement maintenance notice communications broadcast tenants alert message platform",summary:"Communicate planned changes without creating unnecessary customer sends.",
    gather:"Purpose, approved audience, timing and confirmed facts.",
    steps:["Use the authorized Communications tool to prepare the platform notice.","Review audience, wording, timing and whether a duplicate notice already exists.","Publish only the approved announcement and confirm it appears for the intended recipients."],
    verify:"The notice is accurate, appropriately scoped and visible in the intended location.",
    escalate:"A sensitive incident, inaccurate audience or uncertain delivery requirement.",
    targets:["communications","tickets","operations"],
  },
  {
    id:"outage",category:"operations",title:"Site is slow, errors or multiple tenants affected",keywords:"outage server error 500 slow blank page database crash downtime not working widespread performance",summary:"Determine whether the issue is tenant-specific or platform-wide.",
    gather:"Affected routes, tenants, timestamps, reproducible error and business impact; redact secrets.",
    steps:["Check System health for the recorded database/runtime signals and latest release.","Use Operations center for recorded job, webhook and certificate evidence; compare affected workflows.","Escalate with reproducible evidence to the deployment operator; use only reviewed recovery procedures."],
    verify:"Affected routes respond successfully and the original workflow works; monitor for repeated failures.",
    escalate:"Cross-tenant outage, persistent server errors, database failure or suspected data exposure.",
    careful:"A green health counter alone does not establish every workflow is healthy.",
    targets:["health","operations","alerts","tickets"],
  },
  {
    id:"webhooks",category:"operations",title:"Webhook failures or data not synchronizing",keywords:"webhook event retry reconciliation provider sync duplicate stripe status mismatch ledger",summary:"Reconcile verified events without replaying irreversible actions blindly.",
    gather:"Event/provider reference, timestamp, tenant scope and sanitized failure reason.",
    steps:["Review Operations center event and job history; confirm signature and tenant/account association.","Compare the provider event with the local transaction or subscription record.","Use only the guarded reconciliation/recovery workflow if available; otherwise escalate for a reviewed fix."],
    verify:"The event is processed once and provider/local records agree without duplicate charges or messages.",
    escalate:"Signature failure, wrong tenant association, repeated processing failure or uncertain financial effects.",
    targets:["operations","health","integrations","billing"],
  },
  {
    id:"worker",category:"operations",title:"Scheduled job or automation stopped running",keywords:"worker cron job scheduler heartbeat automation stopped queue overdue pause limits",summary:"Inspect actual job evidence and intentional pause settings.",
    gather:"Tenant or job, expected schedule, last recorded run and failure.",
    steps:["Check Automation scheduler and System health for recorded heartbeat, pause and queue state.","Review relevant tenant configuration, provider readiness and recorded job errors.","Use the authorized recovery workflow after understanding prior effects; do not unpause all sending automatically."],
    verify:"A bounded approved test or later scheduled execution records the expected result without duplicate side effects.",
    escalate:"Heartbeat stays stale, retries are unsafe or several tenants are affected.",
    targets:["worker","health","operations","alerts"],
  },
  {
    id:"integration",category:"operations",title:"An integration is disconnected or not working",keywords:"integration provider api connect disconnected stripe resend twilio credentials verification configuration",summary:"Separate a saved configuration from verified connectivity.",
    gather:"Tenant, provider, exact error and last known successful use. Do not request secret keys in tickets.",
    steps:["Open Integrations and select the intended tenant; inspect the saved configuration and explicit read-only check.","Review the provider's reported status and required setup without exposing credentials.","Have the authorized owner complete configuration securely, or escalate a failed connection."],
    verify:"Read-only provider evidence and a permitted test establish the specific workflow; no live payment or message is sent automatically.",
    escalate:"Credential exposure, provider restriction, repeated network failures or conflicting account identifiers.",
    targets:["integrations","diagnostics","health","tickets"],
  },
  {
    id:"security",category:"operations",title:"Suspicious login or possible compromised account",keywords:"security suspicious login hacked compromised unauthorized session MFA breach password brute force",summary:"Contain access using the existing guarded security controls.",
    gather:"Affected account, suspicious time/action and sanitized evidence. Never request a password or MFA code.",
    steps:["Review Security center, registered sign-in sessions and available audit evidence.","Have an authorized administrator revoke the affected session or perform approved account recovery; preserve evidence.","Review least-privilege access and MFA state; route suspected compromise to incident response."],
    verify:"Unauthorized sessions no longer work and the legitimate owner can safely access the intended account.",
    escalate:"Suspected data exposure, unauthorized money movement, unknown administrator or recurring access.",
    careful:"Do not turn off MFA or login protection to troubleshoot.",
    targets:["security","sessions","audit","access","tickets"],
  },
  {
    id:"platform-roles",category:"operations",title:"Administrator permissions or access controls",keywords:"platform admin administrator role permissions staff access privilege add admin MFA feature controls",summary:"Grant only the platform capability needed for the work.",
    gather:"Verified staff identity, required function and approving administrator.",
    steps:["Review Administrator roles and identify the minimum necessary capabilities.","Use the authorized security and role-management controls for the approved change.","Review audit/session evidence and test with a restricted role before considering the request complete."],
    verify:"Authorized tasks work, and unrelated tenant, billing and security functions remain unavailable.",
    escalate:"A role appears to grant excess access or the requester is not authorized.",
    targets:["access","security","sessions","audit"],
  },
  {
    id:"feature-flags",category:"operations",title:"Feature missing, plan entitlement or rollout problem",keywords:"feature flag feature missing unavailable plan tier access add on premium entitlement rollout",summary:"Check the actual feature and entitlement before changing access.",
    gather:"Tenant, feature name, subscription plan and expected access.",
    steps:["Review the tenant account and the relevant feature assignment or global flag.","Check whether plan defaults, direct tenant assignment or user permission determines access.","Have the authorized platform administrator apply the approved scoped change; avoid global changes for a single tenant."],
    verify:"The intended tenant/user receives the feature while unaffected tenants retain their existing access.",
    escalate:"Entitlement rules disagree, paid plan evidence is missing or an unrelated tenant changes.",
    targets:["tenantFeatures","features","tenant","settings","tickets"],
  },
  {
    id:"alerts",category:"operations",title:"Review urgent alerts and operational priorities",keywords:"alerts urgent issue priority unanswered support queue failures warnings attention",summary:"Triage recorded issues by actual impact rather than assuming every warning is an outage.",
    gather:"Alert type, tenant, recorded time and supporting details.",
    steps:["Open Support alerts and identify affected tenants, unanswered tickets or recorded failures.","Open the relevant ticket, account or operations record; assess customer, security and payment impact.","Assign or escalate the issue and record the action, then rerun relevant checks."],
    verify:"The underlying issue is resolved or assigned with a clear documented next step.",
    escalate:"Financial/security impact, multiple tenants affected or evidence is missing.",
    targets:["alerts","tickets","health","operations"],
  },
  {
    id:"data-export",category:"data",title:"Export, migrate or correct tenant data",keywords:"data export csv import migration customer list historical orders duplicate backup restore spreadsheet download",summary:"Use supported tenant-scoped export/import procedures with review.",
    gather:"Tenant, requested data type, authorized recipient, date range and source file if needed.",
    steps:["Confirm requester authorization and the intended tenant scope.","Use supported Data administration or tenant import/export workflow; inspect preview/validation and duplicate handling before committing.","Verify counts, representative records and exclusions; keep private files protected and preserve the original."],
    verify:"The approved records match the expected scope, and no unrelated tenant is affected.",
    escalate:"Historical migration is unsupported, source data conflicts or sensitive data could be exposed.",
    careful:"Do not copy credentials, payment secrets or another business's private records.",
    targets:["tenantData","data","tenantSupport","tickets"],
  },
  {
    id:"deletion",category:"data",title:"Archive, delete or restore a tenant account",keywords:"delete erasure archive restore retention hold backup recover permanently remove tenant account",summary:"Respect the platform's guarded data lifecycle rather than deleting immediately.",
    gather:"Verified tenant, authorized request, requested action, retention/legal-hold status and recovery need.",
    steps:["Review Data administration and distinguish archival from permanent database erasure.","Use the guarded Deletion review process where authorized; verify holds, required review period and explicit approvals.","For restoration, coordinate a tested recovery procedure and verify isolation before changing production data."],
    verify:"The requested lifecycle state is confirmed, audit evidence exists and retention obligations are respected.",
    escalate:"Any legal hold, uncertain authorization, missing backup evidence or cross-tenant risk.",
    careful:"Never bypass the 30-day deletion review or run an unreviewed restore on production.",
    targets:["tenantData","data","erasure","audit"],
  },
  {
    id:"reports",category:"data",title:"Analytics, reports or account metrics disagree",keywords:"analytics report metrics dashboard count orders customers traffic product insights revenue usage discrepancies",summary:"Reconcile the metric definition, date range and underlying source.",
    gather:"Exact report, dates/time zone, expected value and scope.",
    steps:["Identify whether the figure is a tenant rental metric, platform subscription metric or observed usage.","Compare Analytics/Product insights or the appropriate tenant report against actual permitted source records.","Review exclusions, date boundaries and missing coverage; report the discrepancy rather than inventing a value."],
    verify:"The metric is reproducible from the appropriate source and its limitations are clear.",
    escalate:"Reconciliation still disagrees or requires unavailable provider data.",
    targets:["analytics","insights","revenue","tenantSupport","tickets"],
  },
  {
    id:"audit",category:"data",title:"Find who changed an account or setting",keywords:"audit history change log who changed settings record action attribution evidence",summary:"Trace an administrative action with actual recorded audit history.",
    gather:"Tenant, approximate time, action and affected record.",
    steps:["Open the permitted Audit log and narrow by available tenant/action filters.","Compare actor, timestamp and recorded action with the related support or account record.","Preserve the relevant evidence and refer unexplained changes to security."],
    verify:"The documented action, scope and actor are supported by the audit evidence.",
    escalate:"No matching audit exists, unauthorized activity is suspected or sensitive data appears exposed.",
    targets:["audit","security","tenantSupport","tickets"],
  },
  {
    id:"platform-settings",category:"data",title:"Review platform plans, settings or defaults",keywords:"settings plan pricing subscription tiers default configuration platform settings custom plans",summary:"Review saved configuration and scope before modifying platform-wide defaults.",
    gather:"Setting or plan, current value, requested change and approval.",
    steps:["Open Settings & plans and inspect the actual current configuration.","Assess whether the change affects all companies or should be a scoped tenant feature/plan adjustment.","Use authorized controls and review billing implications; record the approval and change."],
    verify:"The saved settings and affected plan behavior match the approved change without unintended billing.",
    escalate:"Unclear pricing/entitlements, provider mismatch or an unapproved global change.",
    careful:"Do not change advertised prices or activate live payments without authorization.",
    targets:["settings","features","billing","audit"],
  },
];

export type HelperGuideLink = { label: string; href: string };
export type HelperGuide = Playbook & { links: HelperGuideLink[] };
const fixed: Partial<Record<Target,HelperGuideLink>> = {
  tickets:{label:"Support Center",href:"/admin/support"},library:{label:"Help articles",href:"/admin/support/library"},
  users:{label:"Tenant users",href:"/admin/users"},onboarding:{label:"Onboarding monitor",href:"/admin/onboarding"},
  billing:{label:"Billing & revenue",href:"/admin/billing"},merchant:{label:"Merchant Services",href:"/admin/payments"},revenue:{label:"Verified revenue",href:"/admin/revenue"},
  operations:{label:"Operations center",href:"/admin/operations"},health:{label:"System health",href:"/admin/health"},
  integrations:{label:"Provider connections",href:"/admin/integrations"},alerts:{label:"Support alerts",href:"/admin/alerts"},
  worker:{label:"Automation scheduler",href:"/admin/automation-worker"},communications:{label:"Communications",href:"/admin/communications"},
  inquiries:{label:"Website inquiries",href:"/admin/communications/inquiries"},catalog:{label:"Global catalog",href:"/admin/catalog-templates"},
  catalogReadiness:{label:"Catalog readiness",href:"/admin/catalog-readiness"},features:{label:"Feature flags",href:"/admin/feature-flags"},
  security:{label:"Security center",href:"/admin/security"},sessions:{label:"Sign-in sessions",href:"/admin/sessions"},
  access:{label:"Administrator roles",href:"/admin/access"},audit:{label:"Audit log",href:"/admin/audit-log"},
  settings:{label:"Settings & plans",href:"/admin/settings"},data:{label:"Data administration",href:"/admin/data"},
  erasure:{label:"Deletion review",href:"/admin/data/erasure"},analytics:{label:"Analytics",href:"/admin/analytics"},
  insights:{label:"Product insights",href:"/admin/insights"},
};

export function getHelperTenantId(pathname:string) {
  const id=pathname.match(/^\/admin\/(?:organizations|billing)\/([A-Za-z0-9_-]{1,128})(?:\/|$)/)?.[1];
  return id && id!=="new" && id!=="_platform_internal" ? id : null;
}

function targetLink(target:Target,pathname:string):HelperGuideLink {
  const id=getHelperTenantId(pathname);
  const tenant=id?"/admin/organizations/"+encodeURIComponent(id):"/admin/organizations";
  switch(target){
    case "tenant":return {label:id?"Tenant account":"Find rental company",href:tenant};
    case "diagnostics":return {label:id?"Run tenant diagnostics":"Choose tenant for diagnostics",href:id?tenant+"/diagnostics":tenant};
    case "tenantSupport":return {label:id?"Users & support":"Choose tenant for support",href:id?tenant+"/support":tenant};
    case "tenantBilling":return {label:id?"Tenant billing evidence":"Find tenant subscription",href:id?"/admin/billing/"+encodeURIComponent(id):"/admin/billing"};
    case "tenantFeatures":return {label:id?"Tenant feature access":"Feature flags",href:id?tenant+"/features":"/admin/feature-flags"};
    case "tenantData":return {label:id?"Tenant data & exports":"Data administration",href:id?"/admin/data?org="+encodeURIComponent(id):"/admin/data"};
    default:return fixed[target]!;
  }
}

const stopwords=new Set(["a","an","the","to","of","for","in","on","my","our","me","is","are","it","i","we","how","why","what","can","do","does","not","cant","cannot","with","and","this","help"]);
function termsFor(query:string){return Array.from(new Set(query.toLowerCase().replace(/[’']/g,"").split(/[^a-z0-9]+/).filter(t=>t.length>1&&!stopwords.has(t))));}

export function getPlatformGuides(role:PlatformAccessRole,pathname:string,query="",category:HelperCategory|"all"="all"):HelperGuide[] {
  const terms=termsFor(query);
  const matches=guides.filter(g=>category==="all"||g.category===category).flatMap(g=>{
    const seen=new Set<string>();
    const links=g.targets.flatMap(t=>{
      const link=targetLink(t,pathname);
      // The same route may be the safe fallback for multiple actions.
      if(seen.has(link.href)||!canNavigateAdmin(role,link.href.split("?")[0]))return [];
      // Tenant-specific support and diagnostics still need support rights even
      // when the fallback is the broader organization directory.
      if((t==="diagnostics"||t==="tenantSupport")&&!canNavigateAdmin(role,"/admin/support"))return [];
      seen.add(link.href);return [link];
    });
    if(!links.length)return [];
    const hay=(g.title+" "+g.keywords+" "+g.summary).toLowerCase();
    const hits=terms.filter(t=>hay.includes(t)).length;
    const titleHits=terms.filter(t=>g.title.toLowerCase().includes(t)).length;
    if(terms.length&&hits!==terms.length)return [];
    const score=hits*3+titleHits*4+(g.targets.some(t=>targetLink(t,pathname).href.split("?")[0]===pathname)?1:0);
    return [{guide:{...g,links},score}];
  });
  return matches.sort((a,b)=>b.score-a.score).map(x=>x.guide);
}
