import { randomUUID } from "node:crypto";
import type Stripe from "stripe";
import { prisma } from "./prisma";
import { deriveMerchantStatus, merchantSyncFields, stripeKeyMode } from "./merchantPayments";
import { isStaffCardKind } from "./virtualTerminal";

// Events from Party Rental CRM Payments merchant accounts (Connect webhook).
// Every event is tied to exactly one merchant account (event.account) and is
// processed only for the tenant that owns that account; metadata that names a
// different tenant is refused. Receipts make Stripe retries harmless.

export class PaymentsEventError extends Error { constructor(public code: string) { super(code); } }
type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
const cents = (n: number) => Math.round(n * 100);
const dollars = (c: number) => Math.round(c) / 100;

async function setReceipt(eventId: string, state: string, errorCode: string | null, organizationId?: string | null) {
  await prisma.paymentsWebhookReceipt.update({ where: { eventId }, data: { state, errorCode, processedAt: new Date(), ...(organizationId ? { organizationId } : {}) } }).catch(() => undefined);
}

export async function acceptConnectEvent(event: Stripe.Event) {
  const accountId = typeof event.account === "string" ? event.account : null;
  await prisma.paymentsWebhookReceipt.createMany({ data: [{ eventId: event.id, eventType: event.type, accountId, liveMode: event.livemode }], skipDuplicates: true });
  const mode = stripeKeyMode();
  if (!mode || event.livemode !== (mode === "live")) { await setReceipt(event.id, "ignored", "mode_mismatch"); return { ignored: true }; }
  if (!accountId) { await setReceipt(event.id, "ignored", "not_a_merchant_event"); return { ignored: true }; }
  const claimed = await prisma.paymentsWebhookReceipt.updateMany({ where: { eventId: event.id, OR: [{ state: { in: ["received", "failed"] } }, { state: "processing", processedAt: { lt: new Date(Date.now() - 15 * 60 * 1000) } }] }, data: { state: "processing", attempts: { increment: 1 }, processedAt: new Date() } });
  if (!claimed.count) return { duplicate: true };
  const merchant = await prisma.merchantAccount.findUnique({ where: { stripeAccountId: accountId } });
  if (!merchant) { await setReceipt(event.id, "ignored", "unknown_merchant_account"); return { ignored: true }; }
  try {
    await handleMerchantEvent(event, merchant);
    await setReceipt(event.id, "completed", null, merchant.organizationId);
    return { completed: true };
  } catch (error) {
    const code = error instanceof PaymentsEventError ? error.code : "processing_error";
    await setReceipt(event.id, code === "tenant_mismatch" ? "rejected" : "failed", code, merchant.organizationId);
    if (code === "tenant_mismatch") return { rejected: true };
    throw error;
  }
}

type Merchant = { id: string; organizationId: string; stripeAccountId: string | null; pausedAt: Date | null };

