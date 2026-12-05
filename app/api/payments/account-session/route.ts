import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { merchantOwner, noStore } from "@/lib/merchantAuth";
import { accountSessionComponents, paymentsPlatformReady, type MerchantStatus } from "@/lib/merchantPayments";
import { validConnectedAccountId } from "@/lib/tenantPayments";

// Short-lived session for Stripe's embedded components (verification,
// payments, refunds, disputes, payouts, documents) on the owner's own
// merchant account. The client secret is never stored or logged.
export async function POST(request: Request) {
  const ctx = await merchantOwner(request, { write: true });
  if ("response" in ctx) return ctx.response;
  if (!paymentsPlatformReady()) return NextResponse.json({ error: "Party Rental CRM Payments is not available yet." }, { status: 503 });
  const merchant = await prisma.merchantAccount.findUnique({ where: { organizationId: ctx.organization.id } });
  if (!merchant?.stripeAccountId || !validConnectedAccountId(merchant.stripeAccountId)) return NextResponse.json({ error: "Submit the Payments application first." }, { status: 409 });
  if (!merchant.termsAcceptedAt) return NextResponse.json({ error: "Accept the Party Rental CRM Payments fee first." }, { status: 409 });
  const components = accountSessionComponents(merchant.status as MerchantStatus);
  if (!Object.keys(components).length) return NextResponse.json({ error: merchant.status === "paused" ? "Payments for this business are paused. Contact Party Rental CRM support." : "This merchant account cannot be opened. Contact Party Rental CRM support." }, { status: 409 });
  try {
    const session = await stripe.accountSessions.create({ account: merchant.stripeAccountId, components }, { timeout: 8000 });
    return NextResponse.json({ clientSecret: session.client_secret }, { headers: noStore });
  } catch (err) {
    console.error("Account session failed", err instanceof Error ? err.name : "unknown");
    return NextResponse.json({ error: "We could not open secure payments right now. Try again in a moment." }, { status: 502 });
  }
}
