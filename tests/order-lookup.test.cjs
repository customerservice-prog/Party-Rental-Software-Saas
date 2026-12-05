const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Support repair tool: "what happened with this order?". Pure rules with the
// real automation-eligibility rule; no database, no production data.
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const engine = require(path.join(root, 'lib/automationEngine.cjs'));
function load(file) {
  const filename = path.join(root, file);
  const output = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const mod = { exports: {} };
  vm.runInThisContext('(function(require,module,exports){' + output + '\n})', { filename })((n) => n === './automationEngine.cjs' ? engine : n === './prisma' ? { prisma: {} } : require(n), mod, mod.exports);
  return mod.exports;
}
const lib = load('lib/orderLookup.ts');
const now = new Date('2026-12-05T15:00:00Z');
const D = (s) => new Date(s);
const facts = (over = {}) => ({
  org: { status: 'active', autoConfirmationEnabled: true, autoReminderEnabled: true, autoBalanceReminderEnabled: true, reminderDaysBefore: 3, balanceReminderDaysBefore: 3, emailReady: true, smsReady: false, ...(over.org || {}) },
  order: { orderNumber: 'ORD-TEST1', status: 'confirmed', source: 'online', createdAt: D('2026-12-01T10:00:00Z'), eventDate: D('2026-12-20T00:00:00Z'), eventEndDate: null, deliveryType: 'delivery', subtotal: 100, deliveryFee: 25, taxAmount: 10, totalAmount: 135, amountPaid: 135, confirmationSentAt: D('2026-12-01T10:05:00Z'), reminderSentAt: null, balanceReminderSentAt: null, ...(over.order || {}) },
  itemsTotal: 100, addonsTotal: 0, lineCount: 1,
  payments: [{ amount: 135, type: 'payment', method: 'card', createdAt: D('2026-12-01T10:01:00Z') }],
  contractSignedAt: D('2026-12-01T10:00:30Z'), hasContract: true,
  customer: { emailValid: true, emailMasked: 'j•••@example.test', phoneMasked: '•••-•••-0100' },
  deliveries: [], messages: [], eligibleNow: { booking_confirmation: false, event_reminder: false, balance_due: false }, now,
  ...Object.fromEntries(Object.entries(over).filter(([k]) => !['org', 'order'].includes(k))),
});
const by = (steps) => Object.fromEntries(steps.map((s) => [s.key, s]));

test('a healthy paid order reports no problems and explains when reminders will send', () => {
  const s = by(lib.explainOrder(facts()));
  assert.ok(Object.values(s).every((x) => x.state !== 'problem' && x.state !== 'warning'), JSON.stringify(s));
  assert.match(s.booking_confirmation.detail, /^Sent 2026-12-01 10:05 UTC \(email on file: j•••@example\.test\)/);
  assert.match(s.event_reminder.detail, /Not due yet: sends 3 day\(s\) before the event \(event is in 15 days\)/);
  assert.match(s.balance_due.detail, /paid in full/);
  assert.match(s.total.detail, /Rentals \$100\.00 \+ delivery \$25\.00 \+ tax \$10\.00 = \$135\.00\./);
});

test('missing confirmations name the real cause', () => {
  const off = by(lib.explainOrder(facts({ org: { autoConfirmationEnabled: false }, order: { confirmationSentAt: null } })));
  assert.equal(off.booking_confirmation.state, 'info'); assert.match(off.booking_confirmation.detail, /Turned off/);
  const failed = by(lib.explainOrder(facts({ order: { confirmationSentAt: null }, deliveries: [{ kind: 'booking_confirmation', channel: 'email', state: 'failed', errorCode: 'invalid_recipient', attemptedAt: now }] })));
  assert.equal(failed.booking_confirmation.state, 'problem'); assert.match(failed.booking_confirmation.detail, /email: invalid_recipient/);
  const queued = by(lib.explainOrder(facts({ org: { emailReady: false }, order: { confirmationSentAt: null }, messages: [{ channel: 'email', automationType: 'booking_confirmation', status: 'queued', providerError: null, createdAt: now, to: 'j•••@example.test' }] })));
  assert.equal(queued.email_provider.state, 'problem'); assert.match(queued.email_provider.detail, /never delivered because no email provider is connected/);
  const pendingOrder = by(lib.explainOrder(facts({ order: { status: 'pending', confirmationSentAt: null, amountPaid: 0 }, payments: [] })));
  assert.equal(pendingOrder.status.state, 'warning'); assert.match(pendingOrder.status.detail, /never paid/);
  assert.match(pendingOrder.booking_confirmation.detail, /Only confirmed or active orders/);
});

