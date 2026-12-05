import type Stripe from "stripe";
import { stripe } from "./stripe";
import { getPlatformSetting } from "./platformControl";

// Rental payments belong to the rental company. A charge is only ever created
// for a tenant's own connected Stripe account that Stripe reports as able to
// accept card payments; otherwise no Stripe session is created at all, so a
// customer's rental money can never settle in Party Rental CRM's own account
// (which only holds platform subscription revenue).

export const TENANT_FEE_SETTING = "tenant_payment_fee_percent";
export const DEFAULT_TENANT_FEE_PERCENT = 3;
export const MAX_TENANT_FEE_PERCENT = 10;
export const NOT_ACCEPTING_CARDS = "This rental company is not accepting online card payments yet. Please contact them directly to book or pay.";

export type TenantPaymentAccount =
  | { ok: true; accountId: string }
  | { ok: false; reason: "not_connected" | "invalid_account" | "onboarding_incomplete" | "provider_unavailable" };

export function validConnectedAccountId(value: string | null | undefined): value is string {
  return typeof value === "string" && /^acct_[A-Za-z0-9]+$/.test(value);
}

type AccountReader = (id: string) => Promise<Pick<Stripe.Account, "id" | "charges_enabled">>;
const readAccount: AccountReader = (id) => stripe.accounts.retrieve(id, {}, { timeout: 8000, maxNetworkRetries: 1 });

export async function tenantPaymentAccount(stripeAccountId: string | null | undefined, read: AccountReader = readAccount): Promise<TenantPaymentAccount> {
  if (!stripeAccountId) return { ok: false, reason: "not_connected" };
  if (!validConnectedAccountId(stripeAccountId)) return { ok: false, reason: "invalid_account" };
  if (!process.env.STRIPE_SECRET_KEY) return { ok: false, reason: "provider_unavailable" };
  try {
    const account = await read(stripeAccountId);
    if (account.id !== stripeAccountId) return { ok: false, reason: "invalid_account" };
    return account.charges_enabled ? { ok: true, accountId: stripeAccountId } : { ok: false, reason: "onboarding_incomplete" };
  } catch {
    return { ok: false, reason: "provider_unavailable" };
  }
}

export function clampFeePercent(value: unknown) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return DEFAULT_TENANT_FEE_PERCENT;
  return Math.min(MAX_TENANT_FEE_PERCENT, Math.round(n * 100) / 100);
}

export async function tenantFeePercent() {
  return clampFeePercent(await getPlatformSetting<unknown>(TENANT_FEE_SETTING, DEFAULT_TENANT_FEE_PERCENT).catch(() => DEFAULT_TENANT_FEE_PERCENT));
}

// Destination charge settled by the rental company: on_behalf_of makes the
// connected account the merchant of record (its name on the customer's card
// statement, its country and payouts); transfer_data sends the funds to it.
export function tenantChargeData(accountId: string, amountCents: number, feePercent: number): Stripe.Checkout.SessionCreateParams.PaymentIntentData {
  if (!validConnectedAccountId(accountId)) throw new Error("A connected account is required for rental payments.");
  const fee = Math.min(amountCents, Math.max(0, Math.round(amountCents * clampFeePercent(feePercent) / 100)));
  return { on_behalf_of: accountId, transfer_data: { destination: accountId }, ...(fee > 0 ? { application_fee_amount: fee } : {}) };
}
