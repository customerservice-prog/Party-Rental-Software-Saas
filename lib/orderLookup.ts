import { prisma } from "./prisma";
import { eligible } from "./automationEngine.cjs";

// "What happened with this order?" for platform support: totals, payments,
// contract and every automated message, with the reason a message did or did
// not go out. Message eligibility uses the automation engine's own rule.
// Contact details are masked; message bodies and payment references are never
// returned.

export type OrderStepState = "ok" | "problem" | "warning" | "info";
export type OrderStep = { key: string; group: "Order" | "Money" | "Messages"; title: string; state: OrderStepState; detail: string; fix?: string };
export const MESSAGE_KINDS = [
  ["booking_confirmation", "Booking confirmation", "autoConfirmationEnabled", "confirmationSentAt"],
  ["event_reminder", "Event reminder", "autoReminderEnabled", "reminderSentAt"],
  ["balance_due", "Balance reminder", "autoBalanceReminderEnabled", "balanceReminderSentAt"],
] as const;
type Kind = (typeof MESSAGE_KINDS)[number][0];

export type OrderFacts = {
  org: { status: string; autoConfirmationEnabled: boolean; autoReminderEnabled: boolean; autoBalanceReminderEnabled: boolean; reminderDaysBefore: number; balanceReminderDaysBefore: number; emailReady: boolean; smsReady: boolean };
  order: { orderNumber: string; status: string; source: string; createdAt: Date; eventDate: Date; eventEndDate: Date | null; deliveryType: string; subtotal: number; deliveryFee: number; taxAmount: number; totalAmount: number; amountPaid: number; confirmationSentAt: Date | null; reminderSentAt: Date | null; balanceReminderSentAt: Date | null };
  itemsTotal: number; addonsTotal: number; lineCount: number;
  payments: { amount: number; type: string; method: string; createdAt: Date }[];
  contractSignedAt: Date | null; hasContract: boolean;
  customer: { emailValid: boolean; emailMasked: string; phoneMasked: string };
  deliveries: { kind: string; channel: string; state: string; errorCode: string | null; attemptedAt: Date }[];
  messages: { channel: string; automationType: string | null; status: string; providerError: string | null; createdAt: Date; to: string }[];
  eligibleNow: Record<Kind, boolean>;
  now: Date;
};

const money = (n: number) => "$" + (Math.round(n * 100) / 100).toFixed(2);
const day = (d: Date) => d.toISOString().slice(0, 10);
const cents = (n: number) => Math.round(n * 100);
const PENDING_HOLD_MS = 30 * 60 * 1000;

