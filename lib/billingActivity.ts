import type Stripe from "stripe";

// Platform (subscription) billing activity from Stripe records. Rental
// payments run as direct charges on merchant accounts, so everything on the
// platform account here is Party Rental CRM revenue.
export type ActivityInput = {
  now: number;
  charges: Pick<Stripe.Charge, "id" | "amount" | "amount_refunded" | "status" | "paid" | "created" | "customer" | "failure_message" | "livemode">[];
  invoices: Pick<Stripe.Invoice, "id" | "status" | "amount_due" | "amount_paid" | "amount_remaining" | "customer" | "due_date" | "created" | "attempt_count" | "next_payment_attempt" | "number" | "livemode">[];
  subscriptions: { id: string; status: string; customer: string; trial_end: number | null; current_period_end: number | null; cancel_at_period_end: boolean; canceled_at: number | null; metadata: Record<string, string>; livemode: boolean }[];
  refunds: Pick<Stripe.Refund, "id" | "amount" | "status" | "created" | "reason">[];
  payouts: Pick<Stripe.Payout, "id" | "amount" | "status" | "arrival_date" | "failure_code" | "created">[];
};
const DAY = 86400;
const custId = (c: unknown) => typeof c === "string" ? c : (c as { id?: string } | null)?.id || null;

export function summarizeActivity(a: ActivityInput) {
  const now = Math.floor(a.now / 1000), since30 = now - 30 * DAY;
  const recentCharges = a.charges.filter((c) => c.created >= since30);
  const succeeded = recentCharges.filter((c) => c.status === "succeeded" && c.paid);
  const failed = recentCharges.filter((c) => c.status === "failed");
  const open = a.invoices.filter((i) => i.status === "open" && (i.amount_remaining || 0) > 0);
  const subs = a.subscriptions;
  return {
    payments: { succeededCount: succeeded.length, succeededCents: succeeded.reduce((s, c) => s + c.amount, 0), failedCount: failed.length, failedCents: failed.reduce((s, c) => s + c.amount, 0), failures: failed.slice(0, 20).map((c) => ({ id: c.id, amountCents: c.amount, customer: custId(c.customer), message: c.failure_message || null, created: c.created })) },
    invoices: { openCount: open.length, outstandingCents: open.reduce((s, i) => s + (i.amount_remaining || 0), 0), overdue: open.filter((i) => i.due_date && i.due_date < now).length, retrying: open.filter((i) => (i.attempt_count || 0) > 0 && i.next_payment_attempt).length, list: open.slice(0, 20).map((i) => ({ id: i.id, number: i.number || null, customer: custId(i.customer), amountRemainingCents: i.amount_remaining || 0, dueDate: i.due_date || null, attempts: i.attempt_count || 0, nextAttempt: i.next_payment_attempt || null })) },
    trialsEnding: subs.filter((s) => s.status === "trialing" && s.trial_end && s.trial_end >= now && s.trial_end <= now + 14 * DAY).sort((x, y) => (x.trial_end || 0) - (y.trial_end || 0)).map((s) => ({ id: s.id, customer: s.customer, organizationId: s.metadata.organizationId || null, at: s.trial_end })),
    renewals: subs.filter((s) => s.status === "active" && !s.cancel_at_period_end && s.current_period_end && s.current_period_end >= now && s.current_period_end <= now + 7 * DAY).sort((x, y) => (x.current_period_end || 0) - (y.current_period_end || 0)).map((s) => ({ id: s.id, customer: s.customer, organizationId: s.metadata.organizationId || null, at: s.current_period_end })),
    cancellations: { scheduled: subs.filter((s) => s.cancel_at_period_end && ["active", "trialing", "past_due"].includes(s.status)).map((s) => ({ id: s.id, customer: s.customer, organizationId: s.metadata.organizationId || null, at: s.current_period_end })), last30: subs.filter((s) => s.canceled_at && s.canceled_at >= since30).map((s) => ({ id: s.id, customer: s.customer, organizationId: s.metadata.organizationId || null, at: s.canceled_at })) },
    refunds: { count: a.refunds.filter((r) => r.created >= since30 && r.status !== "failed" && r.status !== "canceled").length, cents: a.refunds.filter((r) => r.created >= since30 && r.status !== "failed" && r.status !== "canceled").reduce((s, r) => s + r.amount, 0) },
    payouts: a.payouts.slice(0, 10).map((p) => ({ id: p.id, amountCents: p.amount, status: p.status, arrival: p.arrival_date, failureCode: p.failure_code || null })),
    statusCounts: subs.reduce((m: Record<string, number>, s) => { m[s.status] = (m[s.status] || 0) + 1; return m; }, {}),
  };
}
