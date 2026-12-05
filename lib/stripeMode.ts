// Which Stripe mode this deployment runs in, from the configured secret key.
// No imports: safe to use from any module, including isolated test loaders.
export type KeyMode = "live" | "test";
export function stripeKeyMode(secret = process.env.STRIPE_SECRET_KEY): KeyMode | null {
  if (!secret) return null;
  if (/^(sk|rk)_live_/.test(secret)) return "live";
  if (/^(sk|rk)_test_/.test(secret)) return "test";
  return null;
}
