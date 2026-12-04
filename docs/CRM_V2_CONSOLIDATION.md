# Party Rental CRM 2.0 — consolidation and release gates

Single canonical development repository: customerservice-prog/Party-Rental-Software-Saas.
Develop on v2; merge to main only after the required isolated validation.
This document supersedes the earlier incremental roadmap for the v2 release, not the existing security requirements in AGENTS.md.

## Sources and boundaries
- Current CRM (baseline commit 582975c3596161a6c7e73071560ae1907b1d0157): Next.js, Prisma, PostgreSQL, tenant authentication, storefronts, orders, dispatch, operations and platform admin.
- Historical rental_app, refactor/extract-services: ERS-inspired workflows, original Coach (static/control/tour/walkthroughs.json: 13 page guides, 9 task guides, 12 checklist entries), first-time onboarding, theme library, help center and reports.
- www.friendlypartyrental.com: live operational reference, especially latest checkout, marketing, reports, scheduling, employee tools and company settings. Never change or delete the live repository as part of consolidation.
- Reimplement relevant workflows against the current schema and permission checks. Do not copy customer data, payment credentials, proprietary third-party assets, old migrations, or company-specific settings into the SaaS.
- Legacy rental_app remains read-only until a feature-by-feature migration, backup/restore and explicit retirement verification are complete. Do not confuse removing a repository with migrating its production data. Do not retain a second active SaaS implementation.

## Required product
Every signup creates a separately branded company and owner login. Owners and employees see only that company's records; permission enforcement is server-side. Each company has a customizable public booking website. Platform owner console is a distinct role and never exposed to tenants. Support access must be scoped, time-limited and audited. All default configurations and sample content must be honest, editable and not claim nonexistent inventory.

## Migration inventory
| Department | Current evidence | Release requirement |
|---|---|---|
| Tenant identity | Auth, signup, organization, role, support session code exists | Two-company browser and API isolation, staff role tests, suspended tenant checks, recovery and signup tests |
| Onboarding | Current basic onboarding; legacy computed checklist | Real readiness checks for contact, branding, theme, inventory, prices, tax, contracts, payment test, website preview; skip/resume; no false completion |
| Coach / training | Legacy walkthrough definitions; v2 contextual searchable lessons | Map each actual control to verified instructions, highlight real elements, cover exceptions and staff-specific lessons, add verified onboarding progress, mobile/keyboard QA |
| Home and navigation | Friendly-style ten tabs and All tools | Consistent easy access to all permitted modules, contextual help and mobile navigation |
| Booking / customers | Current quote, payment, order edits, customer restrictions and rainchecks | Quote-to-booking, deposits, multi-day conflict checks, cancellation, real refunds, store credits, tax, walk-in and fulfillment transitions |
| Inventory | Catalog, packages, CSV import, units | Actual quantities, variants, condition, price/availability rules, accessories, maintenance, no double booking |
| Delivery / warehouse | Dispatch, driver app, packing and returns | Assigned jobs, loading, proof, pickup, damage and missing reconciliation; no fabricated GPS |
| Company settings | Existing settings page explicitly disables many entries | Implement genuine service areas, pricing tiers, adjustments, special fees, availability rules, multiple locations, documents and remaining operational settings, or explicitly mark unavailable |
| Marketing | Templates, reminders, messages; dedicated campaign builder/gallery absent | Campaign entities, audience selection, opt-outs, don't-send exclusions, previews, scheduler, idempotency, delivery logs and provider test |
| Website | Existing storefront and visual builder; old theme library | Distinct themes, safe asset handling, pages, mobile preview, publish and verified custom domains, tenant-specific catalog |
| Reporting | Reports, analytics, exports | Reconcile payments/refunds/tax and operational data, date filters, permissions, no invented metrics |
| Staff | Roles, drivers, staff, workforce and sessions | Least privilege, separate driver access, onboarding and employee training, account revocation |
| Marketplace | Add-on routes exist; RentSketch integration must be verified | Tenant-specific connection, consent, entitlement, installation, preview and removal; no data leak |
| Platform admin | Existing tenant and platform operations console | Subscription state, support, account management, accurate aggregate metrics, incident controls |
| Payments | Current billing routes and integrations; readiness not established | Separate SaaS subscriptions from tenant customer payments; sandbox testing and webhook idempotency; payment activation last |
| Deployment and backups | Prior Railway project not visible to connected account | Locate/recover existing data before replacement, verified staging, isolated restore drill, production monitoring, documented rollback |

## Release checks
1. All existing CI regression tests, TypeScript typecheck, production build, isolated database and browser checks pass; expand tests for every migrated feature.
2. No writes to production tenants during QA. Use two synthetic businesses, separate owners, restricted staff and drivers; test cross-tenant reads and writes as well as unauthenticated and suspended access.
3. Walk through a new tenant from registration to a test booking, fulfillment and return using only the UI and Coach. Repeat on desktop and mobile.
4. No placeholder button, fake success, unverified payment, campaign or public availability. Unsupported functionality stays explicitly unavailable.
5. Verify backup restore and deployment rollback; verify live website, authentication and tenant routing before enabling paid billing.
6. Record proof of migration and rollback before retiring historical source. Keep the Friendly live site operational.

## First v2 change
Contextual Coach lessons link only to existing CRM routes, teach known workflows and disclose unsupported features. The lessons are instructional, not a live operational readiness check or an AI action executor. No production data, provider calls or schema changes are introduced.
