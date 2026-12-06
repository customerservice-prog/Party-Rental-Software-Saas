import { NextRequest, NextResponse } from "next/server";
import { requireCurrentOrganization } from "@/lib/tenant";
import { requirePermission, authzErrorResponse } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const organization = await requireCurrentOrganization();
  try {
    await requirePermission(organization.id, "do_not_rent.manage");
    } catch (err) {
    return authzErrorResponse(err);
    }
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim().toLowerCase();
  const status = searchParams.get("status");
  const since=new Date(Date.now()-30*86400000);

  const [restrictions,activeCount,restrictedAddressCount,recentBlockedAttempts] = await Promise.all([
  prisma.doNotRentRestriction.findMany({
    where: {
      organizationId: organization.id,
      ...(q
          ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              { phone: { contains: q, mode: "insensitive" } },
              { address: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
        ...(status==="active"?{isActive:true}:status==="inactive"?{isActive:false}:{}),
      },
    orderBy: { createdAt: "desc" },
    }),
    prisma.doNotRentRestriction.count({where:{organizationId:organization.id,isActive:true}}),
    prisma.doNotRentRestriction.count({where:{organizationId:organization.id,isActive:true,address:{not:null}}}),
    prisma.blockedBookingAttempt.count({where:{organizationId:organization.id,createdAt:{gte:since}}}),
  ]);

  return NextResponse.json({ restrictions,activeCount,restrictedAddressCount,recentBlockedAttempts });
  }

export async function POST(req: NextRequest) {
  const organization = await requireCurrentOrganization();
  let actor;
  try {
    actor = await requirePermission(organization.id, "do_not_rent.manage");
  } catch (err) {
    return authzErrorResponse(err);
  }
  const body = await req.json();

  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : null;
  const email = typeof body.email === "string" && body.email.trim() ? body.email.trim().toLowerCase() : null;
  const phone = typeof body.phone === "string" && body.phone.trim() ? body.phone.trim() : null;
  const address = typeof body.address === "string" && body.address.trim() ? body.address.trim() : null;
  const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 1000) : null;

  if (!email && !phone && !address) {
    return NextResponse.json(
      { error: "Provide at least an email, phone, or address to restrict" },
      { status: 400 }
    );
  }

  const restriction = await prisma.$transaction(async tx => {
    const created = await tx.doNotRentRestriction.create({
      data: { organizationId: organization.id, name, email, phone, address, reason },
    });
    await tx.auditLog.create({
      data: {
        organizationId: organization.id,
        action: "do_not_rent.created",
        performedBy: actor.id,
        details: JSON.stringify({
          restrictionId: created.id,
          identifierTypes: [email ? "email" : null, phone ? "phone" : null, address ? "address" : null].filter(Boolean),
        }),
      },
    });
    return created;
  });

  return NextResponse.json({ restriction }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const organization = await requireCurrentOrganization();
  let actor;
  try {
    actor = await requirePermission(organization.id, "do_not_rent.manage");
  } catch (err) {
    return authzErrorResponse(err);
  }
  const body = await req.json();
  if (typeof body.id !== "string" || !body.id || typeof body.isActive !== "boolean") {
    return NextResponse.json({ error: "Restriction id and active status are required" }, { status: 400 });
  }
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 1000) : "";
  const outcome = await prisma.$transaction(async tx => {
    const scope = { id: body.id as string, organizationId: organization.id };
    const existing = await tx.doNotRentRestriction.findFirst({ where: scope });
    if (!existing) return { status: 404, error: "Restriction not found" };
    if (existing.isActive === body.isActive) return { status: 200, restriction: existing };
    if (!body.isActive && !reason) return { status: 400, error: "Enter a reason for deactivating this restriction" };
    const changed = await tx.doNotRentRestriction.updateMany({
      where: { ...scope, isActive: existing.isActive },
      data: { isActive: body.isActive },
    });
    if (!changed.count) return { status: 409, error: "Restriction changed; refresh and try again" };
    await tx.auditLog.create({
      data: {
        organizationId: organization.id,
        action: body.isActive ? "do_not_rent.reactivated" : "do_not_rent.deactivated",
        performedBy: actor.id,
        details: JSON.stringify({ restrictionId: existing.id, ...(reason ? { reason } : {}) }),
      },
    });
    return { status: 200, restriction: await tx.doNotRentRestriction.findFirstOrThrow({ where: scope }) };
  });
  if ("error" in outcome) return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  return NextResponse.json({ restriction: outcome.restriction });
}

export async function DELETE(req: NextRequest) {
  const organization = await requireCurrentOrganization();
  let actor;
  try {
    actor = await requirePermission(organization.id, "do_not_rent.manage");
  } catch (err) {
    return authzErrorResponse(err);
  }
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Restriction id is required" }, { status: 400 });
  const removed = await prisma.$transaction(async tx => {
    const result = await tx.doNotRentRestriction.deleteMany({ where: { id, organizationId: organization.id } });
    if (!result.count) return false;
    await tx.auditLog.create({
      data: {
        organizationId: organization.id,
        action: "do_not_rent.deleted",
        performedBy: actor.id,
        details: JSON.stringify({ restrictionId: id }),
      },
    });
    return true;
  });
  if (!removed) return NextResponse.json({ error: "Restriction not found" }, { status: 404 });
  return NextResponse.json({ success: true });
}
