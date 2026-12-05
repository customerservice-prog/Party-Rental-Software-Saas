import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { supportStaff, noStore } from "@/lib/supportAdmin";
import { cleanText } from "@/lib/support";

// Tenant picker for opening a ticket on a tenant's behalf. Operational
// identity only; no credentials or customer records.
export async function GET(request: Request) {
  const ctx = await supportStaff(request);
  if ("response" in ctx) return ctx.response;
  const q = cleanText(new URL(request.url).searchParams.get("q"), 100);
  const tenants = await prisma.organization.findMany({
    where: { slug: { not: "_platform_internal" }, ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { slug: { contains: q.toLowerCase() } }, { contactEmail: { contains: q, mode: "insensitive" } }] } : {}) },
    orderBy: { name: "asc" }, take: 20, select: { id: true, name: true, slug: true, status: true, planTier: true },
  });
  return NextResponse.json({ tenants }, { headers: noStore });
}
