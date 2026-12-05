import { getServerSession } from "next-auth";
import { cookies } from "next/headers";
import { authOptions, platformAuthOptions } from "./auth";
import { SUPPORT_COOKIE, readSupportSessionDetails } from "./supportSession";

type SessionUser = { id?: string; role?: string; revoked?: boolean };

/** Tenant staff session from the tenant cookie only (never a platform admin). */
export function getTenantSession() {
  return getServerSession(authOptions);
}

/** Platform administrator session from the separate platform cookie only. */
export function getPlatformSession() {
  return getServerSession(platformAuthOptions);
}

/**
 * Session to evaluate tenant pages and APIs with. An explicit, signed,
 * unexpired support view started by THIS platform administrator takes
 * precedence (tenant permissions are then resolved by resolveTenantViewer as
 * before); otherwise the tenant's own signed-in session is used.
 */
export async function getTenantContextSession() {
  const support = (await cookies()).get(SUPPORT_COOKIE)?.value;
  if (support) {
    const platform = await getPlatformSession();
    const admin = platform?.user as SessionUser | undefined;
    if (admin?.id && !admin.revoked && admin.role === "platform_admin" && readSupportSessionDetails(support, admin.id)) {
      return platform;
    }
  }
  return getTenantSession();
}