export async function handleMerchantEvent(event: Stripe.Event, merchant: Merchant) {
  const accountId = merchant.stripeAccountId as string;
  switch (event.type) {
    case "account.updated": {
      const account = event.data.object as Stripe.Account;
      if (account.id !== accountId) throw new PaymentsEventError("tenant_mismatch");
      await prisma.merchantAccount.update({ where: { id: merchant.id }, data: { ...merchantSyncFields(account), status: deriveMerchantStatus(account, Boolean(merchant.pausedAt)) } });
      return;
    }
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode !== "payment" || session.payment_status !== "paid") return;
      if (session.metadata?.organizationId !== merchant.organizationId) throw new PaymentsEventError("tenant_mismatch");
      await recordCardPayment(merchant.organizationId, accountId, session, event.livemode);
      return;
    }
    case "payment_intent.succeeded": {
      // Staff card payments (virtual terminal / saved card). Checkout-session
      // payments are recorded from their session event above, never twice.
      const intent = event.data.object as Stripe.PaymentIntent;
      if (!isStaffCardKind(intent.metadata?.paymentKind)) return;
      if (intent.metadata?.organizationId !== merchant.organizationId) throw new PaymentsEventError("tenant_mismatch");
      await recordIntentPayment(merchant.organizationId, accountId, intent, event.livemode);
      return;
    }
    case "charge.refunded": {
      const charge = event.data.object as Stripe.Charge;
      await recordRefund(merchant.organizationId, accountId, charge);
      return;
    }
    case "charge.dispute.created":
    case "charge.dispute.updated":
    case "charge.dispute.closed":
    case "charge.dispute.funds_withdrawn":
    case "charge.dispute.funds_reinstated": {
      const dispute = event.data.object as Stripe.Dispute;
      const paymentIntentId = typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id || null;
      const linked = paymentIntentId ? await prisma.merchantCharge.findFirst({ where: { organizationId: merchant.organizationId, paymentIntentId }, select: { orderId: true } }) : null;
      const data = { organizationId: merchant.organizationId, stripeAccountId: accountId, chargeId: typeof dispute.charge === "string" ? dispute.charge : dispute.charge?.id || null, paymentIntentId, orderId: linked?.orderId || null, amountCents: dispute.amount, currency: dispute.currency, reason: dispute.reason || null, status: dispute.status, evidenceDueBy: dispute.evidence_details?.due_by ? new Date(dispute.evidence_details.due_by * 1000) : null, liveMode: event.livemode };
      const existing = await prisma.merchantDispute.findUnique({ where: { id: dispute.id }, select: { organizationId: true } });
      if (existing && existing.organizationId !== merchant.organizationId) throw new PaymentsEventError("tenant_mismatch");
      await prisma.merchantDispute.upsert({ where: { id: dispute.id }, create: { id: dispute.id, ...data }, update: data });
      if (event.type === "charge.dispute.created") await prisma.auditLog.create({ data: { organizationId: merchant.organizationId, action: "payments.dispute.opened", performedBy: "stripe", details: JSON.stringify({ disputeId: dispute.id, amountCents: dispute.amount, reason: dispute.reason, orderId: linked?.orderId || null }) } });
      return;
    }
    case "payout.failed": {
      const payout = event.data.object as Stripe.Payout;
      await prisma.auditLog.create({ data: { organizationId: merchant.organizationId, action: "payments.payout.failed", performedBy: "stripe", details: JSON.stringify({ payoutId: payout.id, amountCents: payout.amount, failureCode: payout.failure_code || null }) } });
      return;
    }
    default:
      return;
  }
}

type StripePayment = { orderId: string | null; chargeId: string; paymentIntentId: string | null; amountCents: number; feeCents: number; currency: string; kind: string; liveMode: boolean; externalReference: string; source: Record<string, string> };

async function recordCardPayment(organizationId: string, accountId: string, session: Stripe.Checkout.Session, liveMode: boolean) {
  const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || null;
  const amountCents = session.amount_total || 0;
  await recordStripePayment(organizationId, accountId, { orderId: session.metadata?.orderId || null, chargeId: paymentIntentId || session.id, paymentIntentId, amountCents, feeCents: Number(session.metadata?.applicationFeeCents) || 0, currency: session.currency || "usd", kind: session.metadata?.paymentKind || "card_payment", liveMode, externalReference: `stripe:checkout:${session.id}`, source: { sessionId: session.id } });
}

// Also called right after staff confirm a card, so the order updates without
// waiting for the webhook; whichever arrives second is a no-op.
export async function recordIntentPayment(organizationId: string, accountId: string, intent: Stripe.PaymentIntent, liveMode: boolean) {
  if (intent.status !== "succeeded" || !isStaffCardKind(intent.metadata?.paymentKind) || intent.metadata?.organizationId !== organizationId) return;
  await recordStripePayment(organizationId, accountId, { orderId: intent.metadata?.orderId || null, chargeId: intent.id, paymentIntentId: intent.id, amountCents: intent.amount_received || 0, feeCents: intent.application_fee_amount || 0, currency: intent.currency || "usd", kind: intent.metadata.paymentKind, liveMode, externalReference: `stripe:payment_intent:${intent.id}`, source: { paymentIntentId: intent.id, chargedBy: intent.metadata?.chargedBy || "" } });
}

