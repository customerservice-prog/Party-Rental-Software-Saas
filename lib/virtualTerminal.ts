import type Stripe from "stripe";
import { tenantDirectCharge } from "./tenantPayments";

// Staff card payments (virtual terminal) and charging a customer's saved card.
// Both are DIRECT charges on the rental company's own Party Rental CRM
// Payments merchant account with only the accepted platform fee; they never
// touch Party Rental CRM's own Stripe balance. Card details are entered into
// Stripe's Payment Element and never reach Party Rental CRM's servers.

export const STAFF_CARD_KINDS = ["virtual_terminal", "card_on_file"] as const;
export type StaffCardKind = (typeof STAFF_CARD_KINDS)[number];
export const MIN_CARD_CENTS = 50; // Stripe's US minimum charge
export const CARD_ATTEMPTS_PER_HOUR = { organization: 40, user: 20 } as const;
export const CARD_ATTEMPT_ACTION = "payments.card.attempt";

export function isStaffCardKind(value: unknown): value is StaffCardKind {
  return typeof value === "string" && (STAFF_CARD_KINDS as readonly string[]).includes(value);
}

export function balanceDueCents(order: { totalAmount: number; amountPaid: number }) {
  return Math.max(0, Math.round(order.totalAmount * 100) - Math.round(order.amountPaid * 100));
}

export type StaffCardRequest =
  | { kind: "virtual_terminal"; amountCents: number; idempotencyKey: string; saveCard: boolean }
  | { kind: "card_on_file"; amountCents: number; idempotencyKey: string; paymentMethodId: string };

const IDEMPOTENCY = /^[A-Za-z0-9-]{16,64}$/;
const PAYMENT_METHOD = /^pm_[A-Za-z0-9]{6,64}$/;
export const validPaymentMethodId = (v: unknown): v is string => typeof v === "string" && PAYMENT_METHOD.test(v);
export const validPaymentIntentId = (v: unknown): v is string => typeof v === "string" && /^pi_[A-Za-z0-9]{6,64}$/.test(v);

// Amounts are whole cents, at least Stripe's minimum and never more than the
// order's balance due, so a card can't be overcharged against the order. A
// card is only saved when staff confirm the customer authorized it.
export function parseStaffCardRequest(body: Record<string, unknown>, dueCents: number): { request?: StaffCardRequest; error?: string } {
  const amount = typeof body.amount === "number" && Number.isFinite(body.amount) ? body.amount : NaN;
  const amountCents = Math.round(amount * 100);
  if (!Number.isFinite(amountCents) || Math.abs(amount * 100 - amountCents) > 1e-6) return { error: "Enter a dollar amount with at most two decimals." };
  if (amountCents < MIN_CARD_CENTS) return { error: "Card payments must be at least $0.50." };
  if (dueCents < MIN_CARD_CENTS) return { error: "This order has no balance due to charge." };
  if (amountCents > dueCents) return { error: "The amount can't be more than the balance due ($" + (dueCents / 100).toFixed(2) + ")." };
  if (typeof body.idempotencyKey !== "string" || !IDEMPOTENCY.test(body.idempotencyKey)) return { error: "Refresh the page and try again." };
  if (body.paymentMethodId !== undefined && body.paymentMethodId !== null && body.paymentMethodId !== "") {
    if (!validPaymentMethodId(body.paymentMethodId)) return { error: "Choose a saved card." };
    return { request: { kind: "card_on_file", amountCents, idempotencyKey: body.idempotencyKey, paymentMethodId: body.paymentMethodId } };
  }
  const saveCard = body.saveCard === true;
  if (saveCard && body.customerConsent !== true) return { error: "Confirm the customer authorized saving this card for future charges." };
  return { request: { kind: "virtual_terminal", amountCents, idempotencyKey: body.idempotencyKey, saveCard } };
}

type Account = { accountId: string; feeBasisPoints: number; feeFixedCents: number };
type Context = { organizationId: string; orderId: string; orderNumber: string; actorId: string; stripeCustomerId: string | null };

export function staffCardIntent(account: Account, request: StaffCardRequest, ctx: Context) {
  const charge = tenantDirectCharge(account, request.amountCents, { orderId: ctx.orderId, organizationId: ctx.organizationId, paymentKind: request.kind, chargedBy: ctx.actorId });
  const params: Stripe.PaymentIntentCreateParams = {
    amount: request.amountCents,
    currency: "usd",
    payment_method_types: ["card"],
    description: ("Order #" + ctx.orderNumber).slice(0, 200),
    ...(charge.paymentIntentData.application_fee_amount ? { application_fee_amount: charge.paymentIntentData.application_fee_amount } : {}),
    metadata: charge.paymentIntentData.metadata as Record<string, string>,
  };
  if (request.kind === "card_on_file") {
    if (!ctx.stripeCustomerId) throw new Error("A saved card needs the customer's payment profile.");
    Object.assign(params, { customer: ctx.stripeCustomerId, payment_method: request.paymentMethodId, off_session: true, confirm: true });
  } else if (request.saveCard) {
    if (!ctx.stripeCustomerId) throw new Error("Saving a card needs the customer's payment profile.");
    Object.assign(params, { customer: ctx.stripeCustomerId, setup_future_usage: "off_session" });
  } else if (ctx.stripeCustomerId) {
    params.customer = ctx.stripeCustomerId;
  }
  const requestOptions: Stripe.RequestOptions = { ...charge.requestOptions, idempotencyKey: "prcrm-card-" + ctx.organizationId + "-" + request.idempotencyKey };
  return { params, requestOptions, applicationFeeCents: charge.applicationFeeCents };
}

// A PaymentIntent read back from Stripe is recorded only when it is one of
// ours, for this tenant and this order, and actually succeeded.
export function intentBelongsTo(intent: Pick<Stripe.PaymentIntent, "metadata">, organizationId: string, orderId?: string) {
  const m = intent.metadata || {};
  return m.organizationId === organizationId && isStaffCardKind(m.paymentKind) && (orderId === undefined || m.orderId === orderId);
}

export function cardSummary(pm: Pick<Stripe.PaymentMethod, "id" | "card">) {
  return { id: pm.id, brand: pm.card?.brand || "card", last4: pm.card?.last4 || "", expMonth: pm.card?.exp_month || null, expYear: pm.card?.exp_year || null };
}

const DECLINE_COPY: Record<string, string> = {
  authentication_required: "The card's bank requires the customer to approve this payment. Enter the card with the customer present instead.",
  card_declined: "The card was declined.",
  expired_card: "The card has expired.",
  incorrect_cvc: "The security code is incorrect.",
  insufficient_funds: "The card was declined for insufficient funds.",
  processing_error: "The card couldn't be processed. Try again.",
};
export function cardErrorMessage(error: unknown) {
  const e = error as { type?: string; code?: string; decline_code?: string } | null;
  if (e?.type === "StripeCardError") return DECLINE_COPY[e.decline_code || ""] || DECLINE_COPY[e.code || ""] || "The card was declined.";
  if (e?.type === "StripeIdempotencyError") return "This payment was already started with different details. Refresh the page and try again.";
  return null;
}