export function maskEmail(value: string | null | undefined) {
  const v = (value || "").trim(); const at = v.indexOf("@");
  return at > 0 ? v[0] + "•••" + v.slice(at) : v ? "•••" : "";
}
// Provider errors sometimes repeat the recipient address.
export function maskEmailsIn(text: string | null) {
  return text ? text.replace(/[^\s@<>"'(),;:]+@[^\s@<>"'(),;:]+\.[a-z]{2,}/gi, (m) => maskEmail(m)).slice(0, 300) : null;
}
export function maskPhone(value: string | null | undefined) {
  const digits = (value || "").replace(/\D/g, "");
  return digits.length >= 4 ? "•••-•••-" + digits.slice(-4) : digits ? "•••" : "";
}

function whyNotSent(f: OrderFacts, kind: Kind, flag: keyof OrderFacts["org"]): { state: OrderStepState; detail: string; fix?: string } {
  const o = f.order, today = new Date(day(f.now) + "T00:00:00Z");
  if (!f.org[flag]) return { state: "info", detail: "Turned off for this company, so it is never sent automatically.", fix: "The owner can turn it on in Admin → Automations." };
  if (!["active", "trial"].includes(f.org.status)) return { state: "warning", detail: "The company account is " + f.org.status + ", so automatic messages are paused." };
  if (!["confirmed", "active"].includes(o.status)) return { state: "info", detail: "Only confirmed or active orders get automatic messages; this order is " + o.status + "." };
  if (o.eventDate < today) return { state: "info", detail: "The event date has passed, so it will no longer be sent." };
  const days = Math.round((o.eventDate.getTime() - today.getTime()) / 86400000);
  if (kind === "event_reminder" && days > f.org.reminderDaysBefore) return { state: "ok", detail: "Not due yet: sends " + f.org.reminderDaysBefore + " day(s) before the event (event is in " + days + " days)." };
  if (kind === "balance_due" && o.totalAmount - o.amountPaid <= 0.009) return { state: "ok", detail: "Not needed: the order is paid in full." };
  if (kind === "balance_due" && days > f.org.balanceReminderDaysBefore) return { state: "ok", detail: "Not due yet: sends " + f.org.balanceReminderDaysBefore + " day(s) before the event if a balance remains." };
  if (!f.customer.emailValid && !f.org.smsReady) return { state: "problem", detail: "The customer has no valid email address and text messages are not set up, so there is no way to reach them.", fix: "Correct the customer's email in Customers." };
  if (f.eligibleNow[kind]) return { state: "warning", detail: "Eligible but not sent yet. Automatic messages go out on a schedule during the sending window.", fix: "If it stays unsent, check Automation worker health in the platform console." };
  return { state: "info", detail: "Not eligible to send right now." };
}

export function explainOrder(f: OrderFacts): OrderStep[] {
  const o = f.order, steps: OrderStep[] = [];
  // Order
  const unpaidCheckout = o.status === "pending" && o.source === "online" && f.now.getTime() - o.createdAt.getTime() > PENDING_HOLD_MS;
  steps.push(unpaidCheckout
    ? { key: "status", group: "Order", title: "Order status", state: "warning", detail: "Online checkout was started on " + day(o.createdAt) + " but never paid. It no longer holds inventory and no confirmation is sent.", fix: "Ask the customer to book again, or create the order from the dashboard." }
    : { key: "status", group: "Order", title: "Order status", state: ["cancelled", "canceled"].includes(o.status) ? "info" : "ok", detail: "Status " + o.status + " · " + (o.source === "online" ? "booked online" : "created by staff") + " on " + day(o.createdAt) + " · event " + day(o.eventDate) + (o.eventEndDate && day(o.eventEndDate) !== day(o.eventDate) ? " to " + day(o.eventEndDate) : "") + " · " + o.deliveryType + "." });
  if (f.hasContract) steps.push(f.contractSignedAt ? { key: "contract", group: "Order", title: "Rental agreement", state: "ok", detail: "Signed on " + day(f.contractSignedAt) + "." } : { key: "contract", group: "Order", title: "Rental agreement", state: "warning", detail: "A rental agreement exists but is not signed." });

  // Money
  const parts = f.itemsTotal + f.addonsTotal + o.deliveryFee + o.taxAmount;
  const gap = cents(parts) - cents(o.totalAmount);
  steps.push({ key: "total", group: "Money", title: "Order total", state: gap < 0 ? "warning" : gap > 0 ? "info" : "ok",
    detail: "Rentals " + money(f.itemsTotal) + (f.addonsTotal ? " + add-ons " + money(f.addonsTotal) : "") + " + delivery " + money(o.deliveryFee) + " + tax " + money(o.taxAmount) + (gap > 0 ? " − discount " + money(gap / 100) : "") + " = " + money(o.totalAmount) + (gap < 0 ? ". The total is " + money(-gap / 100) + " more than its parts." : "."),
    fix: gap < 0 ? "Open the order and re-save it to recalculate the total." : undefined });
  if (cents(f.itemsTotal) !== cents(o.subtotal)) steps.push({ key: "lines", group: "Money", title: "Rental lines vs saved subtotal", state: "warning", detail: "The " + f.lineCount + " rental line(s) add up to " + money(f.itemsTotal) + " but the saved subtotal is " + money(o.subtotal) + ". Lines were changed after the totals were saved.", fix: "Open the order and re-save it to recalculate." });
  const paidRecords = f.payments.reduce((s, p) => s + p.amount, 0);
  if (cents(paidRecords) !== cents(o.amountPaid)) steps.push({ key: "payments", group: "Money", title: "Payment records", state: "warning", detail: f.payments.length + " payment record(s) add up to " + money(paidRecords) + " but the order shows " + money(o.amountPaid) + " paid.", fix: "Review the payments on the order; record the missing one or correct the wrong amount." });
  const balance = o.totalAmount - o.amountPaid;
  steps.push({ key: "balance", group: "Money", title: "Balance", state: cents(balance) < 0 ? "warning" : "ok", detail: cents(balance) < 0 ? "Overpaid by " + money(-balance) + "." : cents(balance) === 0 ? "Paid in full (" + money(o.amountPaid) + ")." : money(o.amountPaid) + " paid; " + money(balance) + " still due.", fix: cents(balance) < 0 ? "Check for a duplicate payment before refunding anything." : undefined });

  // Messages
  for (const [kind, title, flag, field] of MESSAGE_KINDS) {
    const sentAt = o[field];
    const attempts = f.deliveries.filter((d) => d.kind === kind);
    const failed = attempts.filter((d) => d.state === "failed" || d.state === "rejected");
    const stuck = attempts.filter((d) => d.state === "sending");
    if (sentAt) steps.push({ key: kind, group: "Messages", title, state: "ok", detail: "Sent " + sentAt.toISOString().replace("T", " ").slice(0, 16) + " UTC" + (f.customer.emailMasked ? " (email on file: " + f.customer.emailMasked + ")" : "") + ". If the customer cannot find it, check spam and that the address is right." });
    else if (failed.length) steps.push({ key: kind, group: "Messages", title, state: "problem", detail: "The provider refused it (" + failed.map((d) => d.channel + (d.errorCode ? ": " + d.errorCode : "")).join("; ") + ").", fix: "Fix the email/SMS provider settings or the customer's contact details, then the next run retries eligible orders." });
    else if (stuck.length) steps.push({ key: kind, group: "Messages", title, state: "warning", detail: "A send started " + stuck[0].attemptedAt.toISOString().slice(0, 16).replace("T", " ") + " UTC and never finished.", fix: "Check Automation worker health; the delivery lease is recovered automatically." });
    else steps.push({ key: kind, group: "Messages", title, ...whyNotSent(f, kind, flag) });
  }
  const queued = f.messages.filter((m) => m.status === "queued" && m.channel === "email");
  if (queued.length || !f.org.emailReady) steps.push({ key: "email_provider", group: "Messages", title: "Email delivery", state: queued.length ? "problem" : "warning", detail: queued.length ? queued.length + " email(s) for this customer were recorded but never delivered because no email provider is connected." : "No email provider is connected, so emails are recorded but not delivered.", fix: "The owner connects an email provider and sender address in Business Settings." });
  const failedMsgs = f.messages.filter((m) => m.status === "failed");
  if (failedMsgs.length) steps.push({ key: "failed_messages", group: "Messages", title: "Failed messages to this customer", state: "problem", detail: failedMsgs.slice(0, 3).map((m) => m.channel + " " + day(m.createdAt) + ": " + (m.providerError || "provider failure")).join("; ") + "." });
  return steps;
}

export async function loadOrderFacts(organizationId: string, orderNumber: string, now = new Date()): Promise<OrderFacts | null> {
  const org = await prisma.organization.findFirst({ where: { id: organizationId, slug: { not: "_platform_internal" } }, select: { status: true, autoConfirmationEnabled: true, autoReminderEnabled: true, autoBalanceReminderEnabled: true, reminderDaysBefore: true, balanceReminderDaysBefore: true, resendApiKey: true, senderEmail: true, twilioAccountSid: true, twilioAuthToken: true, twilioFromNumber: true } });
  if (!org) return null;
  const order = await prisma.order.findFirst({ where: { organizationId, orderNumber: { equals: orderNumber.trim(), mode: "insensitive" } }, include: { items: { select: { price: true, quantity: true } }, orderAddons: { select: { price: true } }, payments: { select: { amount: true, type: true, method: true, createdAt: true }, orderBy: { createdAt: "asc" } }, contract: { select: { signedAt: true } }, customer: { select: { email: true, phone: true } } } });
  if (!order) return null;
  const [deliveries, messages] = await Promise.all([
    prisma.$queryRawUnsafe<{ kind: string; channel: string; state: string; errorCode: string | null; attemptedAt: Date }[]>(`SELECT "kind","channel","state","errorCode","attemptedAt" FROM "AutomationDelivery" WHERE "organizationId"=$1 AND "orderId"=$2 ORDER BY "attemptedAt" ASC`, organizationId, order.id).catch(() => []),
    prisma.sentMessage.findMany({ where: { organizationId, customerId: order.customerId, createdAt: { gte: new Date(order.createdAt.getTime() - 86400000) } }, select: { channel: true, automationType: true, status: true, providerError: true, createdAt: true, toAddress: true }, orderBy: { createdAt: "asc" }, take: 100 }),
  ]);
  const engineOrder = { status: order.status, eventDate: order.eventDate, totalAmount: order.totalAmount, amountPaid: order.amountPaid };
  return {
    org: { status: org.status, autoConfirmationEnabled: org.autoConfirmationEnabled, autoReminderEnabled: org.autoReminderEnabled, autoBalanceReminderEnabled: org.autoBalanceReminderEnabled, reminderDaysBefore: org.reminderDaysBefore, balanceReminderDaysBefore: org.balanceReminderDaysBefore, emailReady: Boolean(org.resendApiKey && org.senderEmail), smsReady: Boolean(org.twilioAccountSid && org.twilioAuthToken && org.twilioFromNumber) },
    order: { orderNumber: order.orderNumber, status: order.status, source: order.source, createdAt: order.createdAt, eventDate: order.eventDate, eventEndDate: order.eventEndDate, deliveryType: order.deliveryType, subtotal: order.subtotal, deliveryFee: order.deliveryFee, taxAmount: order.taxAmount, totalAmount: order.totalAmount, amountPaid: order.amountPaid, confirmationSentAt: order.confirmationSentAt, reminderSentAt: order.reminderSentAt, balanceReminderSentAt: order.balanceReminderSentAt },
    itemsTotal: order.items.reduce((s, i) => s + i.price * i.quantity, 0),
    addonsTotal: order.orderAddons.reduce((s, a) => s + a.price, 0),
    lineCount: order.items.length,
    payments: order.payments,
    contractSignedAt: order.contract?.signedAt || null,
    hasContract: Boolean(order.contract),
    customer: { emailValid: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((order.customer.email || "").trim()), emailMasked: maskEmail(order.customer.email), phoneMasked: maskPhone(order.customer.phone) },
    deliveries,
    messages: messages.map((m) => ({ channel: m.channel, automationType: m.automationType, status: m.status, providerError: maskEmailsIn(m.providerError), createdAt: m.createdAt, to: m.channel === "sms" ? maskPhone(m.toAddress) : maskEmail(m.toAddress) })),
    eligibleNow: Object.fromEntries(MESSAGE_KINDS.map(([kind]) => [kind, Boolean(eligible(engineOrder, org, kind, now))])) as Record<Kind, boolean>,
    now,
  };
}
