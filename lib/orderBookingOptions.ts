import type { Prisma } from "@prisma/client";

type Db = Pick<Prisma.TransactionClient, "tenantSettingRecord">;
export type BookingOption = { id: string; name: string };
export type BookingOptions = { references: BookingOption[]; setupSurfaces: BookingOption[] };
export type BookingDetails = { bookingReference?: string | null; setupSurface?: string | null };
type Result = { ok: true; data: BookingDetails } | { ok: false; error: string };
const fields = [
  { input: "referenceId", output: "bookingReference", kind: "references" },
  { input: "setupSurfaceId", output: "setupSurface", kind: "setup-surfaces" },
] as const;

export async function listBookingOptions(db: Db, organizationId: string): Promise<BookingOptions> {
  const rows = await db.tenantSettingRecord.findMany({
    where: { organizationId, isActive: true, kind: { in: ["references", "setup-surfaces"] } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { id: true, kind: true, name: true }, take: 400,
  });
  return {
    references: rows.filter(row => row.kind === "references").map(({ id, name }) => ({ id, name })),
    setupSurfaces: rows.filter(row => row.kind === "setup-surfaces").map(({ id, name }) => ({ id, name })),
  };
}

// A caller may omit a field (leave it alone), clear it, or supply an active
// option ID. Never accept a client-supplied label or an option from another
// organization/kind. Preserve the resolved label as a historical snapshot.
export async function resolveBookingDetails(db: Db, organizationId: string, input: unknown): Promise<Result> {
  const error = { ok: false as const, error: "Choose current booking details from this rental business." };
  if (!input || typeof input !== "object" || Array.isArray(input)) return error;
  const body = input as Record<string, unknown>, data: BookingDetails = {};
  const selected: { id: string; output: keyof BookingDetails; kind: string }[] = [];
  for (const field of fields) {
    const value = body[field.input];
    if (value === undefined) continue;
    if (value === null || value === "") { data[field.output] = null; continue; }
    if (typeof value !== "string" || value.length > 128 || value.trim() !== value || !value) return error;
    selected.push({ id: value, output: field.output, kind: field.kind });
  }
  if (selected.length) {
    const rows = await db.tenantSettingRecord.findMany({
      where: { organizationId, isActive: true, OR: selected.map(({ id, kind }) => ({ id, kind })) },
      select: { id: true, kind: true, name: true },
    });
    for (const selection of selected) {
      const row = rows.find(row => row.id === selection.id && row.kind === selection.kind);
      if (!row) return error;
      data[selection.output] = row.name;
    }
  }
  return { ok: true, data };
}
