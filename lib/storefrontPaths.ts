// Tenant-scoped application paths. External links and anchors are not rewritten.
export function storefrontHref(basePath: string, href: string): string {
  if (!basePath || !href.startsWith("/") || href.startsWith("//") || href.includes("\\")) return href;
  if (href === basePath || href.startsWith(basePath + "/") || href.startsWith(basePath + "?") || href.startsWith(basePath + "#")) return href;
  return basePath + (href === "/" ? "" : href);
}
export function pathTenantBase(slug: string): string {
  return typeof slug === "string" && /^[a-z0-9-]+$/.test(slug) ? "/t/" + slug : "";
}
export function publicPathBaseFromLocation(pathname: string): string {
  const match = pathname.match(/^\/t\/([a-z0-9-]+)(?:\/|$)/);
  return match ? pathTenantBase(match[1]) : "";
}
export function storefrontBaseForHost(slug: string, host: string, rootDomain: string): string {
  const root = rootDomain.toLowerCase();
  const current = host.toLowerCase();
  return current === root || current === "www." + root ? pathTenantBase(slug) : "";
}
