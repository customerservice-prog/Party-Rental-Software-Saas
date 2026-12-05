// Shared Support Center rules used by both the platform console and tenant
// Help & Support. Pure functions only so they are unit tested directly.

export const SUPPORT_STATUSES = ["open", "pending", "resolved", "closed"] as const;
export type SupportStatus = typeof SUPPORT_STATUSES[number];
export const SUPPORT_STATUS_LABELS: Record<SupportStatus, string> = {
  open: "Waiting on support",
  pending: "Waiting on customer",
  resolved: "Resolved",
  closed: "Closed",
};

export const SUPPORT_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type SupportPriority = typeof SUPPORT_PRIORITIES[number];

export const SUPPORT_CATEGORIES = [
  ["account", "Sign-in & account access"],
  ["setup", "Business setup help"],
  ["bookings", "Bookings & checkout"],
  ["inventory", "Inventory & availability"],
  ["delivery", "Delivery & service areas"],
  ["payments", "Payments, deposits & taxes"],
  ["website", "Website & storefront"],
  ["customers", "Customers & Do Not Rent"],
  ["messages", "Emails & text messages"],
  ["marketing", "Marketing"],
  ["staff", "Employees & drivers"],
  ["billing", "My Party Rental CRM subscription"],
  ["data", "Data import & export"],
  ["other", "Something else"],
] as const;
export type SupportCategory = typeof SUPPORT_CATEGORIES[number][0];
export const SUPPORT_CATEGORY_KEYS = SUPPORT_CATEGORIES.map(([key]) => key) as SupportCategory[];
export function supportCategoryLabel(key: string) {
  return SUPPORT_CATEGORIES.find(([k]) => k === key)?.[1] || "Something else";
}

// Department / page a tenant can point at when describing a problem.
export const SUPPORT_AREAS = ["Home", "Edit Website", "Admin / Settings", "Scheduling", "Customers", "Do Not Rent", "Delivery", "Reports", "Analytics", "Marketing", "Inventory", "Orders & quotes", "Walk-in / Quick Price", "Driver App", "Employee Hub", "Online checkout", "Other"] as const;

export const SUPPORT_LIMITS = {
  subject: 160,
  body: 8000,
  attachmentsPerMessage: 3,
  attachmentBytes: 2 * 1024 * 1024,
  ticketsPerHourPerTenant: 10,
} as const;

export const UNANSWERED_AFTER_MS = 4 * 60 * 60 * 1000;

export function cleanText(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/\u0000/g, "").trim().slice(0, max) : "";
}
export function isSupportStatus(v: unknown): v is SupportStatus {
  return typeof v === "string" && (SUPPORT_STATUSES as readonly string[]).includes(v);
}
export function isSupportPriority(v: unknown): v is SupportPriority {
  return typeof v === "string" && (SUPPORT_PRIORITIES as readonly string[]).includes(v);
}
export function isSupportCategory(v: unknown): v is SupportCategory {
  return typeof v === "string" && (SUPPORT_CATEGORY_KEYS as string[]).includes(v);
}
export function isSupportArea(v: unknown) {
  return typeof v === "string" && (SUPPORT_AREAS as readonly string[]).includes(v);
}

// Owners see every request from their company; employees see their own.
export function tenantCanSeeTicket(viewer: { userId: string; role: string }, ticket: { createdByUserId: string | null }) {
  return viewer.role === "owner" || (!!ticket.createdByUserId && ticket.createdByUserId === viewer.userId);
}

type TicketTiming = { status: string; firstResponseAt: Date | null; reopenCount: number; resolvedAt: Date | null; closedAt: Date | null };

// State change when the tenant writes. A resolved ticket reopens; a closed
// ticket stays closed (the tenant opens a new request instead).
export function afterTenantMessage(ticket: TicketTiming, now: Date) {
  if (ticket.status === "closed") return null;
  const reopened = ticket.status === "resolved";
  return {
    status: "open" as const,
    staffUnread: true,
    lastTenantMessageAt: now,
    ...(reopened ? { reopenCount: ticket.reopenCount + 1, resolvedAt: null } : {}),
  };
}

