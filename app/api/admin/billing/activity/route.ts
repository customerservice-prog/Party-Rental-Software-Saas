import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { requirePlatformAdmin } from "@/lib/admin";
import { describeStripeSecret, stripeKeyMode } from "@/lib/stripeMode";
import { summarizeActivity } from "@/lib/billingActivity";

// Live, read-only subscription billing activity from Stripe for the platform
// account. Shows only the configured mode (live or test); card details and
// customer emails are never returned.
export async function GET() {
  await requirePlatformAdmin("billing");
  const mode = stripeKeyMode();
  if (!mode) return NextResponse.json({ configured: false, problem: process.env.STRIPE_SECRET_KEY ? describeStripeSecret().text : null }, { headers: { "Cache-Control": "private, no-store" } });
  const since = Math.floor(Date.now() / 1000) - 30 * 86400, opt = { timeout: 10000 };
  try {
    const [charges, invoices, subscriptions, refunds, payouts, balance] = await Promise.all([
      stripe.charges.list({ limit: 100, created: { gte: since } }, opt),
      stripe.invoices.list({ limit: 100, status: "open" }, opt),
      stripe.subscriptions.list({ limit: 100, status: "all" }, opt),
      stripe.refunds.list({ limit: 100, created: { gte: since } }, opt),
      stripe.payouts.list({ limit: 10 }, opt),
      stripe.balance.retrieve({}, opt),
    ]);
    const subs = subscriptions.data.map((s) => ({ id: s.id, status: s.status, customer: typeof s.customer === "string" ? s.customer : s.customer.id, trial_end: s.trial_end, current_period_end: (s as unknown as { current_period_end?: number }).current_period_end ?? null, cancel_at_period_end: s.cancel_at_period_end, canceled_at: s.canceled_at, metadata: s.metadata || {}, livemode: s.livemode }));
    const summary = summarizeActivity({ now: Date.now(), charges: charges.data, invoices: invoices.data, subscriptions: subs, refunds: refunds.data, payouts: payouts.data });
    const customers = [...new Set([...subs.map((s) => s.customer), ...summary.invoices.list.map((i) => i.customer), ...summary.payments.failures.map((f) => f.customer)].filter(Boolean) as string[])];
    const links = await prisma.platformSubscription.findMany({ where: { stripeCustomerId: { in: customers } }, select: { stripeCustomerId: true, organization: { select: { id: true, name: true } } } });
    const names = Object.fromEntries(links.map((l) => [l.stripeCustomerId, l.organization]));
    return NextResponse.json({ configured: true, mode, truncated: { charges: charges.has_more, subscriptions: subscriptions.has_more }, balance: { available: balance.available.filter((b) => b.currency === "usd").reduce((s, b) => s + b.amount, 0), pending: balance.pending.filter((b) => b.currency === "usd").reduce((s, b) => s + b.amount, 0) }, customers: names, ...summary }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    console.error("Billing activity failed", err instanceof Error ? err.name : "unknown");
    return NextResponse.json({ configured: true, mode, error: "Stripe could not be reached. Try again in a moment." }, { status: 502 });
  }
}
