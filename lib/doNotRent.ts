import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

// Do Not Rent matching that does not depend on how a phone number or address
// was typed. "(315) 555-0100", "315-555-0100" and "+1 315 555 0100" are the
// same phone; "12 Main St., Syracuse" and "12 main st syracuse" the same
// address. Customers are never told which detail matched.

type Db = typeof prisma | Prisma.TransactionClient;
export type DoNotRentField = "email" | "phone" | "address";
export type DoNotRentRow = { id: string; email: string | null; phone: string | null; address: string | null; isActive?: boolean; createdAt?: Date };
export type DoNotRentInput = { email?: string | null; phone?: string | null; address?: string | null };

export function normalizeEmail(value: string | null | undefined) {
  return (value || "").trim().toLowerCase();
}

export function normalizePhone(value: string | null | undefined) {
  let digits = (value || "").replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  return digits.length >= 7 ? digits : "";
}

export function normalizeAddress(value: string | null | undefined) {
  const text = (value || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return text.length >= 5 ? text : "";
}

export function doNotRentMatchFields(row: DoNotRentRow, input: DoNotRentInput): DoNotRentField[] {
  const fields: DoNotRentField[] = [];
  const email = normalizeEmail(input.email), phone = normalizePhone(input.phone), address = normalizeAddress(input.address);
  if (email && normalizeEmail(row.email) === email) fields.push("email");
  if (phone && normalizePhone(row.phone) === phone) fields.push("phone");
  if (address && normalizeAddress(row.address) === address) fields.push("address");
  return fields;
}

// Directory lookups use the same normalization as booking enforcement, without
// scanning the entire restriction list for every customer.
export function indexDoNotRent(rows: ReadonlyArray<Pick<DoNotRentRow, DoNotRentField | "isActive">>) {
  const emails = new Set<string>(), phones = new Set<string>(), addresses = new Set<string>();
  for (const row of rows) {
    if (row.isActive === false) continue;
    const email = normalizeEmail(row.email), phone = normalizePhone(row.phone), address = normalizeAddress(row.address);
    if (email) emails.add(email);
    if (phone) phones.add(phone);
    if (address) addresses.add(address);
  }
  return (input: DoNotRentInput): DoNotRentField[] => {
    const fields: DoNotRentField[] = [];
    if (emails.has(normalizeEmail(input.email))) fields.push("email");
    if (phones.has(normalizePhone(input.phone))) fields.push("phone");
    if (addresses.has(normalizeAddress(input.address))) fields.push("address");
    return fields;
  };
}

export function matchDoNotRent<T extends DoNotRentRow>(rows: T[], input: DoNotRentInput) {
  for (const row of rows) {
    const fields = doNotRentMatchFields(row, input);
    if (fields.length) return { restriction: row, fields };
  }
  return null;
}

// Active restrictions only. Lists are small per company; the cap is a safety bound.
export async function findDoNotRentMatch(db: Db, organizationId: string, input: DoNotRentInput) {
  if (!normalizeEmail(input.email) && !normalizePhone(input.phone) && !normalizeAddress(input.address)) return null;
  const rows = await db.doNotRentRestriction.findMany({
    where: { organizationId, isActive: true },
    select: { id: true, email: true, phone: true, address: true, createdAt: true },
    orderBy: { createdAt: "asc" },
    take: 20000,
  });
  return matchDoNotRent(rows, input);
}

// Feeds the tenant's "Blocked Attempts (30d)" count. Stored with the tenant's
// own records (covered by tenant export and erasure). Never blocks the response.
export async function recordBlockedAttempt(organizationId: string, restrictionId: string, source: "checkout" | "staff_order", who: { name?: string | null; email?: string | null; phone?: string | null; address?: string | null }) {
  const clip = (v: string | null | undefined, n: number) => (v && v.trim() ? v.trim().slice(0, n) : null);
  await prisma.blockedBookingAttempt.create({ data: { organizationId, restrictionId, source, name: clip(who.name, 200), email: clip(who.email, 320), phone: clip(who.phone, 50), address: clip(who.address, 500) } }).catch(() => undefined);
}
