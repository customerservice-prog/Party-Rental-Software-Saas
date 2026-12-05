import { prisma } from "./prisma";
import { platformFeatureEnabled } from "./platformControl";
import { STOREFRONT_REQUIRE_PUBLISH_FLAG } from "./storefrontVisibility";
import { getPackageComponents } from "./packages";
import {
  bookingOrderWhere,
  getAvailableQuantity,
  getBookedQuantity,
  getItemBookingRestriction,
  getOperationalQuantity,
  getPackageComponentDemandWithClient,
  HARD_BLOCKING_STATUSES,
  PENDING_HOLD_MS,
} from "./availability";

// Answers "why does this item show unavailable on this date?" for platform
// support. The final count comes from getAvailableQuantity, the same function
// checkout uses, so the explanation can never disagree with the booking flow.
// Only order numbers, dates, statuses and quantities are returned: no
// customer details.

export type StepState = "ok" | "problem" | "warning" | "info";
export type AvailabilityStep = { key: string; title: string; state: StepState; detail: string; fix?: string };
export type BookedOrder = { orderNumber: string; status: string; eventDate: string; eventEndDate: string | null; quantity: number; holdEndsAt: string | null };
export type ComponentFact = { name: string; perPackage: number; remaining: number; restriction: string | null };

export type AvailabilityFacts = {
  item: { name: string; quantity: number; status: string; displayToCustomer: boolean; categoryName: string | null; categoryVisible: boolean; restriction: string | null };
  storefrontHidden: boolean;
  unitsOut: { maintenance: number; missing: number; retired: number };
  heldQuantity: number;
  operational: number;
  directBooked: number;
  packageDemand: number;
  orders: BookedOrder[];
  components: ComponentFact[];
  closedNote: string | null;
  closedOnDate: boolean;
  available: number;
  requested: number;
};

export type AvailabilityExplanation = {
  steps: AvailabilityStep[];
  available: number;
  requested: number;
  bookableOnline: boolean;
  bookableByStaff: boolean;
  summary: string;
};

const plural = (n: number, word: string) => n + " " + word + (n === 1 ? "" : "s");

