const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Pricing -> Signup -> Billing checkout: the chosen plan survives the funnel,
// trials are never doubled and a company is never subscribed twice.
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const load = (f) => { const filename = path.join(root, f); const out = ts.transpileModule(read(f), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText; const m = { exports: {} }; vm.runInThisContext('(function(require,module,exports){' + out + '\n})', { filename })(require, m, m.exports); return m.exports; };
const intent = load('lib/planIntent.ts');
const trial = load('lib/billingTrial.ts');
const DAY = 86400000, now = Date.parse('2026-12-05T12:00:00Z');

test('only self-serve plans and known intervals are carried through signup', () => {
  assert.deepEqual(intent.parsePlanIntent('?plan=growth&interval=annual'), { plan: 'growth', interval: 'annual' });
  assert.deepEqual(intent.parsePlanIntent('?plan=PRO'), { plan: 'pro', interval: 'monthly' });
  assert.equal(intent.parsePlanIntent('?plan=enterprise&interval=annual'), null);
  assert.equal(intent.parsePlanIntent('?plan=<script>'), null);
  assert.equal(intent.parsePlanIntent(''), null);
  assert.equal(intent.planIntentQuery({ plan: 'starter', interval: 'monthly' }), 'plan=starter&interval=monthly');
});

test('a subscription started during the signup trial keeps its end date; no second trial', () => {
  assert.deepEqual(trial.subscriptionTrial(new Date(now + 10 * DAY), 14, now), { trial_end: Math.floor((now + 10 * DAY) / 1000) });
  assert.deepEqual(trial.subscriptionTrial(new Date(now + DAY), 14, now), { trial_end: Math.floor((now + 2 * DAY) / 1000) }, 'Stripe needs 48 hours');
  assert.deepEqual(trial.subscriptionTrial(new Date(now - DAY), 14, now), {}, 'trial already over: no new trial');
  assert.deepEqual(trial.subscriptionTrial(null, 14, now), { trial_period_days: 14 });
  assert.deepEqual(trial.subscriptionTrial(null, null, now), {});
});

test('pricing buttons carry the plan and interval to signup, login and billing', () => {
  assert.match(read('app/(marketing)/pricing/PricingCards.tsx'), /href=\{"\/signup\?plan="\+plan\.code\+"&interval="\+interval\}/);
  const signup = read('app/signup/page.tsx');
  assert.match(signup, /setIntent\(parsePlanIntent\(window\.location\.search\)\)/);
  assert.match(signup, /"&signup=success"\+\(intent\?"&"\+planIntentQuery\(intent\):""\)/);
  assert.match(signup, /No card is needed to start/);
  const login = read('app/login/page.tsx');
  assert.match(login, /intent\?"\/dashboard\/settings\/billing\?"\+planIntentQuery\(intent\)\+"&welcome=1":"\/dashboard\/launch"/);
});

test('checkout never creates a second subscription and uses the signup trial end', () => {
  const route = read('app/api/billing/checkout/route.ts');
  assert.match(route, /existingSubscription\?\.stripeSubId && LIVE_SUBSCRIPTION_STATES\.has\(existingSubscription\.status\)/);
  assert.match(route, /code: "use_billing_portal" \}, \{ status: 409 \}/);
  assert.match(route, /subscriptionTrial\(organization\.trialEndsAt, existingSubscription\?\.stripeSubId \? null : commercial\.trialDays\)/);
  assert.doesNotMatch(route, /trial_period_days: commercial\.trialDays/);
  assert.ok(route.indexOf('use_billing_portal') < route.indexOf('stripe.customers.create'), 'refused before any Stripe call');
});

test('billing page: trials can subscribe to their own plan; subscribers switch in the portal', () => {
  const page = read('app/dashboard/settings/billing/page.tsx');
  assert.match(page, /const isCurrent = subscribed && plan\.code === p\.code;/);
  assert.match(page, /onClick: \(\) => \(subscribed \? openBillingPortal\(\) : startCheckout\(p\.code\)\)/);
  assert.match(page, /"data-testid": "plan-intent"/);
  assert.match(read('app/api/billing/route.ts'), /linked: Boolean\(subscription\.stripeSubId\)/);
});
