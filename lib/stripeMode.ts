// Which Stripe mode this deployment runs in, from the configured secret key.
// No imports: safe to use from any module, including isolated test loaders.
export type KeyMode = "live" | "test";
export function stripeKeyMode(secret = process.env.STRIPE_SECRET_KEY): KeyMode | null {
  if (!secret) return null;
  // The whole value must be a key: stray spaces, line breaks or quotes from a
  // paste are reported on System health instead of being sent to Stripe.
  const m = /^(?:sk|rk)_(live|test)_[A-Za-z0-9_]+$/.exec(secret);
  return m ? (m[1] as KeyMode) : null;
}

// Plain-language checks for the Stripe settings an operator pastes into the
// host. They name the problem (wrong key type, quotes, spaces, mixed modes)
// and never echo any part of a credential.
const SECRET_FIX = "use the Secret key (sk_live_…)";
function shapeProblem(value: string) {
  if (value !== value.trim()) return "has spaces or line breaks around it · remove them";
  if (/^["'`]/.test(value)) return "is wrapped in quotes · remove them";
  return null;
}
export function describeStripeSecret(secret = process.env.STRIPE_SECRET_KEY): { ok: boolean; text: string } {
  if (!secret) return { ok: false, text: "Credential absent" };
  const mode = stripeKeyMode(secret);
  if (mode) return { ok: true, text: (mode === "live" ? "Live" : "Test") + " secret key present · provider not checked" };
  const shape = shapeProblem(secret);
  if (shape) return { ok: false, text: "STRIPE_SECRET_KEY " + shape };
  if (/^pk_/.test(secret)) return { ok: false, text: "STRIPE_SECRET_KEY holds a publishable key (pk_) · " + SECRET_FIX };
  if (/^whsec_/.test(secret)) return { ok: false, text: "STRIPE_SECRET_KEY holds a webhook signing secret · " + SECRET_FIX };
  return { ok: false, text: "STRIPE_SECRET_KEY is not a Stripe secret key · " + SECRET_FIX };
}
export function describeStripePublishable(key = process.env.STRIPE_PUBLISHABLE_KEY, secret = process.env.STRIPE_SECRET_KEY): { ok: boolean; text: string } {
  if (!key) return { ok: false, text: "Absent" };
  const shape = shapeProblem(key);
  if (shape) return { ok: false, text: "STRIPE_PUBLISHABLE_KEY " + shape };
  if (/^(sk|rk)_/.test(key)) return { ok: false, text: "STRIPE_PUBLISHABLE_KEY holds a secret key · move it to STRIPE_SECRET_KEY and use the Publishable key (pk_live_…)" };
  const m = /^pk_(live|test)_[A-Za-z0-9]+$/.exec(key);
  if (!m) return { ok: false, text: "STRIPE_PUBLISHABLE_KEY is not a Stripe publishable key · use the Publishable key (pk_live_…)" };
  const mode = stripeKeyMode(secret);
  if (mode && mode !== m[1]) return { ok: false, text: "Publishable key is " + m[1] + " but the secret key is " + mode + " · use keys from the same mode" };
  return { ok: true, text: (m[1] === "live" ? "Live" : "Test") + " publishable key present" + (mode ? " · matches the secret key" : "") };
}
export function describeSigningSecret(name: string, value: string | undefined): { ok: boolean; text: string } {
  if (!value) return { ok: false, text: "Signing secret absent" };
  const shape = shapeProblem(value);
  if (shape) return { ok: false, text: name + " " + shape };
  if (!/^whsec_[A-Za-z0-9]+$/.test(value)) return { ok: false, text: name + " is not a webhook signing secret · copy the Signing secret (whsec_…) from the webhook's page" };
  return { ok: true, text: "Signing secret present · recent delivery not verified" };
}
