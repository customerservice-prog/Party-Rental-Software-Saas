// Origins that serve the platform itself: configured base URLs, the root
// domain and its www host, and explicit PLATFORM_HOST_ALIASES (for example
// the original Railway address kept working after the domain cutover).
// Never derived from client-supplied Host / X-Forwarded-* headers.
const HOST = /^[a-z0-9.-]+(?::\d+)?$/i;

export function platformOrigins(config: Record<string, string | undefined> = process.env) {
  const out = new Set<string>();
  for (const key of ["NEXTAUTH_URL", "PUBLIC_BASE_URL"]) {
    try { if (config[key]) out.add(new URL(config[key]!).origin); } catch { /* ignore malformed */ }
  }
  const root = config.NEXT_PUBLIC_ROOT_DOMAIN;
  if (root && HOST.test(root)) { out.add("https://" + root.toLowerCase()); out.add("https://www." + root.toLowerCase()); }
  for (const raw of (config.PLATFORM_HOST_ALIASES || "").split(",")) {
    const host = raw.trim().toLowerCase();
    if (host && HOST.test(host)) out.add("https://" + host);
  }
  return out;
}
