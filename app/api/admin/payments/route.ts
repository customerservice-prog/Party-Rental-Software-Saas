import { NextResponse } from "next/server";
import { checkPaymentProvider } from "@/lib/paymentProviderProbe";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { requirePlatformAdmin, getPlatformAdminAccess } from "@/lib/admin";
import { isAdminRequestOriginAllowed } from "@/lib/adminRequest";
import { platformAllows } from "@/lib/platformCapabilities";
import { approvedFeeSchedule, deriveMerchantStatus, describeFee, FEE_SCHEDULE_SETTING, MAX_FEE_BASIS_POINTS, MAX_FEE_FIXED_CENTS, merchantSyncFields, publishableKey, STATUS_COPY, stripeKeyMode, type MerchantStatus } from "@/lib/merchantPayments";

const noStore = { "Cache-Control": "private, no-store" };
const DAY = 86400000;

// Merchant Services: oversight of Party Rental CRM Payments. Every figure comes
// from Stripe-confirmed records (webhook ledger) or a live Stripe read; secrets
// are reported for presence only.
export async function GET() {
  await requirePlatformAdmin("billing");
  const since30 = new Date(Date.now() - 30 * DAY);
  const [schedule, merchants, charges30, chargesAll, disputes, failedEvents, feeHistory] = await Promise.all([
    approvedFeeSchedule(),
    prisma.merchantAccount.findMany({ orderBy: { updatedAt: "desc" }, take: 500 }),
    prisma.merchantCharge.groupBy({ by: ["organizationId"], where: { createdAt: { gte: since30 } }, _sum: { amountCents: true, applicationFeeCents: true, refundedCents: true }, _count: { _all: true } }),
    prisma.merchantCharge.aggregate({ _sum: { amountCents: true, applicationFeeCents: true, refundedCents: true }, _count: { _all: true } }),
    prisma.merchantDispute.findMany({ where: { status: { notIn: ["won", "lost", "warning_closed", "charge_refunded"] } }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.paymentsWebhookReceipt.count({ where: { state: { in: ["failed", "rejected"] }, receivedAt: { gte: new Date(Date.now() - 7 * DAY) } } }),
    prisma.auditLog.findMany({ where: { action: "platform.payments.fee_approved" }, orderBy: { createdAt: "desc" }, take: 10, select: { details: true, performedBy: true, createdAt: true } }),
  ]);
  const orgs = await prisma.organization.findMany({ where: { id: { in: [...new Set([...merchants.map((m) => m.organizationId), ...disputes.map((d) => d.organizationId)])] } }, select: { id: true, name: true, slug: true, planTier: true, status: true } });
  const orgOf = (id: string) => orgs.find((o) => o.id === id) || null;
  const volumeOf = (id: string) => charges30.find((c) => c.organizationId === id);
  const sum30 = charges30.reduce((a, c) => ({ amount: a.amount + (c._sum.amountCents || 0), fees: a.fees + (c._sum.applicationFeeCents || 0), refunds: a.refunds + (c._sum.refundedCents || 0), count: a.count + c._count._all }), { amount: 0, fees: 0, refunds: 0, count: 0 });
  return NextResponse.json({
    platform: { mode: stripeKeyMode(), secretKey: Boolean(stripeKeyMode()), publishableKey: Boolean(publishableKey()), connectWebhook: Boolean(process.env.STRIPE_CONNECT_WEBHOOK_SECRET), subscriptionWebhook: Boolean(process.env.STRIPE_PLATFORM_WEBHOOK_SECRET), failedEvents7d: failedEvents },
    feeSchedule: schedule ? { ...schedule, label: describeFee(schedule.basisPoints, schedule.fixedCents) } : null,
    feeLimits: { maxBasisPoints: MAX_FEE_BASIS_POINTS, maxFixedCents: MAX_FEE_FIXED_CENTS },
    feeHistory: feeHistory.map((h) => ({ ...JSON.parse(h.details || "{}"), performedBy: h.performedBy, createdAt: h.createdAt })),
    totals: { last30: sum30, allTime: { amount: chargesAll._sum.amountCents || 0, fees: chargesAll._sum.applicationFeeCents || 0, refunds: chargesAll._sum.refundedCents || 0, count: chargesAll._count._all } },
    statusCounts: Object.fromEntries(Object.keys(STATUS_COPY).map((k) => [k, merchants.filter((m) => m.status === k).length])),
    merchants: merchants.map((m) => ({ organizationId: m.organizationId, organization: orgOf(m.organizationId), status: m.status, statusLabel: STATUS_COPY[m.status as MerchantStatus] || m.status, applied: Boolean(m.stripeAccountId), chargesEnabled: m.chargesEnabled, payoutsEnabled: m.payoutsEnabled, requirementsDue: m.requirementsDue, requirementsPastDue: m.requirementsPastDue, disabledReason: m.disabledReason, fee: m.feeBasisPoints !== null && m.feeFixedCents !== null ? describeFee(m.feeBasisPoints, m.feeFixedCents) : null, feeCurrent: Boolean(schedule && m.feeBasisPoints === schedule.basisPoints && m.feeFixedCents === schedule.fixedCents), monthlyVolumeExpected: m.monthlyVolumeCents, paused: Boolean(m.pausedAt), pausedReason: m.pausedReason, lastSyncedAt: m.lastSyncedAt, volume30: volumeOf(m.organizationId)?._sum.amountCents || 0, fees30: volumeOf(m.organizationId)?._sum.applicationFeeCents || 0, charges30: volumeOf(m.organizationId)?._count._all || 0 })),
    disputes: disputes.map((d) => ({ id: d.id, organization: orgOf(d.organizationId), amountCents: d.amountCents, reason: d.reason, status: d.status, evidenceDueBy: d.evidenceDueBy, orderId: d.orderId, createdAt: d.createdAt })),
  }, { headers: noStore });
}

export async function POST(request: Request) {
  const session = await requirePlatformAdmin("billing");
  if (!isAdminRequestOriginAllowed(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const actor = (session.user as { id: string }).id;
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const action = String(body.action || "");

  if (action === "provider.check") {
    return NextResponse.json({ probe: await checkPaymentProvider() }, { headers: noStore });
  }

  if (action === "fee.approve") {
    const role = await getPlatformAdminAccess(actor);
    if (!role || !platformAllows(role, "platform")) return NextResponse.json({ error: "Only a platform administrator can approve the Payments fee." }, { status: 403 });
    const bp = Number(body.basisPoints), fixed = Number(body.fixedCents);
    if (!Number.isInteger(bp) || bp < 0 || bp > MAX_FEE_BASIS_POINTS || !Number.isInteger(fixed) || fixed < 0 || fixed > MAX_FEE_FIXED_CENTS) return NextResponse.json({ error: "Enter a fee from 0% to 3% and a fixed amount from 0¢ to $1.00." }, { status: 400 });
    if (body.confirm !== "APPROVE") return NextResponse.json({ error: "Type APPROVE to confirm the new fee." }, { status: 400 });
    const current = await approvedFeeSchedule();
    const schedule = { basisPoints: bp, fixedCents: fixed, approvedBy: actor, approvedAt: new Date().toISOString(), version: (current?.version || 0) + 1 };
    await prisma.$executeRawUnsafe(`INSERT INTO "PlatformSetting" ("key","value","updatedBy","updatedAt") VALUES ($1,$2::jsonb,$3,CURRENT_TIMESTAMP) ON CONFLICT ("key") DO UPDATE SET "value"=EXCLUDED."value","updatedBy"=EXCLUDED."updatedBy","updatedAt"=CURRENT_TIMESTAMP`, FEE_SCHEDULE_SETTING, JSON.stringify(schedule), actor);
    await prisma.auditLog.create({ data: { action: "platform.payments.fee_approved", performedBy: actor, details: JSON.stringify({ basisPoints: bp, fixedCents: fixed, version: schedule.version, previous: current ? { basisPoints: current.basisPoints, fixedCents: current.fixedCents, version: current.version } : null }) } });
    return NextResponse.json({ success: true, feeSchedule: { ...schedule, label: describeFee(bp, fixed) } });
  }

  const organizationId = String(body.organizationId || "").slice(0, 100);
  const merchant = organizationId ? await prisma.merchantAccount.findUnique({ where: { organizationId } }) : null;
  if (!merchant) return NextResponse.json({ error: "Merchant account not found." }, { status: 404 });

  if (action === "merchant.pause") {
    const reason = String(body.reason || "").trim().slice(0, 300);
    if (reason.length < 5) return NextResponse.json({ error: "Give a reason the tenant will see." }, { status: 400 });
    await prisma.merchantAccount.update({ where: { id: merchant.id }, data: { pausedAt: new Date(), pausedReason: reason, pausedBy: actor, status: "paused" } });
    await prisma.auditLog.create({ data: { organizationId, action: "platform.payments.merchant_paused", performedBy: actor, details: JSON.stringify({ reason }) } });
    return NextResponse.json({ success: true });
  }
  if (action === "merchant.resume" || action === "merchant.refresh") {
    let fields = {};
    if (merchant.stripeAccountId && stripeKeyMode()) {
      try { const account = await stripe.accounts.retrieve(merchant.stripeAccountId, {}, { timeout: 8000 }); fields = { ...merchantSyncFields(account), status: deriveMerchantStatus(account, action === "merchant.refresh" && Boolean(merchant.pausedAt)) }; }
      catch { if (action === "merchant.refresh") return NextResponse.json({ error: "Stripe could not be reached. Try again." }, { status: 502 }); }
    }
    if (action === "merchant.resume") {
      await prisma.merchantAccount.update({ where: { id: merchant.id }, data: { pausedAt: null, pausedReason: null, pausedBy: null, ...(Object.keys(fields).length ? fields : { status: merchant.stripeAccountId ? "verification" : "not_started" }) } });
      await prisma.auditLog.create({ data: { organizationId, action: "platform.payments.merchant_resumed", performedBy: actor, details: "{}" } });
    } else await prisma.merchantAccount.update({ where: { id: merchant.id }, data: fields });
    return NextResponse.json({ success: true });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
