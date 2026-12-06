import { describeSigningSecret, stripeKeyMode } from "./stripeMode";

// Read-only diagnostics. Never create a customer, checkout, charge, account or
// webhook; never return a provider payload, identifier, credential or error text.
type Result = "verified" | "attention" | "unverified" | "not_configured";
type Read = (path: string, secret: string) => Promise<unknown>;
type ObjectValue = Record<string, unknown>;
const object = (v: unknown): ObjectValue | null => v && typeof v === "object" && !Array.isArray(v) ? v as ObjectValue : null;
const expectedPrices = ["starter", "growth", "pro"].flatMap(plan => ["monthly", "annual"].map(interval => plan + "_" + interval));
export type PaymentProviderProbe = {
  checkedAt: string;
  mode: "live" | "test" | null;
  account: Result;
  platformChargesEnabled: boolean | null;
  platformPayoutsEnabled: boolean | null;
  connectRead: Result;
  subscriptionPrices: Result;
  verifiedPriceCount: number;
  expectedPriceCount: number;
  connectSigningSecretValid: boolean;
  subscriptionSigningSecretValid: boolean;
};

async function stripeRead(path: string, secret: string): Promise<unknown> {
  const response = await fetch("https://api.stripe.com/v1/" + path, {
    method: "GET", headers: { Authorization: "Bearer " + secret, "Stripe-Version": "2024-06-20" },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw Error("Provider read failed");
  return response.json();
}

export async function checkPaymentProvider(read: Read = stripeRead, env: NodeJS.ProcessEnv = process.env): Promise<PaymentProviderProbe> {
  const mode = stripeKeyMode(env.STRIPE_SECRET_KEY);
  const result: PaymentProviderProbe = {
    checkedAt: new Date().toISOString(), mode, account: "not_configured",
    platformChargesEnabled: null, platformPayoutsEnabled: null, connectRead: "not_configured",
    subscriptionPrices: "not_configured", verifiedPriceCount: 0, expectedPriceCount: expectedPrices.length,
    connectSigningSecretValid: describeSigningSecret("STRIPE_CONNECT_WEBHOOK_SECRET", env.STRIPE_CONNECT_WEBHOOK_SECRET || "").ok,
    subscriptionSigningSecretValid: describeSigningSecret("STRIPE_PLATFORM_WEBHOOK_SECRET", env.STRIPE_PLATFORM_WEBHOOK_SECRET || "").ok,
  };
  if (!mode || !env.STRIPE_SECRET_KEY) return result;
  const secret = env.STRIPE_SECRET_KEY;
  const query = new URLSearchParams({ active: "true", type: "recurring", limit: "100" });
  for (const key of expectedPrices) query.append("lookup_keys[]", key);
  const [account, connect, prices] = await Promise.allSettled([
    read("account", secret), read("accounts?limit=1", secret), read("prices?" + query.toString(), secret),
  ]);
  result.account = "unverified";
  if (account.status === "fulfilled") {
    const data = object(account.value);
    if (data?.object === "account" && typeof data.charges_enabled === "boolean" && typeof data.payouts_enabled === "boolean") {
      result.account = "verified";
      result.platformChargesEnabled = data.charges_enabled;
      result.platformPayoutsEnabled = data.payouts_enabled;
    }
  }
  result.connectRead = "unverified";
  if (connect.status === "fulfilled") {
    const data = object(connect.value);
    if (data?.object === "list" && Array.isArray(data.data)) result.connectRead = "verified";
  }
  result.subscriptionPrices = "unverified";
  if (prices.status === "fulfilled") {
    const data = object(prices.value);
    if (data?.object === "list" && Array.isArray(data.data) && data.has_more === false) {
      const rows = data.data.map(object);
      result.verifiedPriceCount = expectedPrices.filter(key => {
        const matches = rows.filter(row => row?.lookup_key === key);
        if (matches.length !== 1) return false;
        const row = matches[0]!;
        const recurring = object(row.recurring);
        return row.active === true && row.livemode === (mode === "live") && row.currency === "usd" &&
          typeof row.unit_amount === "number" && Number.isSafeInteger(row.unit_amount) && row.unit_amount > 0 &&
          recurring?.interval === (key.endsWith("_annual") ? "year" : "month") && recurring.interval_count === 1;
      }).length;
      result.subscriptionPrices = result.verifiedPriceCount === expectedPrices.length ? "verified" : "attention";
    }
  }
  return result;
}
