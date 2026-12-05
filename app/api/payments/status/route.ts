import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { merchantOwner, noStore } from "@/lib/merchantAuth";
import { approvedFeeSchedule, deriveMerchantStatus, describeFee, merchantSyncFields, paymentsPlatformReady, PAYMENTS_BRAND, publishableKey, STATUS_COPY, stripeKeyMode, type MerchantStatus } from "@/lib/merchantPayments";

// The owner's view of Party Rental CRM Payments. Status is refreshed from
// Stripe so returning from verification shows the real state immediately.
export async function GET(request: Request) {
  const ctx = await merchantOwner(request);
  if ("response" in ctx) return ctx.response;
  const schedule = await approvedFeeSchedule();
  let merchant = await prisma.merchantAccount.findUnique({ where: { organizationId: ctx.organization.id } });
  if (merchant?.stripeAccountId && stripeKeyMode()) {
    try {
      const account = await stripe.accounts.retrieve(merchant.stripeAccountId, {}, { timeout: 8000, maxNetworkRetries: 1 });
      merchant = await prisma.merchantAccount.update({ where: { id: merchant.id }, data: { ...merchantSyncFields(account), status: deriveMerchantStatus(account, Boolean(merchant.pausedAt)) } });
    } catch { /* keep the last known state */ }
  }
  const status = (merchant?.status || "not_started") as MerchantStatus;
  return NextResponse.json({
    brand: PAYMENTS_BRAND,
    platformReady: paymentsPlatformReady(),
    testMode: stripeKeyMode() === "test",
    supportView: ctx.supportView,
    publishableKey: ctx.supportView ? null : publishableKey(),
    feeSchedule: schedule ? { basisPoints: schedule.basisPoints, fixedCents: schedule.fixedCents, version: schedule.version, label: describeFee(schedule.basisPoints, schedule.fixedCents) } : null,
    business: { name: ctx.organization.name, website: null },
    merchant: merchant ? {
      status, statusLabel: STATUS_COPY[status], applied: Boolean(merchant.stripeAccountId),
      chargesEnabled: merchant.chargesEnabled, payoutsEnabled: merchant.payoutsEnabled, requirementsDue: merchant.requirementsDue, requirementsPastDue: merchant.requirementsPastDue,
      acceptedFee: merchant.feeBasisPoints !== null && merchant.feeFixedCents !== null ? { basisPoints: merchant.feeBasisPoints, fixedCents: merchant.feeFixedCents, label: describeFee(merchant.feeBasisPoints, merchant.feeFixedCents) } : null,
      termsAcceptedAt: merchant.termsAcceptedAt, pausedReason: merchant.pausedAt ? merchant.pausedReason : null,
      profile: { legalName: merchant.legalName, businessType: merchant.businessType, website: merchant.website, monthlyVolume: merchant.monthlyVolumeCents !== null ? merchant.monthlyVolumeCents / 100 : null, averageTicket: merchant.averageTicketCents !== null ? merchant.averageTicketCents / 100 : null, maxTicket: merchant.maxTicketCents !== null ? merchant.maxTicketCents / 100 : null, onlinePercent: merchant.onlinePercent, seasonal: merchant.seasonal },
    } : { status: "not_started", statusLabel: STATUS_COPY.not_started, applied: false },
  }, { headers: noStore });
}
