import { NextResponse } from "next/server";
import { requireCurrentOrganization } from "@/lib/tenant";
import { requireOwnerSession, authzErrorResponse } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { tenantMutationOriginAllowed } from "@/lib/tenantMutationOrigin";
import { validConnectedAccountId } from "@/lib/tenantPayments";

// Each rental company connects its OWN Stripe account (Express) to collect
// deposits and balances from its customers. Party Rental CRM subscription
// revenue never mixes with these funds.

export async function GET() {
  const organization = await requireCurrentOrganization();
  try { await requireOwnerSession(organization.id); } catch (err) { return authzErrorResponse(err); }
  if (!organization.stripeAccountId) return NextResponse.json({ connected: false });
  if (!validConnectedAccountId(organization.stripeAccountId)) return NextResponse.json({ connected: true, error: "The saved Stripe account is not valid. Contact support." }, { status: 409 });
  try {
    const account = await stripe.accounts.retrieve(organization.stripeAccountId, {}, { timeout: 8000, maxNetworkRetries: 1 });
    return NextResponse.json({
      connected: true,
      chargesEnabled: account.charges_enabled,
      payoutsEnabled: account.payouts_enabled,
      detailsSubmitted: account.details_submitted,
      requirementsDue: (account.requirements?.currently_due || []).length,
      disabledReason: account.requirements?.disabled_reason || null,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ connected: true, error: "Stripe could not be reached. Try again in a moment." }, { status: 502 });
  }
}

export async function POST(request: Request) {
  const organization = await requireCurrentOrganization();
  let session;
  try { session = await requireOwnerSession(organization.id); } catch (err) { return authzErrorResponse(err); }
  if (!tenantMutationOriginAllowed(request, organization)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  if (session.effectiveUserId) return NextResponse.json({ error: "Only the business owner can connect their Stripe account. Platform support cannot start this for them." }, { status: 403 });
  if (!process.env.STRIPE_SECRET_KEY) return NextResponse.json({ error: "Online payments are not available on the platform yet." }, { status: 503 });

  let accountId = organization.stripeAccountId;
  try {
    if (!accountId) {
      const account = await stripe.accounts.create({
        type: "express",
        country: "US",
        email: organization.contactEmail || undefined,
        business_profile: { name: organization.name, mcc: "7394", product_description: "Party and event equipment rentals" },
        capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
        metadata: { organizationId: organization.id },
      }, { idempotencyKey: "connect-account-" + organization.id });
      accountId = account.id;
      // Only store the new account if no other request stored one first.
      const stored = await prisma.organization.updateMany({ where: { id: organization.id, stripeAccountId: null }, data: { stripeAccountId: accountId } });
      if (!stored.count) accountId = (await prisma.organization.findUnique({ where: { id: organization.id }, select: { stripeAccountId: true } }))?.stripeAccountId || accountId;
      await prisma.auditLog.create({ data: { organizationId: organization.id, action: "tenant.payments.connect_started", performedBy: session.id, details: JSON.stringify({ accountId }) } });
    }
    if (!validConnectedAccountId(accountId)) return NextResponse.json({ error: "The saved Stripe account is not valid. Contact support." }, { status: 409 });
    const appUrl = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${appUrl}/dashboard/settings/business?payments=refresh`,
      return_url: `${appUrl}/dashboard/settings/business?payments=return`,
      type: "account_onboarding",
    });
    return NextResponse.json({ url: accountLink.url });
  } catch (err) {
    console.error("Stripe Connect onboarding link failed", err instanceof Error ? err.name : "unknown");
    return NextResponse.json({ error: "We could not open Stripe onboarding right now. Please try again in a moment." }, { status: 502 });
  }
}
