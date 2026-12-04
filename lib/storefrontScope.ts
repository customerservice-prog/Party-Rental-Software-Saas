import { headers } from "next/headers";
import { storefrontBaseForHost } from "./storefrontPaths";
export async function getStorefrontBasePath(slug: string): Promise<string> {
  return storefrontBaseForHost(slug, (await headers()).get("host") || "", process.env.NEXT_PUBLIC_ROOT_DOMAIN || "localhost:3000");
}
