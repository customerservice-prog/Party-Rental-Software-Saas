import { NextRequest, NextResponse } from "next/server";
import { requireCurrentOrganization } from "@/lib/tenant";
import { requirePermission, authzErrorResponse, AuthzError } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { paymentsPlatformReady, publishableKey, stripeKeyMode } from "@/lib/merchantPayments";
import { tenantPaymentAccount } from "@/lib/tenantPayments";
import { recordIntentPayment } from "@/lib/paymentsWebhook";
import { balanceDueCents, cardErrorMessage, cardSummary, parseStaffCardRequest, staffCardIntent } from "@/lib/virtualTerminal";
import { cardOrder, chargeableStatus, claimCardAttempt, ensureMerchantCustomer, findMerchantCustomer, listSavedCards, noStore, savedCardOwned, staffCardActor } from "@/lib/staffCardPayments";

const NOT_READY: Record<string, string> = {
  not_connected: "Card payments aren't set up yet. The business owner can apply in Payments.",
  fee_not_accepted: "The business owner needs to finish the Payments application.",
  onboarding_incomplete: "Card payments open once the business finishes verification in Payments.",
  paused: "Card payments are paused for this business. Contact support.",
  invalid_account: "Card payments need attention. Contact support.",
  provider_unavailable: "Card payments are temporarily unavailable. Try again shortly.",
};

// Card terminal status for an order: whether this business can take cards,
// whether this user may charge them, the balance due and saved cards.
export async function GET(_request: NextRequest, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const organization = await requireCurrentOrganization();
  let user;
  try { user = await requirePermission(organization.id, "orders.view"); } catch (err) { return authzErrorResponse(err); }
  const order = await cardOrder(organization.id, params.id);
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404, headers: noStore });
  let canCharge = true;
  try { await requirePermission(organization.id, "payments.charge"); } catch (err) { if (err instanceof AuthzError) canCharge = false; else throw err; }
  const supportView = Boolean(user.effectiveUserId);
  // Until Party Rental CRM Payments opens, the order page shows no card terminal.
  if (!paymentsPlatformReady()) return NextResponse.json({ ready: false, reason: "platform_not_ready", canCharge, supportView, savedCards: [] }, { headers: noStore });
  const account = await tenantPaymentAccount(organization.id);
  const base = { canCharge, supportView, balanceDueCents: balanceDueCents(order), chargeable: chargeableStatus(order.status), testMode: stripeKeyMode() === "test" };
  if (!account.ok) return NextResponse.json({ ...base, ready: false, reason: account.reason, message: NOT_READY[account.reason] || NOT_READY.provider_unavailable, savedCards: [] }, { headers: noStore });
  const key = publishableKey();
  if (!key) return NextResponse.json({ ...base, ready: false, reason: "provider_unavailable", message: NOT_READY.provider_unavailable, savedCards: [] }, { headers: noStore });
  let savedCards: ReturnType<typeof cardSummary>[] = [];
  if (canCharge && !supportView) {
    const stripeCustomerId = await findMerchantCustomer(organization.id, order.customer.id, account.accountId);
    if (stripeCustomerId) savedCards = await listSavedCards(account.accountId, stripeCustomerId).then((cards) => cards.map(cardSummary)).catch(() => []);
  }
  return NextResponse.json({ ...base, ready: true, publishableKey: key, accountId: account.accountId, savedCards }, { headers: noStore });
}

// Start a card payment. A new card returns a client secret for Stripe's
// Payment Element (card details go straight to Stripe); a saved card is
// charged immediately and recorded on the order.
export async function POST(request: NextRequest, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const actor = await staffCardActor(request);
  if ("response" in actor) return actor.response;
  const { organization, user } = actor;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: noStore });
  const order = await cardOrder(organization.id, params.id);
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404, headers: noStore });
  if (!chargeableStatus(order.status)) return NextResponse.json({ error: "Cancelled orders can't be charged." }, { status: 409, headers: noStore });
  const parsed = parseStaffCardRequest(body as Record<string, unknown>, balanceDueCents(order));
  if (!parsed.request) return NextResponse.json({ error: parsed.error }, { status: 400, headers: noStore });
  const req = parsed.request;
  if (!paymentsPlatformReady()) return NextResponse.json({ error: NOT_READY.provider_unavailable, code: "tenant_payments_not_ready" }, { status: 409, headers: noStore });
  const account = await tenantPaymentAccount(organization.id);
  if (!account.ok) return NextResponse.json({ error: NOT_READY[account.reason] || NOT_READY.provider_unavailable, code: "tenant_payments_not_ready" }, { status: 409, headers: noStore });

  let stripeCustomerId = await findMerchantCustomer(organization.id, order.customer.id, account.accountId);
  if (req.kind === "card_on_file") {
    if (!stripeCustomerId || !(await savedCardOwned(account.accountId, stripeCustomerId, req.paymentMethodId))) return NextResponse.json({ error: "That saved card isn't available for this customer." }, { status: 404, headers: noStore });
  }
  if (!(await claimCardAttempt(organization.id, user.id, { orderId: order.id, amountCents: req.amountCents, kind: req.kind }))) {
    return NextResponse.json({ error: "Too many card attempts in the last hour. Try again later or contact support." }, { status: 429, headers: noStore });
  }
  try {
    if (req.kind === "virtual_terminal" && req.saveCard && !stripeCustomerId) stripeCustomerId = await ensureMerchantCustomer(organization.id, account.accountId, order.customer);
    const intent = staffCardIntent(account, req, { organizationId: organization.id, orderId: order.id, orderNumber: order.orderNumber, actorId: user.id, stripeCustomerId });
    const pi = await stripe.paymentIntents.create(intent.params, intent.requestOptions);
    if (req.kind === "virtual_terminal") {
      return NextResponse.json({ paymentIntentId: pi.id, clientSecret: pi.client_secret, amountCents: pi.amount }, { headers: noStore });
    }
    if (pi.status === "succeeded") {
      await recordIntentPayment(organization.id, account.accountId, pi, pi.livemode);
      await prisma.auditLog.create({ data: { organizationId: organization.id, action: "payments.card_on_file.charged", performedBy: user.id, details: JSON.stringify({ orderId: order.id, paymentIntentId: pi.id, amountCents: pi.amount }) } });
      return NextResponse.json({ status: "succeeded", paymentIntentId: pi.id }, { headers: noStore });
    }
    return NextResponse.json({ status: pi.status, paymentIntentId: pi.id, error: pi.status === "processing" ? "The payment is processing. It will appear on the order when it completes." : "The card's bank requires the customer to approve this payment. Enter the card with the customer present instead." }, { status: pi.status === "processing" ? 202 : 402, headers: noStore });
  } catch (err) {
    const message = cardErrorMessage(err);
    await prisma.auditLog.create({ data: { organizationId: organization.id, action: "payments.card.failed", performedBy: user.id, details: JSON.stringify({ orderId: order.id, kind: req.kind, code: (err as { code?: string })?.code || null }) } }).catch(() => undefined);
    if (message) return NextResponse.json({ error: message }, { status: 402, headers: noStore });
    console.error("Card payment failed to start", err instanceof Error ? err.name : "unknown");
    return NextResponse.json({ error: "Card payments are temporarily unavailable. Try again shortly." }, { status: 503, headers: noStore });
  }
}
