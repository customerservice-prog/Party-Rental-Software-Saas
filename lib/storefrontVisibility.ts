import { prisma } from "./prisma";
import { platformFeatureEnabled } from "./platformControl";
import { getTenantContextSession } from "./sessions";

// Platform feature flag (Admin > Feature flags). When it applies to a tenant,
// that tenant's public storefront stays hidden until the tenant first clicks
// Publish in Edit Website. Absent or not applied = existing behavior, so live
// tenants are unaffected unless the platform owner opts them in.
export const STOREFRONT_REQUIRE_PUBLISH_FLAG = "storefront_require_publish";

export async function storefrontHiddenFromPublic(org: { id: string; planTier: string }) {
  const site = await prisma.website.findUnique({ where: { organizationId: org.id }, select: { publishedAt: true } });
  if (site?.publishedAt) return false;
  const required = await platformFeatureEnabled(STOREFRONT_REQUIRE_PUBLISH_FLAG, org.id, org.planTier, false).catch(() => false);
  if (!required) return false;
  // The tenant's own signed-in staff may preview their unpublished site.
  const session = await getTenantContextSession().catch(() => null);
  const user = session?.user as { organizationId?: string; revoked?: boolean; role?: string } | undefined;
  if (user && !user.revoked && user.role !== "platform_admin" && user.organizationId === org.id) return false;
  return true;
}