// State change when support replies publicly (internal notes change nothing
// the tenant can see). Default: waiting on the customer.
export function afterStaffReply(ticket: TicketTiming, now: Date, nextStatus?: SupportStatus) {
  const status = nextStatus || "pending";
  return {
    status,
    tenantUnread: true,
    lastStaffMessageAt: now,
    ...(ticket.firstResponseAt ? {} : { firstResponseAt: now }),
    ...statusTimestamps(ticket, status, now),
  };
}

export function statusTimestamps(ticket: { status: string; resolvedAt: Date | null; closedAt: Date | null }, status: SupportStatus, now: Date) {
  return {
    resolvedAt: status === "resolved" ? ticket.resolvedAt || now : status === "closed" ? ticket.resolvedAt || now : null,
    closedAt: status === "closed" ? ticket.closedAt || now : null,
  };
}

// Waiting on support with no staff reply since the customer last wrote, for
// at least UNANSWERED_AFTER_MS. Merely opening a ticket does not clear it.
export function isUnanswered(ticket: { status: string; lastTenantMessageAt: Date | null; lastStaffMessageAt: Date | null; createdAt: Date }, now = Date.now()) {
  if (ticket.status !== "open") return false;
  const since = (ticket.lastTenantMessageAt || ticket.createdAt).getTime();
  if (ticket.lastStaffMessageAt && ticket.lastStaffMessageAt.getTime() >= since) return false;
  return now - since >= UNANSWERED_AFTER_MS;
}

function median(values: number[]) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b), mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export type MetricTicket = { status: string; priority: string; category: string; assignedToUserId: string | null; staffUnread: boolean; createdAt: Date; firstResponseAt: Date | null; resolvedAt: Date | null; lastTenantMessageAt: Date | null; lastStaffMessageAt: Date | null; satisfaction: number | null; reopenCount: number; openedByStaff?: boolean };

// Computed only from recorded tickets; nothing is estimated.
export function supportMetrics(tickets: MetricTicket[], now = Date.now()) {
  const windowStart = now - 30 * 86400000;
  const recent = tickets.filter((t) => t.createdAt.getTime() >= windowStart);
  // Tickets support opened on a tenant's behalf start with a staff message, so they have no response time to measure.
  const firstResponses = recent.filter((t) => t.firstResponseAt && !t.openedByStaff).map((t) => t.firstResponseAt!.getTime() - t.createdAt.getTime());
  const resolutions = recent.filter((t) => t.resolvedAt).map((t) => t.resolvedAt!.getTime() - t.createdAt.getTime());
  const rated = recent.filter((t) => typeof t.satisfaction === "number");
  const categories = new Map<string, number>();
  for (const t of recent) categories.set(t.category, (categories.get(t.category) || 0) + 1);
  return {
    open: tickets.filter((t) => t.status === "open").length,
    pending: tickets.filter((t) => t.status === "pending").length,
    urgentActive: tickets.filter((t) => t.priority === "urgent" && (t.status === "open" || t.status === "pending")).length,
    unassignedActive: tickets.filter((t) => !t.assignedToUserId && (t.status === "open" || t.status === "pending")).length,
    unanswered: tickets.filter((t) => isUnanswered(t, now)).length,
    newReplies: tickets.filter((t) => t.staffUnread && t.status !== "closed").length,
    createdLast30: recent.length,
    resolvedLast30: recent.filter((t) => t.resolvedAt).length,
    reopenedLast30: recent.filter((t) => t.reopenCount > 0).length,
    medianFirstResponseMs: median(firstResponses),
    medianResolutionMs: median(resolutions),
    satisfactionAverage: rated.length ? Math.round((rated.reduce((s, t) => s + (t.satisfaction || 0), 0) / rated.length) * 10) / 10 : null,
    satisfactionCount: rated.length,
    topCategories: [...categories.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([category, count]) => ({ category, label: supportCategoryLabel(category), count })),
  };
}

export function formatDuration(ms: number | null) {
  if (ms === null) return "—";
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return minutes + " min";
  const hours = Math.round(minutes / 6) / 10;
  if (hours < 48) return hours + " h";
  return Math.round(hours / 24 * 10) / 10 + " days";
}
