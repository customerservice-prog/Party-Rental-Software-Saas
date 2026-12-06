import { NextRequest, NextResponse } from "next/server";
import { requireCurrentOrganization } from "@/lib/tenant";
import { requirePermission, authzErrorResponse } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function GET(req: NextRequest) {
  const organization = await requireCurrentOrganization();
  try { await requirePermission(organization.id, "orders.view"); }
  catch (err) { return authzErrorResponse(err); }
  const { searchParams } = new URL(req.url);
  const orderId = searchParams.get("orderId");
  const customerId = searchParams.get("customerId");
  const tasks = await prisma.task.findMany({
    where: {
      organizationId: organization.id,
      ...(orderId ? { orderId } : {}),
      ...(customerId ? { customerId } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ tasks });
}

export async function POST(req: NextRequest) {
  const organization = await requireCurrentOrganization();
  let actor;
  try { actor = await requirePermission(organization.id, "orders.view"); }
  catch (err) { return authzErrorResponse(err); }
  const body = await req.json().catch(() => null);
  if (!body || typeof body.title !== "string" || !body.title.trim()) return error("Task title is required", 400);
  for (const value of [body.customerId, body.orderId]) {
    if (value != null && (typeof value !== "string" || !value.trim())) return error("Invalid task reference", 400);
  }
  const dueDate = body.dueDate ? new Date(body.dueDate) : null;
  if (dueDate && !Number.isFinite(dueDate.getTime())) return error("Invalid due date", 400);
  const organizationId = organization.id;
  const customerId: string | null = body.customerId ?? null;
  const orderId: string | null = body.orderId ?? null;
  const outcome = await prisma.$transaction(async tx => {
    if (customerId && !await tx.customer.findFirst({ where: { id: customerId, organizationId }, select: { id: true } })) {
      return { status: 404, error: "Customer not found" };
    }
    if (orderId) {
      const order = await tx.order.findFirst({ where: { id: orderId, organizationId }, select: { customerId: true } });
      if (!order) return { status: 404, error: "Order not found" };
      if (customerId && order.customerId !== customerId) return { status: 400, error: "Customer does not match the order" };
    }
    const task = await tx.task.create({
      data: {
        organizationId, title: body.title.trim(), dueDate,
        assignedTo: typeof body.assignedTo === "string" ? body.assignedTo : null,
        customerId, orderId,
      },
    });
    await tx.auditLog.create({ data: { organizationId, performedBy: actor.id, action: "task.created", details: JSON.stringify({ taskId: task.id }) } });
    return { status: 201, task };
  });
  if ("error" in outcome) return error(outcome.error!, outcome.status);
  return NextResponse.json({ task: outcome.task }, { status: outcome.status });
}

export async function PATCH(req: NextRequest) {
  const organization = await requireCurrentOrganization();
  let actor;
  try { actor = await requirePermission(organization.id, "orders.view"); }
  catch (err) { return authzErrorResponse(err); }
  const body = await req.json().catch(() => null);
  if (!body || typeof body.id !== "string" || !body.id) return error("Task id is required", 400);
  const data: { title?: string; isDone?: boolean; assignedTo?: string | null; dueDate?: Date | null } = {};
  if (typeof body.title === "string") {
    if (!body.title.trim()) return error("Task title is required", 400);
    data.title = body.title.trim();
  }
  if (typeof body.isDone === "boolean") data.isDone = body.isDone;
  if (typeof body.assignedTo === "string" || body.assignedTo === null) data.assignedTo = body.assignedTo;
  if (body.dueDate !== undefined) {
    const dueDate = body.dueDate ? new Date(body.dueDate) : null;
    if (dueDate && !Number.isFinite(dueDate.getTime())) return error("Invalid due date", 400);
    data.dueDate = dueDate;
  }
  if (!Object.keys(data).length) return error("No task changes provided", 400);
  const scope = { id: body.id as string, organizationId: organization.id };
  const task = await prisma.$transaction(async tx => {
    const result = await tx.task.updateMany({ where: scope, data });
    if (!result.count) return null;
    const updated = await tx.task.findFirst({ where: scope });
    await tx.auditLog.create({ data: { organizationId: organization.id, performedBy: actor.id, action: "task.updated", details: JSON.stringify({ taskId: scope.id, fields: Object.keys(data) }) } });
    return updated;
  });
  if (!task) return error("Task not found", 404);
  return NextResponse.json({ task });
}

export async function DELETE(req: NextRequest) {
  const organization = await requireCurrentOrganization();
  let actor;
  try { actor = await requirePermission(organization.id, "orders.view"); }
  catch (err) { return authzErrorResponse(err); }
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return error("Task id is required", 400);
  const deleted = await prisma.$transaction(async tx => {
    const result = await tx.task.deleteMany({ where: { id, organizationId: organization.id } });
    if (!result.count) return false;
    await tx.auditLog.create({ data: { organizationId: organization.id, performedBy: actor.id, action: "task.deleted", details: JSON.stringify({ taskId: id }) } });
    return true;
  });
  if (!deleted) return error("Task not found", 404);
  return NextResponse.json({ success: true });
}