async function recordStripePayment(organizationId: string, accountId: string, p: StripePayment) {
  const { orderId, amountCents, kind } = p;
  if (amountCents <= 0) return;
  const fee = Math.max(0, Math.min(amountCents, p.feeCents));
  await prisma.$transaction(async (tx: Tx) => {
    await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `payment:${organizationId}:${orderId || p.chargeId}`);
    const known = await tx.merchantCharge.findUnique({ where: { id: p.chargeId }, select: { organizationId: true } });
    if (known && known.organizationId !== organizationId) throw new PaymentsEventError("tenant_mismatch");
    if (!known) await tx.merchantCharge.create({ data: { id: p.chargeId, organizationId, stripeAccountId: accountId, orderId, paymentIntentId: p.paymentIntentId, amountCents, applicationFeeCents: fee, currency: p.currency, kind, liveMode: p.liveMode } });
    if (!orderId) return;
    const existing = await tx.payment.findFirst({ where: { organizationId, externalReference: p.externalReference }, select: { id: true } });
    if (existing) return;
    const order = await tx.order.findFirst({ where: { id: orderId, organizationId } });
    if (!order) return;
    const paid = dollars(amountCents);
    await tx.payment.create({ data: { organizationId, orderId: order.id, amount: paid, type: "payment", method: "card", tip: 0, note: "Party Rental CRM Payments · " + kind.replaceAll("_", " "), recordedBy: "Stripe", externalReference: p.externalReference } });
    const nextStatus = ["pending", "quote", "incomplete"].includes(order.status.toLowerCase()) ? "confirmed" : order.status;
    await tx.order.update({ where: { id: order.id }, data: { amountPaid: Math.min(order.totalAmount, dollars(cents(order.amountPaid) + amountCents)), status: nextStatus } });
    await tx.auditLog.create({ data: { organizationId, action: "payment.stripe.completed", performedBy: "stripe", details: JSON.stringify({ orderId: order.id, ...p.source, amountCents, applicationFeeCents: fee, paymentKind: kind }) } });
  }, { isolationLevel: "Serializable" });
}

async function recordRefund(organizationId: string, accountId: string, charge: Stripe.Charge) {
  const paymentIntentId = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id || null;
  if (!paymentIntentId) return;
  await prisma.$transaction(async (tx: Tx) => {
    const row = await tx.merchantCharge.findFirst({ where: { paymentIntentId } });
    if (!row) return;
    if (row.organizationId !== organizationId || row.stripeAccountId !== accountId) throw new PaymentsEventError("tenant_mismatch");
    await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `payment:${organizationId}:${row.orderId || row.id}`);
    const fresh = await tx.merchantCharge.findUniqueOrThrow({ where: { id: row.id } });
    const delta = charge.amount_refunded - fresh.refundedCents;
    if (delta <= 0) return;
    await tx.merchantCharge.update({ where: { id: row.id }, data: { refundedCents: charge.amount_refunded, status: charge.amount_refunded >= fresh.amountCents ? "refunded" : "partially_refunded" } });
    if (!row.orderId) return;
    const order = await tx.order.findFirst({ where: { id: row.orderId, organizationId } });
    if (!order) return;
    await tx.payment.create({ data: { id: randomUUID(), organizationId, orderId: order.id, amount: dollars(delta), type: "refund", method: "card", tip: 0, note: "Party Rental CRM Payments refund", recordedBy: "Stripe", externalReference: `stripe:refund:${charge.id}:${charge.amount_refunded}` } });
    await tx.order.update({ where: { id: order.id }, data: { amountPaid: Math.max(0, dollars(cents(order.amountPaid) - delta)) } });
    await tx.auditLog.create({ data: { organizationId, action: "payment.stripe.refunded", performedBy: "stripe", details: JSON.stringify({ orderId: order.id, chargeId: charge.id, refundedCents: delta }) } });
  }, { isolationLevel: "Serializable" });
}
