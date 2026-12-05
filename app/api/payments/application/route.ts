import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { merchantOwner, noStore } from "@/lib/merchantAuth";
import { approvedFeeSchedule, merchantAccountCreateParams, paymentsPlatformReady, parseProcessingProfile, PAYMENTS_TERMS_VERSION, publishableKey } from "@/lib/merchantPayments";
import { validConnectedAccountId } from "@/lib/tenantPayments";

const network = (req: Request) => createHash("sha256").update("payments-terms:" + (process.env.NEXTAUTH_SECRET || "") + ":" + ((req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown")).digest("hex").slice(0, 32);

// Saves the processing profile and the owner's acceptance of the approved
// Party Rental CRM Payments fee, then provisions the merchant account on
// Stripe behind the scenes. Identity, tax, ownership and bank details are
// collected by Stripe in the embedded verification step, never here.
export async function POST(request: Request) {
  const ctx = await merchantOwner(request, { write: true });
  if ("response" in ctx) return ctx.response;
  if (!paymentsPlatformReady()) return NextResponse.json({ error: "Party Rental CRM Payments is not open for applications yet." }, { status: 503 });
  const schedule = await approvedFeeSchedule();
  if (!schedule) return NextResponse.json({ error: "Party Rental CRM Payments is not open for applications yet." }, { status: 503 });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Send the application again." }, { status: 400 });
  if (body.acceptTerms !== true) return NextResponse.json({ error: "Confirm you are authorized to apply and agree to the fee to continue." }, { status: 400 });
  if (body.feeVersion !== schedule.version) return NextResponse.json({ error: "The Party Rental CRM Payments fee was updated. Review the new fee and submit again." }, { status: 409 });
  const parsed = parseProcessingProfile(body);
  if (!parsed.profile) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const profile = parsed.profile, org = ctx.organization;

  const existing = await prisma.merchantAccount.findUnique({ where: { organizationId: org.id } });
  if (existing?.pausedAt) return NextResponse.json({ error: "Payments for this business are paused. Contact Party Rental CRM support." }, { status: 409 });
  const accepted = { feeBasisPoints: schedule.basisPoints, feeFixedCents: schedule.fixedCents, termsVersion: PAYMENTS_TERMS_VERSION, termsAcceptedAt: new Date(), termsAcceptedBy: ctx.session.id, termsAcceptedNetwork: network(request) };
  const profileData = { legalName: profile.legalName, businessType: profile.businessType, website: profile.website, monthlyVolumeCents: profile.monthlyVolumeCents, averageTicketCents: profile.averageTicketCents, maxTicketCents: profile.maxTicketCents, onlinePercent: profile.onlinePercent, seasonal: profile.seasonal };
  let merchant = existing
    ? await prisma.merchantAccount.update({ where: { id: existing.id }, data: { ...profileData, ...accepted } })
    : await prisma.merchantAccount.create({ data: { organizationId: org.id, ...profileData, ...accepted } });

  let accountId = merchant.stripeAccountId || (validConnectedAccountId(org.stripeAccountId) ? org.stripeAccountId : null);
  try {
    if (!accountId) {
      const base = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
      const account = await stripe.accounts.create(merchantAccountCreateParams({ id: org.id, name: org.name, contactEmail: org.contactEmail }, profile, base ? base + "/t/" + org.slug : null), { idempotencyKey: "prcrm-merchant-" + org.id });
      accountId = account.id;
    }
    merchant = await prisma.merchantAccount.update({ where: { id: merchant.id }, data: { stripeAccountId: accountId, status: merchant.status === "not_started" ? "verification" : merchant.status } });
    await prisma.organization.updateMany({ where: { id: org.id, OR: [{ stripeAccountId: null }, { stripeAccountId: accountId }] }, data: { stripeAccountId: accountId } });
  } catch (err) {
    console.error("Merchant account provisioning failed", err instanceof Error ? err.name : "unknown");
    return NextResponse.json({ error: "We saved your application but could not start verification right now. Try again in a few minutes." }, { status: 502 });
  }
  await prisma.auditLog.create({ data: { organizationId: org.id, action: existing?.termsAcceptedAt ? "payments.application.updated" : "payments.application.submitted", performedBy: ctx.session.id, details: JSON.stringify({ feeBasisPoints: schedule.basisPoints, feeFixedCents: schedule.fixedCents, feeVersion: schedule.version, termsVersion: PAYMENTS_TERMS_VERSION, monthlyVolumeCents: profile.monthlyVolumeCents }) } });
  return NextResponse.json({ status: merchant.status, publishableKey: publishableKey() }, { headers: noStore });
}