test('money checks catch totals, lines and payments that do not add up', () => {
  const discount = by(lib.explainOrder(facts({ order: { totalAmount: 125, amountPaid: 125 }, payments: [{ amount: 125, type: 'payment', method: 'card', createdAt: now }] })));
  assert.equal(discount.total.state, 'info'); assert.match(discount.total.detail, /− discount \$10\.00 = \$125\.00/);
  const inflated = by(lib.explainOrder(facts({ order: { totalAmount: 150, amountPaid: 150 }, payments: [{ amount: 150, type: 'payment', method: 'card', createdAt: now }] })));
  assert.equal(inflated.total.state, 'warning'); assert.ok(inflated.total.fix);
  const lines = by(lib.explainOrder(facts({ itemsTotal: 120 })));
  assert.equal(lines.lines.state, 'warning'); assert.match(lines.lines.detail, /add up to \$120\.00 but the saved subtotal is \$100\.00/);
  const pay = by(lib.explainOrder(facts({ payments: [{ amount: 100, type: 'deposit', method: 'card', createdAt: now }] })));
  assert.equal(pay.payments.state, 'warning'); assert.match(pay.payments.detail, /add up to \$100\.00 but the order shows \$135\.00 paid/);
  const over = by(lib.explainOrder(facts({ order: { amountPaid: 270 }, payments: [{ amount: 135, type: 'p', method: 'card', createdAt: now }, { amount: 135, type: 'p', method: 'card', createdAt: now }] })));
  assert.equal(over.balance.state, 'warning'); assert.match(over.balance.detail, /Overpaid by \$135\.00/); assert.match(over.balance.fix, /duplicate payment before refunding/);
});

test('eligibility comes from the automation engine itself', () => {
  assert.equal(engine.eligible({ status: 'confirmed', eventDate: D('2026-12-06T00:00:00Z'), totalAmount: 100, amountPaid: 0 }, { status: 'active', autoReminderEnabled: true, reminderDaysBefore: 3 }, 'event_reminder', now), true);
  assert.match(read('lib/orderLookup.ts'), /import \{ eligible \} from "\.\/automationEngine\.cjs"/);
});

test('contact details are masked, including inside provider errors', () => {
  assert.equal(lib.maskEmail('jane.doe@example.test'), 'j•••@example.test');
  assert.equal(lib.maskPhone('(315) 555-0100'), '•••-•••-0100');
  assert.equal(lib.maskEmailsIn('Invalid recipient jane.doe@example.test (bounced)'), 'Invalid recipient j•••@example.test (bounced)');
});

test('the lookup is support-only, read-only, audited, and never returns bodies or payment references', () => {
  const route = read('app/api/admin/organizations/[id]/diagnostics/order/route.ts');
  assert.match(route, /requirePlatformAdmin\("support"\)/); assert.doesNotMatch(route, /export async function (POST|PATCH|PUT|DELETE)/);
  assert.match(route, /platform\.tenant\.diagnostics_order_check/);
  assert.doesNotMatch(route, /externalReference|body:|toAddress|stripeSessionId/);
  const msgSelect = read('lib/orderLookup.ts').match(/sentMessage\.findMany\(\{[^]*?select: \{([^}]*)\}/)[1];
  assert.doesNotMatch(msgSelect, /\bbody\b|subject/);
  const paySelect = read('lib/orderLookup.ts').match(/payments: \{ select: \{([^}]*)\}/)[1];
  assert.doesNotMatch(paySelect, /externalReference|note|recordedBy/);
});
