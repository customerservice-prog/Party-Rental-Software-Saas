import { NextRequest, NextResponse } from "next/server";
import { requireCurrentOrganization } from "@/lib/tenant";
import { requirePermission, authzErrorResponse } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

const ITEM_STATUSES = ["available", "damaged", "needs_repair", "missing", "out_of_service", "retired"];

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

export async function GET(req: NextRequest) {
  const organization = await requireCurrentOrganization();
  try {
    await requirePermission(organization.id, "inventory.view");
  } catch (err) {
    return authzErrorResponse(err);
  }
  const { searchParams } = new URL(req.url);
  const categoryId = searchParams.get("categoryId");
  const id = searchParams.get("id");

  const items = await prisma.item.findMany({
    where: {
      organizationId: organization.id,
      ...(categoryId ? { categoryId } : {}),
      ...(id ? { id } : {}),
    },
    include: { category: true },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const organization = await requireCurrentOrganization();
  try {
    await requirePermission(organization.id, "inventory.manage");
  } catch (err) {
    return authzErrorResponse(err);
  }
  const body = await req.json();

  if (!body.name || typeof body.name !== "string") {
    return NextResponse.json({ error: "Item name is required" }, { status: 400 });
  }
  if (!body.categoryId || typeof body.categoryId !== "string") {
    return NextResponse.json({ error: "Category is required" }, { status: 400 });
  }
  if (typeof body.cost !== "number" || Number.isNaN(body.cost)) {
    return NextResponse.json({ error: "Cost is required" }, { status: 400 });
  }

  const ownedCategory = await prisma.category.findFirst({ where: { id: body.categoryId, organizationId: organization.id }, select: { id: true } });
  if (!ownedCategory) return NextResponse.json({ error: "Category not found in your company" }, { status: 404 });
  if (!Number.isFinite(body.cost) || body.cost < 0 || body.cost > 1000000) return NextResponse.json({ error: "Enter a valid rental price" }, { status: 400 });
  const slug = slugify(body.name);

  const item = await prisma.item.create({
    data: {
      organizationId: organization.id,
      categoryId: body.categoryId,
      name: body.name,
      slug,
      description: typeof body.description === "string" && body.description.length > 0 ? body.description : null,
      cost: body.cost,
      acquisitionCost:
        typeof body.acquisitionCost === "number" && !Number.isNaN(body.acquisitionCost)
          ? body.acquisitionCost
          : null,
      quantity: typeof body.quantity === "number" ? body.quantity : 1,
      picture: typeof body.picture === "string" && body.picture.length > 0 ? body.picture : null,
      displayToCustomer:
        typeof body.displayToCustomer === "boolean" ? body.displayToCustomer : true,
      status: ITEM_STATUSES.includes(body.status) ? body.status : "available",
    },
  });

  return NextResponse.json({ item }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const organization = await requireCurrentOrganization();
  try {
    await requirePermission(organization.id, "inventory.manage");
  } catch (err) {
    return authzErrorResponse(err);
  }
  const body = await req.json();

  if (!body.id || typeof body.id !== "string") {
    return NextResponse.json({ error: "Item id is required" }, { status: 400 });
  }

  const existing = await prisma.item.findFirst({
    where: { id: body.id, organizationId: organization.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }

  const data: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.length > 0) {
    data.name = body.name;
    data.slug = slugify(body.name);
  }
  if (typeof body.description === "string") {
    data.description = body.description.length > 0 ? body.description : null;
  }
  if (body.cost !== undefined) {
    if (typeof body.cost !== "number" || !Number.isFinite(body.cost) || body.cost < 0 || body.cost > 1000000) return NextResponse.json({ error: "Enter a valid rental price" }, { status: 400 });
    data.cost = body.cost;
  }
  if (body.acquisitionCost !== undefined) {
    data.acquisitionCost =
      typeof body.acquisitionCost === "number" && !Number.isNaN(body.acquisitionCost)
        ? body.acquisitionCost
        : null;
  }
  if (typeof body.quantity === "number" && !Number.isNaN(body.quantity)) data.quantity = body.quantity;
  if (typeof body.picture === "string") {
    data.picture = body.picture.length > 0 ? body.picture : null;
  }
  if (typeof body.displayToCustomer === "boolean") data.displayToCustomer = body.displayToCustomer;
  if (typeof body.categoryId === "string" && body.categoryId.length > 0) {
    const ownedCategory = await prisma.category.findFirst({ where: { id: body.categoryId, organizationId: organization.id }, select: { id: true } });
    if (!ownedCategory) return NextResponse.json({ error: "Category not found in your company" }, { status: 404 });
    data.categoryId = body.categoryId;
  }
  if (typeof body.status === "string" && ITEM_STATUSES.includes(body.status)) data.status = body.status;
  if (body.lastInspectedAt !== undefined) {
    data.lastInspectedAt = body.lastInspectedAt ? new Date(body.lastInspectedAt) : null;
  }
  if (typeof body.attentionNotes === "string") {
    data.attentionNotes = body.attentionNotes.length > 0 ? body.attentionNotes : null;
  }
  if (body.blockBookingsUntil !== undefined) {
    data.blockBookingsUntil = body.blockBookingsUntil ? new Date(body.blockBookingsUntil) : null;
  }
  if (typeof body.restrictionMessage === "string") {
    data.restrictionMessage = body.restrictionMessage.length > 0 ? body.restrictionMessage : null;
  }

  const item = await prisma.item.update({ where: { id: body.id }, data });

  return NextResponse.json({ item });
}

export async function DELETE(req: NextRequest) {
  const organization = await requireCurrentOrganization();
  try {
    await requirePermission(organization.id, "inventory.manage");
  } catch (err) {
    return authzErrorResponse(err);
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "Item id is required" }, { status: 400 });
  }

  const existing = await prisma.item.findFirst({
    where: { id, organizationId: organization.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }

  await prisma.item.delete({ where: { id } });

  return NextResponse.json({ success: true });
}
