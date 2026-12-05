import { NextResponse } from "next/server";
import { requirePlatformAdmin } from "./admin";
import { isAdminRequestOriginAllowed } from "./adminRequest";

export type SupportStaff = { id: string; name: string };

// Support Center access uses the existing "support" platform capability.
export async function supportStaff(request: Request, opts: { write?: boolean } = {}): Promise<{ staff: SupportStaff } | { response: Response }> {
  const session = await requirePlatformAdmin("support");
  if (opts.write && !isAdminRequestOriginAllowed(request)) return { response: NextResponse.json({ error: "Invalid request origin." }, { status: 403 }) };
  const user = session.user as { id: string; name?: string | null };
  return { staff: { id: user.id, name: user.name || "Support" } };
}

export const noStore = { "Cache-Control": "private, no-store" };
