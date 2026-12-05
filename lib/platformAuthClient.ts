"use client";

// Browser helpers for the platform administrator endpoint (/api/platform-auth).
// next-auth/react's signIn/signOut always target /api/auth (tenant cookies),
// so the platform console uses these equivalents of the same NextAuth flow.
const BASE = "/api/platform-auth";

async function csrfToken() {
  const r = await fetch(`${BASE}/csrf`, { cache: "no-store", credentials: "same-origin" });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || !body.csrfToken) throw new Error("Could not start a secure sign-in. Refresh and try again.");
  return String(body.csrfToken);
}

function post(path: string, fields: Record<string, string>) {
  return fetch(`${BASE}/${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });
}

export async function platformSignIn(credentials: { username: string; password: string; mfaCode?: string }): Promise<{ error?: string }> {
  const r = await post("callback/credentials", {
    username: credentials.username,
    password: credentials.password,
    mfaCode: credentials.mfaCode || "",
    loginScope: "platform",
    tenantSlug: "",
    csrfToken: await csrfToken(),
    callbackUrl: `${window.location.origin}/admin`,
    json: "true",
  });
  const body = await r.json().catch(() => ({}));
  const url = typeof body.url === "string" ? body.url : "";
  const error = url ? new URL(url, window.location.origin).searchParams.get("error") : "CredentialsSignin";
  if (!r.ok || error) return { error: error || "CredentialsSignin" };
  return {};
}

export async function platformSession(): Promise<{ user?: { role?: string } } | null> {
  const r = await fetch(`${BASE}/session`, { cache: "no-store", credentials: "same-origin" });
  return r.ok ? r.json().catch(() => null) : null;
}

export async function platformSignOut(callbackUrl = "/platform-login") {
  try {
    await post("signout", { csrfToken: await csrfToken(), callbackUrl: `${window.location.origin}${callbackUrl}`, json: "true" });
  } finally {
    window.location.href = callbackUrl;
  }
}
