const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Admin subscription billing activity is computed only from Stripe records.
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const filename = path.join(root, 'lib/billingActivity.ts');
const out = ts.transpileModule(read('lib/billingActivity.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const m = { exports: {} }; vm.runInThisContext('(function(require,module,exports){' + out + '\n})', { filename })(require, m, m.exports);
const { summarizeActivity } = m.exports;
const now = Date.parse('2026-12-05T12:00:00Z'), s = Math.floor(now / 1000), D = 86400;
const sub = (o) => ({ id: 'sub_' + Math.random(), status: 'active', customer: 'cus_a', trial_end: null, current_period_end: s + 20 * D, cancel_at_period_end: false, canceled_at: null, metadata: {}, livemode: true, ...o });

test('payments, invoices, refunds and payouts are summarized from Stripe objects', () => {
  const r = summarizeActivity({ now,
    charges: [{ id: 'ch1', amount: 9900, amount_refunded: 0, status: 'succeeded', paid: true, created: s - D, customer: 'cus_a', failure_message: null, livemode: true }, { id: 'ch2', amount: 4900, amount_refunded: 0, status: 'failed', paid: false, created: s - 2 * D, customer: 'cus_b', failure_message: 'Your card was declined.', livemode: true }, { id: 'old', amount: 1, amount_refunded: 0, status: 'succeeded', paid: true, created: s - 40 * D, customer: 'cus_a', failure_message: null, livemode: true }],
    invoices: [{ id: 'in1', status: 'open', amount_due: 4900, amount_paid: 0, amount_remaining: 4900, customer: 'cus_b', due_date: s - D, created: s - 3 * D, attempt_count: 2, next_payment_attempt: s + D, number: 'A-1', livemode: true }, { id: 'in2', status: 'open', amount_due: 0, amount_paid: 0, amount_remaining: 0, customer: 'cus_c', due_date: null, created: s, attempt_count: 0, next_payment_attempt: null, number: null, livemode: true }],
    subscriptions: [], refunds: [{ id: 're1', amount: 900, status: 'succeeded', created: s - D, reason: null }, { id: 're2', amount: 500, status: 'failed', created: s - D, reason: null }],
    payouts: [{ id: 'po1', amount: 5000, status: 'paid', arrival_date: s, failure_code: null, created: s }] });
  assert.deepEqual([r.payments.succeededCount, r.payments.succeededCents, r.payments.failedCount, r.payments.failedCents], [1, 9900, 1, 4900]);
  assert.equal(r.payments.failures[0].message, 'Your card was declined.');
  assert.deepEqual([r.invoices.openCount, r.invoices.outstandingCents, r.invoices.overdue, r.invoices.retrying], [1, 4900, 1, 1]);
  assert.deepEqual([r.refunds.count, r.refunds.cents], [1, 900]);
  assert.equal(r.payouts[0].amountCents, 5000);
});

test('trials ending, renewals and cancellations use subscription dates', () => {
  const r = summarizeActivity({ now, charges: [], invoices: [], refunds: [], payouts: [], subscriptions: [
    sub({ id: 't1', status: 'trialing', trial_end: s + 3 * D }), sub({ id: 't2', status: 'trialing', trial_end: s + 30 * D }),
    sub({ id: 'r1', current_period_end: s + 2 * D }), sub({ id: 'r2', current_period_end: s + 2 * D, cancel_at_period_end: true }),
    sub({ id: 'c1', status: 'canceled', canceled_at: s - 5 * D }), sub({ id: 'c2', status: 'canceled', canceled_at: s - 50 * D }) ] });
  assert.deepEqual(r.trialsEnding.map((x) => x.id), ['t1']);
  assert.deepEqual(r.renewals.map((x) => x.id), ['r1']);
  assert.deepEqual(r.cancellations.scheduled.map((x) => x.id), ['r2']);
  assert.deepEqual(r.cancellations.last30.map((x) => x.id), ['c1']);
  assert.equal(r.statusCounts.canceled, 2);
});

test('the activity API is billing-only, read-only and returns no card or email data', () => {
  const route = read('app/api/admin/billing/activity/route.ts');
  assert.match(route, /requirePlatformAdmin\("billing"\)/);
  assert.doesNotMatch(route, /export async function (POST|PATCH|PUT|DELETE)/);
  const code = route.replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(code, /email|payment_method|last4|billing_details/);
  assert.match(read('app/admin/revenue/page.tsx'), /<BillingActivity\/>/);
});
