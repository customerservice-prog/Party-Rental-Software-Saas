import { NextResponse } from "next/server";
import { getCurrentOrganization } from "@/lib/tenant";
import { requireOwnerSession, authzErrorResponse } from "@/lib/authz";
import { tenantMutationOriginAllowed } from "@/lib/tenantMutationOrigin";
import { prisma } from "@/lib/prisma";
import { MAX_RECORDS_PER_KIND, cleanSettingRecord, settingKind } from "@/lib/tenantSettingKinds";

// Settings lists for the signed-in rental company (owner only, like the other
// business settings). Every read and write is scoped to this tenant.
const noStore = { "Cache-Control": "private, no-store" };
const select = { id: true, name: true, data: true, isActive: true, sortOrder: true, updatedAt: true } as const;

async function owner(request: Request, write: boolean) {
  const org = await getCurrentOrganization();
  if (!org) return { response: NextResponse.json({ error: "Sign in to your rental company." }, { status: 401 }) } as const;
  let actor;
  try { actor = await requireOwnerSession(org.id); } catch (err) { return { response: authzErrorResponse(err) } as const; }
  if (write && !tenantMutationOriginAllowed(request, org)) return { response: NextResponse.json({ error: "Invalid request origin." }, { status: 403 }) } as const;
  return { org, actor } as const;
}

export async function GET(request: Request) {
  const a = await owner(request, false); if ("response" in a) return a.response;
  const kind = settingKind(new URL(request.url).searchParams.get("kind"));
  if (!kind) return NextResponse.json({ error: "Unknown settings list." }, { status: 404, headers: noStore });
  const records = await prisma.tenantSettingRecord.findMany({ where: { organizationId: a.org.id, kind: kind.kind }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select, take: MAX_RECORDS_PER_KIND });
  return NextResponse.json({ records }, { headers: noStore });
}

export async function POST(request: Request) {
  const a = await owner(request, true); if ("response" in a) return a.response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const kind = settingKind(body?.kind);
  if (!body || !kind) return NextResponse.json({ error: "Unknown settings list." }, { status: 404, headers: noStore });
  const clean = cleanSettingRecord(kind, body);
  if (clean.error) return NextResponse.json({ error: clean.error }, { status: 400, headers: noStore });
  const record = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `settings:${a.org.id}:${kind.kind}`);
    const count = await tx.tenantSettingRecord.count({ where: { organizationId: a.org.id, kind: kind.kind } });
    if (kind.singleton && count > 0) return "exists" as const;
    if (count >= MAX_RECORDS_PER_KIND) return "full" as const;
    const created = await tx.tenantSettingRecord.create({ data: { organizationId: a.org.id, kind: kind.kind, name: clean.name!, data: clean.data as object, isActive: clean.isActive!, sortOrder: count }, select });
    await tx.auditLog.create({ data: { organizationId: a.org.id, performedBy: a.actor.id, action: "settings.record.created", details: JSON.stringify({ kind: kind.kind, id: created.id, name: created.name }) } });
    return created;
  });
  if (record === "exists") return NextResponse.json({ error: "This setting already exists. Edit it instead." }, { status: 409, headers: noStore });
  if (record === "full") return NextResponse.json({ error: "This list is full (" + MAX_RECORDS_PER_KIND + " entries)." }, { status: 409, headers: noStore });
  return NextResponse.json({ record }, { status: 201, headers: noStore });
}

export async function PATCH(request: Request) {
  const a = await owner(request, true); if ("response" in a) return a.response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.id !== "string") return NextResponse.json({ error: "Choose an entry." }, { status: 400, headers: noStore });
  const existing = await prisma.tenantSettingRecord.findFirst({ where: { id: body.id, organizationId: a.org.id } });
  const kind = existing && settingKind(existing.kind);
  if (!existing || !kind) return NextResponse.json({ error: "Entry not found." }, { status: 404, headers: noStore });
  if (body.move === "up" || body.move === "down") {
    const list = await prisma.tenantSettingRecord.findMany({ where: { organizationId: a.org.id, kind: kind.kind }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
    const i = list.findIndex((r) => r.id === existing.id), j = body.move === "up" ? i - 1 : i + 1;
    if (j >= 0 && j < list.length) { [list[i], list[j]] = [list[j], list[i]]; await prisma.$transaction(list.map((r, n) => prisma.tenantSettingRecord.updateMany({ where: { id: r.id, organizationId: a.org.id }, data: { sortOrder: n } }))); }
    return NextResponse.json({ ok: true }, { headers: noStore });
  }
  const clean = cleanSettingRecord(kind, body);
  if (clean.error) return NextResponse.json({ error: clean.error }, { status: 400, headers: noStore });
  const changed = await prisma.tenantSettingRecord.updateMany({ where: { id: existing.id, organizationId: a.org.id }, data: { name: clean.name!, data: clean.data as object, isActive: clean.isActive! } });
  if (changed.count !== 1) return NextResponse.json({ error: "Entry not found." }, { status: 404, headers: noStore });
  await prisma.auditLog.create({ data: { organizationId: a.org.id, performedBy: a.actor.id, action: "settings.record.updated", details: JSON.stringify({ kind: kind.kind, id: existing.id, name: clean.name }) } });
  return NextResponse.json({ ok: true }, { headers: noStore });
}

export async function DELETE(request: Request) {
  const a = await owner(request, true); if ("response" in a) return a.response;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Choose an entry." }, { status: 400, headers: noStore });
  const existing = await prisma.tenantSettingRecord.findFirst({ where: { id, organizationId: a.org.id }, select: { id: true, kind: true, name: true } });
  if (!existing) return NextResponse.json({ error: "Entry not found." }, { status: 404, headers: noStore });
  await prisma.tenantSettingRecord.deleteMany({ where: { id: existing.id, organizationId: a.org.id } });
  await prisma.auditLog.create({ data: { organizationId: a.org.id, performedBy: a.actor.id, action: "settings.record.deleted", details: JSON.stringify(existing) } });
  return NextResponse.json({ ok: true }, { headers: noStore });
}
