// Friendly Party Rental settings lists that every rental company gets, with the
// same fields as Friendly's admin. Each record belongs to exactly one tenant.
// Field values are validated here; nothing outside these definitions is saved.

export type FieldType = "text" | "textarea" | "money" | "percent" | "int" | "select" | "date" | "days" | "boolean" | "url";
export type Field = { key: string; label: string; type: FieldType; required?: boolean; options?: readonly string[]; min?: number; max?: number; help?: string; default?: unknown };
export type SettingKind = { kind: string; title: string; description: string; nameLabel: string; fields: readonly Field[]; singleton?: boolean; note?: string };

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const MAX_RECORDS_PER_KIND = 200;

export const SETTING_KINDS: readonly SettingKind[] = [
  { kind: "special-request-fees", title: "Special Request Fees", nameLabel: "Fee name", description: "Extra fees for special requests such as stairs, long carries or after-hours setup.", note: "Saved for your team to apply on orders. Online checkout does not add these automatically yet.",
    fields: [{ key: "amount", label: "Amount ($)", type: "money", required: true }] },
  { kind: "adjustments", title: "Adjustments", nameLabel: "Adjustment name", description: "Named discounts or surcharges your team applies to orders or items.",
    fields: [{ key: "type", label: "Type", type: "select", options: ["Percent", "Amount"], default: "Percent" }, { key: "value", label: "Value", type: "percent", required: true, max: 100000, help: "Percent or dollars, depending on the type." }, { key: "appliesTo", label: "Applies to", type: "select", options: ["Order", "Item", "Delivery"], default: "Order" }] },
  { kind: "company-types", title: "Company Types", nameLabel: "Type", description: "Types of business customers you rent to, such as schools, churches or event planners.", fields: [] },
  { kind: "schedule-profiles", title: "Schedule Profiles", nameLabel: "Profile name", description: "Named weekly schedules, such as summer delivery days or weekend-only pickup.",
    fields: [{ key: "description", label: "Description", type: "text" }, { key: "daysOfWeek", label: "Days", type: "days", default: [...WEEK] }] },
  { kind: "recurring-profiles", title: "Recurring Profiles", nameLabel: "Profile name", description: "Repeat-rental patterns for customers who rent on a schedule.",
    fields: [{ key: "frequency", label: "Frequency", type: "select", options: ["Weekly", "Every 2 weeks", "Monthly", "Quarterly", "Yearly"], default: "Monthly" }, { key: "dayOfMonth", label: "Day of month", type: "int", min: 1, max: 31 }, { key: "dayOfWeek", label: "Day of week", type: "select", options: ["", ...WEEK] }, { key: "notes", label: "Notes", type: "textarea" }] },
  { kind: "availability-rule-sets", title: "Availability Rule Sets", nameLabel: "Rule set name", description: "Seasonal limits and notice periods your team follows when booking.", note: "Saved for your team. Online booking availability still comes from inventory quantities and closed dates.",
    fields: [{ key: "startDate", label: "Starts", type: "date" }, { key: "endDate", label: "Ends", type: "date" }, { key: "maxQuantity", label: "Max quantity", type: "int", min: 0, max: 100000 }, { key: "minDaysNotice", label: "Days notice", type: "int", min: 0, max: 365, default: 0 }, { key: "notes", label: "Notes", type: "textarea" }] },
  { kind: "pricing-tiers", title: "Price Rule Sets", nameLabel: "Label", description: "Multi-day pricing: what percent of the one-day price to charge for longer rentals.", note: "Saved for quoting. Online checkout still prices each rental day from item prices.",
    fields: [{ key: "minDays", label: "From day", type: "int", required: true, min: 1, max: 365 }, { key: "maxDays", label: "To day", type: "int", min: 1, max: 365 }, { key: "percent", label: "Percent of 1-day price", type: "percent", required: true, max: 1000 }] },
  { kind: "loyalty-credit-types", title: "Loyalty & Credit Types", nameLabel: "Name", description: "Kinds of credit you give customers, such as referral credit or rain-check credit.",
    fields: [{ key: "type", label: "Type", type: "select", options: ["Credit", "Points", "Percent off"], default: "Credit" }, { key: "amount", label: "Amount", type: "money" }] },
  { kind: "general-documents", title: "General Documents", nameLabel: "Document name", description: "Links to documents your team uses, such as safety sheets, setup guides or insurance certificates.",
    fields: [{ key: "fileUrl", label: "Link (https)", type: "url" }, { key: "category", label: "Category", type: "text" }] },
  { kind: "references", title: "References", nameLabel: "Reference", description: "How customers heard about you. Used to label where bookings come from.", fields: [] },
  { kind: "setup-surfaces", title: "Setup Surfaces", nameLabel: "Surface", description: "Surfaces your crew sets up on, such as grass, concrete, asphalt or indoors.", fields: [] },
  { kind: "setup-surveys", title: "Setup Surveys", nameLabel: "Survey name", description: "Questions your crew answers at setup. One question per line.",
    fields: [{ key: "questions", label: "Questions (one per line)", type: "textarea", required: true }] },
  { kind: "conversion-booster", title: "Conversion Booster", nameLabel: "Name", description: "Offers and messages you plan to show website visitors.", note: "Saved as drafts. Your website does not show these automatically yet.",
    fields: [{ key: "type", label: "Type", type: "select", options: ["popup", "banner", "exit-intent"], default: "popup" }, { key: "content", label: "Message", type: "textarea" }, { key: "triggerRule", label: "When to show", type: "text" }] },
  { kind: "register-setup", title: "Register Setup", nameLabel: "Register name", description: "Counter or pop-up registers where your team takes walk-in orders.",
    fields: [{ key: "location", label: "Location", type: "text" }] },
  { kind: "product-sharing", title: "Product Sharing", nameLabel: "Setting", singleton: true, description: "Whether inventory is shared between your locations.",
    fields: [{ key: "shareAcrossLocations", label: "Share inventory across locations", type: "boolean", default: false }, { key: "notes", label: "Notes", type: "textarea" }] },
];

