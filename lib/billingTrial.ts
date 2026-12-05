const DAY = 86400000;

// The free trial starts at signup. A subscription started during it ends the
// trial on the same date (Stripe Checkout needs trial_end at least 48 hours
// away); after it there is no second trial. Companies with no signup trial
// on record get the plan's standard trial.
export function subscriptionTrial(trialEndsAt: Date | null | undefined, fallbackDays: number | null, now = Date.now()): { trial_end?: number; trial_period_days?: number } {
  if (trialEndsAt) {
    const end = trialEndsAt.getTime();
    if (end <= now) return {};
    return { trial_end: Math.floor(Math.max(end, now + 2 * DAY) / 1000) };
  }
  return fallbackDays && fallbackDays > 0 ? { trial_period_days: fallbackDays } : {};
}