export function explainAvailability(f: AvailabilityFacts): AvailabilityExplanation {
  const steps: AvailabilityStep[] = [];
  const onlineBlocks: string[] = [];
  const staffBlocks: string[] = [];

  if (f.storefrontHidden) {
    onlineBlocks.push("the website is not taking online bookings");
    steps.push({ key: "website", title: "Website taking bookings", state: "problem", detail: "The website has never been published and this tenant must publish before customers can book. Every item shows as unavailable online.", fix: "Publish the website in Edit Website." });
  } else steps.push({ key: "website", title: "Website taking bookings", state: "ok", detail: "The storefront accepts online bookings." });

  if (!f.item.displayToCustomer) {
    onlineBlocks.push("the item is hidden from customers");
    steps.push({ key: "visible", title: "Shown to customers", state: "problem", detail: "This item is set to not display to customers, so it cannot be added to an online booking.", fix: "Turn on \"Display to customer\" for the item in Inventory." });
  } else if (!f.item.categoryVisible) {
    steps.push({ key: "visible", title: "Shown to customers", state: "warning", detail: "The item is visible, but its category" + (f.item.categoryName ? " (" + f.item.categoryName + ")" : "") + " is hidden, so customers may not find it while browsing.", fix: "Show the category in Inventory → Categories." });
  } else steps.push({ key: "visible", title: "Shown to customers", state: "ok", detail: "The item and its category are shown to customers." });

  const status = f.item.status || "available";
  if (HARD_BLOCKING_STATUSES.includes(status)) {
    onlineBlocks.push("its condition is " + status.replaceAll("_", " "));
    staffBlocks.push("its condition is " + status.replaceAll("_", " "));
    steps.push({ key: "condition", title: "Item condition", state: "problem", detail: "The item is marked " + status.replaceAll("_", " ") + ", which blocks every new booking.", fix: "If the item is back in service, set its condition to Available in Inventory." });
  } else if (status !== "available") {
    onlineBlocks.push("online checkout only accepts items marked available");
    steps.push({ key: "condition", title: "Item condition", state: "problem", detail: "The item is marked " + status.replaceAll("_", " ") + ". Staff can still book it, but online checkout only accepts items marked Available.", fix: "Set the condition back to Available once it has been inspected." });
  } else steps.push({ key: "condition", title: "Item condition", state: "ok", detail: "Marked Available." });

  if (f.item.restriction && !HARD_BLOCKING_STATUSES.includes(status)) {
    onlineBlocks.push("a booking block covers this date");
    staffBlocks.push("a booking block covers this date");
    steps.push({ key: "block", title: "Booking block", state: "problem", detail: f.item.restriction, fix: "Clear or move \"Block bookings until\" on the item in Inventory." });
  } else if (!HARD_BLOCKING_STATUSES.includes(status)) steps.push({ key: "block", title: "Booking block", state: "ok", detail: "No booking block covers this date." });

  const out = f.unitsOut.maintenance + f.unitsOut.missing + f.unitsOut.retired;
  const reductions: string[] = [];
  if (f.unitsOut.maintenance) reductions.push(plural(f.unitsOut.maintenance, "unit") + " in maintenance");
  if (f.unitsOut.missing) reductions.push(plural(f.unitsOut.missing, "unit") + " missing");
  if (f.unitsOut.retired) reductions.push(plural(f.unitsOut.retired, "unit") + " retired");
  if (f.heldQuantity) reductions.push(f.heldQuantity + " held by open inventory exceptions");
  const stockDetail = "Quantity on hand is " + f.item.quantity + (reductions.length ? "; " + reductions.join(", ") + "; " : "; ") + f.operational + " can be rented.";
  if (f.operational <= 0) {
    staffBlocks.push("no usable stock");
    onlineBlocks.push("no usable stock");
    steps.push({ key: "stock", title: "Usable stock", state: "problem", detail: stockDetail, fix: f.item.quantity <= 0 ? "Set the item's quantity in Inventory." : "Return units from maintenance or close resolved inventory exceptions." });
  } else steps.push({ key: "stock", title: "Usable stock", state: out || f.heldQuantity ? "info" : "ok", detail: stockDetail });

  const booked = f.directBooked + f.packageDemand;
  const bookedDetail = booked
    ? plural(f.directBooked, "unit") + " on overlapping orders" + (f.packageDemand ? " and " + f.packageDemand + " used inside booked packages" : "") + "."
    : "No overlapping orders reserve this item.";
  const fullyBooked = f.operational > 0 && booked >= f.operational;
  if (fullyBooked) { onlineBlocks.push("it is fully booked"); staffBlocks.push("it is fully booked"); }
  steps.push({ key: "booked", title: "Already booked", state: fullyBooked ? "problem" : booked ? "info" : "ok", detail: bookedDetail, fix: fullyBooked ? "Check the listed orders. Cancel stale or duplicate ones, or add stock." : undefined });

  const holds = f.orders.filter((o) => o.holdEndsAt);
  if (holds.length) steps.push({ key: "holds", title: "Unpaid online checkouts", state: "warning", detail: plural(holds.reduce((s, o) => s + o.quantity, 0), "unit") + " held by unpaid online checkouts. Each hold releases automatically 30 minutes after checkout started if it is not paid." });

  if (f.components.length) {
    const short = f.components.filter((c) => c.restriction || c.remaining < c.perPackage);
    if (short.length) { onlineBlocks.push("a package part is unavailable"); staffBlocks.push("a package part is unavailable"); }
    steps.push({ key: "components", title: "Package parts", state: short.length ? "problem" : "ok", detail: f.components.map((c) => c.name + ": needs " + c.perPackage + ", " + (c.restriction ? "blocked (" + c.restriction + ")" : c.remaining + " free")).join("; "), fix: short.length ? "Free up or add stock for the listed parts." : undefined });
  }

  if (f.closedOnDate) steps.push({ key: "closed", title: "Closed date", state: "info", detail: "The business marked this date closed" + (f.closedNote ? " (" + f.closedNote + ")" : "") + ". Calendars show it closed; online checkout does not block it by itself." });

  if (f.available < f.requested && !staffBlocks.length) {
    staffBlocks.push("only " + f.available + " available");
    onlineBlocks.push("only " + f.available + " available");
  }
  const bookableByStaff = staffBlocks.length === 0 && f.available >= f.requested;
  const bookableOnline = bookableByStaff && onlineBlocks.length === 0;
  const summary = bookableOnline
    ? f.available + " of " + f.item.name + " available for these dates. Customers can book " + f.requested + " online."
    : f.item.name + ": " + f.available + " available for these dates. " + (bookableByStaff ? "Staff can book it, but online booking is blocked because " : "Not bookable because ") + [...new Set(bookableByStaff ? onlineBlocks : staffBlocks.concat(onlineBlocks))].join("; ") + ".";
  return { steps, available: f.available, requested: f.requested, bookableOnline, bookableByStaff, summary };
}