export function settingKind(kind: unknown): SettingKind | null {
  return SETTING_KINDS.find((k) => k.kind === kind) || null;
}

const LIMIT = { text: 200, textarea: 4000, url: 500 } as const;

export function cleanSettingRecord(kind: SettingKind, input: Record<string, unknown>): { name?: string; data?: Record<string, unknown>; isActive?: boolean; error?: string } {
  const name = kind.singleton ? kind.title : typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ").slice(0, 120) : "";
  if (!name) return { error: "Enter a " + kind.nameLabel.toLowerCase() + "." };
  const raw = (input.data && typeof input.data === "object" ? input.data : {}) as Record<string, unknown>;
  const data: Record<string, unknown> = {};
  for (const f of kind.fields) {
    const v = raw[f.key];
    const empty = v === undefined || v === null || v === "";
    if (empty) {
      if (f.required) return { error: f.label + " is required." };
      if (f.default !== undefined) data[f.key] = f.default;
      continue;
    }
    switch (f.type) {
      case "text": case "textarea": {
        if (typeof v !== "string") return { error: f.label + " must be text." };
        const t = f.type === "text" ? v.trim().replace(/\s+/g, " ") : v.trim().replace(/\r\n/g, "\n");
        if (t.length > LIMIT[f.type]) return { error: f.label + " is too long." };
        if (t) data[f.key] = t; else if (f.required) return { error: f.label + " is required." };
        break;
      }
      case "url": {
        if (typeof v !== "string") return { error: f.label + " must be a link." };
        let u: URL; try { u = new URL(v.trim()); } catch { return { error: f.label + " must be a full https link." }; }
        if (u.protocol !== "https:" || v.length > LIMIT.url) return { error: f.label + " must be a full https link." };
        data[f.key] = u.toString();
        break;
      }
      case "money": case "percent": {
        const n = typeof v === "number" ? v : Number(v);
        const max = f.max ?? 100000;
        if (!Number.isFinite(n) || n < (f.min ?? 0) || n > max) return { error: f.label + " must be between " + (f.min ?? 0) + " and " + max + "." };
        data[f.key] = Math.round(n * 100) / 100;
        break;
      }
      case "int": {
        const n = typeof v === "number" ? v : Number(v);
        if (!Number.isInteger(n) || n < (f.min ?? 0) || n > (f.max ?? 100000)) return { error: f.label + " must be a whole number from " + (f.min ?? 0) + " to " + (f.max ?? 100000) + "." };
        data[f.key] = n;
        break;
      }
      case "select": {
        if (typeof v !== "string" || !(f.options || []).includes(v)) return { error: "Choose a valid " + f.label.toLowerCase() + "." };
        if (v) data[f.key] = v;
        break;
      }
      case "date": {
        if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v + "T00:00:00Z"))) return { error: f.label + " must be a date." };
        data[f.key] = v;
        break;
      }
      case "days": {
        if (!Array.isArray(v) || v.some((d) => !(WEEK as readonly string[]).includes(d))) return { error: "Choose valid days." };
        const days = WEEK.filter((d) => v.includes(d));
        if (!days.length) return { error: "Choose at least one day." };
        data[f.key] = days;
        break;
      }
      case "boolean": {
        if (typeof v !== "boolean") return { error: f.label + " must be on or off." };
        data[f.key] = v;
        break;
      }
    }
  }
  if (kind.kind === "pricing-tiers" && typeof data.maxDays === "number" && data.maxDays < (data.minDays as number)) return { error: "To day can't be before From day." };
  if (kind.kind === "availability-rule-sets" && data.startDate && data.endDate && String(data.endDate) < String(data.startDate)) return { error: "End date can't be before the start date." };
  if (kind.kind === "adjustments" && data.type === "Percent" && (data.value as number) > 100) return { error: "A percent adjustment can't be more than 100%." };
  return { name, data, isActive: input.isActive === undefined ? true : input.isActive === true };
}
