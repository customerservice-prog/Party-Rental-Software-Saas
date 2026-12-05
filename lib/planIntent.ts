// The plan and billing interval a visitor picked on the pricing page, carried
// through signup and login to the billing page. Only self-serve plans count;
// anything else is ignored so a crafted link cannot select a custom plan.
export type PlanIntent = { plan: "starter" | "growth" | "pro"; interval: "monthly" | "annual" };
const PLANS = new Set(["starter", "growth", "pro"]);

export function parsePlanIntent(search: string | URLSearchParams | null | undefined): PlanIntent | null {
  const q = typeof search === "string" ? new URLSearchParams(search) : search;
  if (!q) return null;
  const plan = (q.get("plan") || "").toLowerCase();
  if (!PLANS.has(plan)) return null;
  const interval = q.get("interval") === "annual" ? "annual" : "monthly";
  return { plan: plan as PlanIntent["plan"], interval };
}

export function planIntentQuery(intent: PlanIntent | null) {
  return intent ? "plan=" + intent.plan + "&interval=" + intent.interval : "";
}
