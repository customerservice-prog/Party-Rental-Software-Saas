import { NextResponse } from "next/server";
import { getCurrentOrganization } from "@/lib/tenant";
import { requirePermission, authzErrorResponse } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { listBookingOptions } from "@/lib/orderBookingOptions";

export async function GET() {
  const org = await getCurrentOrganization();
  const headers = { "Cache-Control": "private, no-store" };
  if (!org || org.status === "suspended" || org.slug === "_platform_internal") return NextResponse.json({ error: "Sign in to your rental business." }, { status: 401, headers });
  try { await requirePermission(org.id, "orders.manage"); } catch (error) { return authzErrorResponse(error); }
  return NextResponse.json(await listBookingOptions(prisma, org.id), { headers });
}