function dayRange(d: Date) {
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  return { gte: start, lt: new Date(start.getTime() + 86400000) };
}

export async function loadAvailabilityFacts(organizationId: string, itemId: string, start: Date, end: Date | null, requested: number): Promise<{ facts: AvailabilityFacts; org: { id: string; name: string } } | null> {
  const org = await prisma.organization.findFirst({ where: { id: organizationId, slug: { not: "_platform_internal" } }, select: { id: true, name: true, planTier: true, website: { select: { publishedAt: true } } } });
  if (!org) return null;
  const item = await prisma.item.findFirst({ where: { id: itemId, organizationId }, select: { id: true, name: true, quantity: true, status: true, displayToCustomer: true, blockBookingsUntil: true, restrictionMessage: true, category: { select: { name: true, displayToCustomer: true } } } });
  if (!item) return null;
  const rangeEnd = end || start;
  const requirePublish = org.website?.publishedAt ? false : await platformFeatureEnabled(STOREFRONT_REQUIRE_PUBLISH_FLAG, org.id, org.planTier, false).catch(() => false);
  const [unitRows, held, operational, directRows, packageDemand, components, closed, available] = await Promise.all([
    prisma.itemUnit.groupBy({ by: ["status"], where: { organizationId, itemId, status: { in: ["maintenance", "missing", "retired"] } }, _count: { _all: true } }),
    prisma.$queryRawUnsafe<{ quantity: number }[]>(`SELECT COALESCE(SUM("quantity"),0)::int AS "quantity" FROM "InventoryQuantityException" WHERE "organizationId"=$1 AND "itemId"=$2 AND "status"='open'`, organizationId, itemId).catch(() => [{ quantity: 0 }]),
    getOperationalQuantity(organizationId, itemId, item.quantity),
    prisma.orderItem.findMany({ where: { itemId, order: bookingOrderWhere(organizationId, start, rangeEnd) }, select: { quantity: true, order: { select: { orderNumber: true, status: true, eventDate: true, eventEndDate: true, createdAt: true } } }, orderBy: { order: { eventDate: "asc" } }, take: 200 }),
    getPackageComponentDemandWithClient(prisma, organizationId, itemId, start, end),
    getPackageComponents(prisma, organizationId, itemId),
    prisma.closedDate.findFirst({ where: { organizationId, date: dayRange(start) }, select: { note: true } }),
    getAvailableQuantity(organizationId, itemId, item.quantity, start, end),
  ]);
  const componentFacts: ComponentFact[] = [];
  for (const c of components) {
    const part = await prisma.item.findFirst({ where: { id: c.componentItemId, organizationId }, select: { id: true, name: true, quantity: true, status: true, blockBookingsUntil: true, restrictionMessage: true } });
    if (!part) { componentFacts.push({ name: "Missing part", perPackage: c.quantity, remaining: 0, restriction: "the part no longer exists" }); continue; }
    const [op, booked] = await Promise.all([getOperationalQuantity(organizationId, part.id, part.quantity), getBookedQuantity(organizationId, part.id, start, end)]);
    componentFacts.push({ name: part.name, perPackage: c.quantity, remaining: Math.max(0, op - booked), restriction: getItemBookingRestriction(part, start) });
  }
  const count = (s: string) => unitRows.find((r) => r.status === s)?._count._all || 0;
  const directBooked = directRows.reduce((s, r) => s + r.quantity, 0);
  const facts: AvailabilityFacts = {
    item: { name: item.name, quantity: item.quantity, status: item.status || "available", displayToCustomer: item.displayToCustomer, categoryName: item.category?.name || null, categoryVisible: item.category ? item.category.displayToCustomer !== false : true, restriction: getItemBookingRestriction(item, start) },
    storefrontHidden: requirePublish,
    unitsOut: { maintenance: count("maintenance"), missing: count("missing"), retired: count("retired") },
    heldQuantity: held[0]?.quantity || 0,
    operational,
    directBooked,
    packageDemand,
    orders: directRows.map((r) => ({ orderNumber: r.order.orderNumber, status: r.order.status, eventDate: r.order.eventDate.toISOString(), eventEndDate: r.order.eventEndDate ? r.order.eventEndDate.toISOString() : null, quantity: r.quantity, holdEndsAt: r.order.status === "pending" ? new Date(r.order.createdAt.getTime() + PENDING_HOLD_MS).toISOString() : null })),
    components: componentFacts,
    closedNote: closed?.note || null,
    closedOnDate: Boolean(closed),
    available,
    requested,
  };
  return { facts, org: { id: org.id, name: org.name } };
}
