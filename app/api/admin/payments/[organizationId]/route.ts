import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { requirePlatformAdmin } from "@/lib/admin";
import { describeFee, STATUS_COPY, stripeKeyMode, type MerchantStatus } from "@/lib/merchantPayments";

const human = (field: string) => field.replace(/^(individual|company|representative|owners|directors|executives)\./, "$1 ").replace(/[._]/g, " ");

// One merchant account: verification requirements, balance, payouts and the
// Stripe-confirmed charge ledger. Read-only; no personal identity data or
// bank numbers are returned (Stripe only exposes requirement names and the
// bank's last four digits).
export async function GET(_req: Request, { params }: { params: Promise<{ organizationId: string }> }) {
  await requirePlatformAdmin("billing");
  const { organizationId } = await params;
  const [merchant, org, charges, disputes] = await Promise.all([
    prisma.merchantAccount.findUnique({ where: { organizationId } }),
    prisma.organization.findFirst({ where: { id: organizationId, slug: { not: "_platform_internal" } }, select: { id: true, name: true, slug: true, planTier: true, status: true } }),
    prisma.merchantCharge.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.merchantDispute.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  if (!org || !merchant) return NextResponse.json({ error: "Merchant account not found." }, { status: 404 });
  let live: Record<string, unknown> | null = null, liveError: string | null = null;
  if (merchant.stripeAccountId && stripeKeyMode()) {
    try {
      const opts = { stripeAccount: merchant.stripeAccountId, timeout: 8000 };
      const [account, balance, payouts] = await Promise.all([
        stripe.accounts.retrieve(merchant.stripeAccountId, {}, { timeout: 8000 }),
        stripe.balance.retrieve({}, opts).catch(() => null),
        stripe.payouts.list({ limit: 10 }, opts).catch(() => null),
      ]);
      const bank = account.external_accounts?.data?.find((x) => x.object === "bank_account") as { bank_name?: string | null; last4?: string } | undefined;
      live = {
        businessName: account.business_profile?.name || null,
        capabilities: account.capabilities || {},
        controller: account.controller || null,
        currentlyDue: (account.requirements?.currently_due || []).map(human),
        pastDue: (account.requirements?.past_due || []).map(human),
        pendingVerification: (account.requirements?.pending_verification || []).map(human),
        disabledReason: account.requirements?.disabled_reason || null,
        currentDeadline: account.requirements?.current_deadline ? new Date(account.requirements.current_deadline * 1000) : null,
        payoutSchedule: account.settings?.payouts?.schedule || null,
        bank: bank ? { name: bank.bank_name || null, last4: bank.last4 || null } : null,
        balance: balance ? { available: balance.available.filter((b) => b.currency === "usd").reduce((s, b) => s + b.amount, 0), pending: balance.pending.filter((b) => b.currency === "usd").reduce((s, b) => s + b.amount, 0) } : null,
        payouts: payouts ? payouts.data.map((p) => ({ id: p.id, amount: p.amount, status: p.status, arrivalDate: new Date(p.arrival_date * 1000), failureCode: p.failure_code || null })) : null,
      };
    } catch { liveError = "Stripe could not be reached; showing the last synced state."; }
  }
  return NextResponse.json({
    organization: org,
    merchant: { status: merchant.status, statusLabel: STATUS_COPY[merchant.status as MerchantStatus] || merchant.status, stripeAccountId: merchant.stripeAccountId, chargesEnabled: merchant.chargesEnabled, payoutsEnabled: merchant.payoutsEnabled, requirementsDue: merchant.requirementsDue, requirementsPastDue: merchant.requirementsPastDue, fee: merchant.feeBasisPoints !== null && merchant.feeFixedCents !== null ? describeFee(merchant.feeBasisPoints, merchant.feeFixedCents) : null, termsVersion: merchant.termsVersion, termsAcceptedAt: merchant.termsAcceptedAt, paused: Boolean(merchant.pausedAt), pausedReason: merchant.pausedReason, lastSyncedAt: merchant.lastSyncedAt, profile: { legalName: merchant.legalName, businessType: merchant.businessType, website: merchant.website, monthlyVolumeCents: merchant.monthlyVolumeCents, averageTicketCents: merchant.averageTicketCents, maxTicketCents: merchant.maxTicketCents, onlinePercent: merchant.onlinePercent, seasonal: merchant.seasonal } },
    live, liveError,
    charges: charges.map((c) => ({ id: c.id, orderId: c.orderId, amountCents: c.amountCents, applicationFeeCents: c.applicationFeeCents, refundedCents: c.refundedCents, status: c.status, kind: c.kind, liveMode: c.liveMode, createdAt: c.createdAt })),
    disputes: disputes.map((d) => ({ id: d.id, amountCents: d.amountCents, reason: d.reason, status: d.status, evidenceDueBy: d.evidenceDueBy, orderId: d.orderId, createdAt: d.createdAt })),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
