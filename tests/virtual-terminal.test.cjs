const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Card terminal and saved cards. Staff card payments are direct charges on the
// rental company's own merchant account, limited to the order's balance,
// never available from a platform support view, and recorded exactly once.
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
function load(file, mocks = {}) {
  const filename = path.join(root, file);
  const out = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const m = { exports: {} };
  const req = (n) => { if (n in mocks) return mocks[n]; if (n.startsWith('./')) { const f = path.join(path.dirname(file), n.slice(2) + '.ts'); if (fs.existsSync(path.join(root, f))) return load(f, mocks); } return require(n); };
  vm.runInThisContext('(function(require,module,exports){' + out + '\n})', { filename })(req, m, m.exports);
  return m.exports;
}
const mp = load('lib/merchantPayments.ts', { './platformControl': { getPlatformSetting: async (_k, f) => f } });
const pay = load('lib/tenantPayments.ts', { './stripe': { stripe: {} }, './prisma': { prisma: {} }, './merchantPayments': mp });
const vt = load('lib/virtualTerminal.ts', { './tenantPayments': pay });
const key = 'a1b2c3d4-e5f6-4711-8899-aabbccddeeff';

test('amounts are whole cents, at least $0.50 and never more than the balance due', () => {
  assert.equal(vt.balanceDueCents({ totalAmount: 450.1, amountPaid: 100.05 }), 35005);
  assert.equal(vt.balanceDueCents({ totalAmount: 100, amountPaid: 120 }), 0);
  const ok = vt.parseStaffCardRequest({ amount: 125.5, idempotencyKey: key }, 35005);
  assert.deepEqual(ok.request, { kind: 'virtual_terminal', amountCents: 12550, idempotencyKey: key, saveCard: false });
  assert.match(vt.parseStaffCardRequest({ amount: 0.49, idempotencyKey: key }, 35005).error, /at least \$0\.50/);
  assert.match(vt.parseStaffCardRequest({ amount: 350.06, idempotencyKey: key }, 35005).error, /balance due \(\$350\.05\)/);
  assert.match(vt.parseStaffCardRequest({ amount: 10.005, idempotencyKey: key }, 35005).error, /two decimals/);
  assert.match(vt.parseStaffCardRequest({ amount: '10', idempotencyKey: key }, 35005).error, /two decimals/);
  assert.match(vt.parseStaffCardRequest({ amount: 10, idempotencyKey: key }, 0).error, /no balance due/);
  assert.match(vt.parseStaffCardRequest({ amount: 10, idempotencyKey: 'short' }, 35005).error, /Refresh/);
});

test('a card is saved only with the customer\'s recorded authorization; saved cards are validated', () => {
  assert.match(vt.parseStaffCardRequest({ amount: 10, idempotencyKey: key, saveCard: true }, 5000).error, /authorized/);
  assert.equal(vt.parseStaffCardRequest({ amount: 10, idempotencyKey: key, saveCard: true, customerConsent: true }, 5000).request.saveCard, true);
  assert.equal(vt.parseStaffCardRequest({ amount: 10, idempotencyKey: key, saveCard: 'yes', customerConsent: true }, 5000).request.saveCard, false);
  assert.deepEqual(vt.parseStaffCardRequest({ amount: 10, idempotencyKey: key, paymentMethodId: 'pm_1AbCdEf' }, 5000).request, { kind: 'card_on_file', amountCents: 1000, idempotencyKey: key, paymentMethodId: 'pm_1AbCdEf' });
  assert.match(vt.parseStaffCardRequest({ amount: 10, idempotencyKey: key, paymentMethodId: 'card_123' }, 5000).error, /saved card/);
});

test('staff card payments are direct charges on the merchant account with only the accepted fee', () => {
  const account = { accountId: 'acct_merchant1', feeBasisPoints: 25, feeFixedCents: 0 };
  const ctx = { organizationId: 'org1', orderId: 'ord1', orderNumber: '1042', actorId: 'user1', stripeCustomerId: null };
  const terminal = vt.staffCardIntent(account, { kind: 'virtual_terminal', amountCents: 40000, idempotencyKey: key, saveCard: false }, ctx);
  assert.equal(terminal.requestOptions.stripeAccount, 'acct_merchant1');
  assert.equal(terminal.requestOptions.idempotencyKey, 'prcrm-card-org1-' + key, 'retries never double charge, keys are scoped to the tenant');
  assert.equal(terminal.params.application_fee_amount, 100);
  assert.deepEqual(terminal.params.payment_method_types, ['card']);
  assert.equal(terminal.params.metadata.organizationId, 'org1'); assert.equal(terminal.params.metadata.orderId, 'ord1'); assert.equal(terminal.params.metadata.paymentKind, 'virtual_terminal');
  for (const field of ['transfer_data', 'on_behalf_of', 'confirm', 'off_session', 'setup_future_usage', 'customer']) assert.equal(terminal.params[field], undefined, field);
  assert.throws(() => vt.staffCardIntent(account, { kind: 'virtual_terminal', amountCents: 100, idempotencyKey: key, saveCard: true }, ctx), /payment profile/);
  const saving = vt.staffCardIntent(account, { kind: 'virtual_terminal', amountCents: 100, idempotencyKey: key, saveCard: true }, { ...ctx, stripeCustomerId: 'cus_1' });
  assert.equal(saving.params.setup_future_usage, 'off_session'); assert.equal(saving.params.customer, 'cus_1');
  const onFile = vt.staffCardIntent(account, { kind: 'card_on_file', amountCents: 2500, idempotencyKey: key, paymentMethodId: 'pm_1AbCdEf' }, { ...ctx, stripeCustomerId: 'cus_1' });
  assert.deepEqual([onFile.params.customer, onFile.params.payment_method, onFile.params.off_session, onFile.params.confirm], ['cus_1', 'pm_1AbCdEf', true, true]);
  assert.equal(onFile.params.metadata.paymentKind, 'card_on_file');
  const noFee = vt.staffCardIntent({ ...account, feeBasisPoints: 0 }, { kind: 'virtual_terminal', amountCents: 100, idempotencyKey: key, saveCard: false }, ctx);
  assert.equal(noFee.params.application_fee_amount, undefined);
});

test('only this tenant\'s staff card payment for this order is ever recorded', () => {
  const pi = (m) => ({ metadata: { organizationId: 'org1', orderId: 'ord1', paymentKind: 'virtual_terminal', ...m } });
  assert.equal(vt.intentBelongsTo(pi(), 'org1', 'ord1'), true);
  assert.equal(vt.intentBelongsTo(pi({ organizationId: 'org2' }), 'org1', 'ord1'), false);
  assert.equal(vt.intentBelongsTo(pi({ orderId: 'ord2' }), 'org1', 'ord1'), false);
  assert.equal(vt.intentBelongsTo(pi({ paymentKind: 'booking_deposit' }), 'org1', 'ord1'), false);
  assert.equal(vt.cardErrorMessage({ type: 'StripeCardError', code: 'card_declined', decline_code: 'insufficient_funds' }), 'The card was declined for insufficient funds.');
  assert.match(vt.cardErrorMessage({ type: 'StripeCardError', code: 'authentication_required' }), /customer present/);
  assert.equal(vt.cardErrorMessage(new Error('network')), null);
  assert.deepEqual(vt.cardSummary({ id: 'pm_1', card: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2030 } }), { id: 'pm_1', brand: 'visa', last4: '4242', expMonth: 12, expYear: 2030 });
});

function fakeDb() {
  const db = { charges: new Map(), payments: [], orders: new Map([['ord1', { id: 'ord1', organizationId: 'org1', status: 'pending', totalAmount: 500, amountPaid: 100 }]]), audits: [] };
  const tx = {
    $executeRawUnsafe: async () => 0,
    merchantCharge: { findUnique: async ({ where }) => db.charges.get(where.id) || null, create: async ({ data }) => { db.charges.set(data.id, data); return data; } },
    payment: { findFirst: async ({ where }) => db.payments.find((p) => p.organizationId === where.organizationId && p.externalReference === where.externalReference) || null, create: async ({ data }) => { db.payments.push(data); return data; } },
    order: { findFirst: async ({ where }) => { const o = db.orders.get(where.id); return o && o.organizationId === where.organizationId ? { ...o } : null; }, update: async ({ where, data }) => { Object.assign(db.orders.get(where.id), data); } },
    auditLog: { create: async ({ data }) => { db.audits.push(data); } },
  };
  db.prisma = { $transaction: async (fn) => fn(tx) };
  return db;
}

test('a staff card payment is recorded once, whether the webhook or the confirm call arrives first', async () => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_unit_only';
  const db = fakeDb();
  const hook = load('lib/paymentsWebhook.ts', { './prisma': { prisma: db.prisma }, './merchantPayments': mp, './virtualTerminal': vt });
  const merchant = { id: 'm1', organizationId: 'org1', stripeAccountId: 'acct_merchant1', pausedAt: null };
  const intent = { id: 'pi_123abc', object: 'payment_intent', status: 'succeeded', amount_received: 15000, application_fee_amount: 38, currency: 'usd', metadata: { organizationId: 'org1', orderId: 'ord1', paymentKind: 'virtual_terminal', chargedBy: 'user1' } };
  await hook.handleMerchantEvent({ type: 'payment_intent.succeeded', livemode: false, data: { object: intent } }, merchant);
  await hook.recordIntentPayment('org1', 'acct_merchant1', intent, false);
  assert.equal(db.payments.length, 1); assert.equal(db.payments[0].externalReference, 'stripe:payment_intent:pi_123abc'); assert.equal(db.payments[0].amount, 150);
  assert.equal(db.orders.get('ord1').amountPaid, 250); assert.equal(db.orders.get('ord1').status, 'confirmed');
  assert.equal(db.charges.get('pi_123abc').applicationFeeCents, 38); assert.equal(db.charges.get('pi_123abc').stripeAccountId, 'acct_merchant1');
  // Checkout payments are recorded from their session events, never again here.
  await hook.handleMerchantEvent({ type: 'payment_intent.succeeded', livemode: false, data: { object: { ...intent, id: 'pi_checkout', metadata: { ...intent.metadata, paymentKind: 'booking_deposit' } } } }, merchant);
  assert.equal(db.payments.length, 1);
  // Unfinished payments and another tenant's payments are never recorded.
  await hook.recordIntentPayment('org1', 'acct_merchant1', { ...intent, id: 'pi_open', status: 'requires_payment_method' }, false);
  await hook.recordIntentPayment('org1', 'acct_merchant1', { ...intent, id: 'pi_other', metadata: { ...intent.metadata, organizationId: 'org2' } }, false);
  assert.equal(db.payments.length, 1);
  await assert.rejects(hook.handleMerchantEvent({ type: 'payment_intent.succeeded', livemode: false, data: { object: { ...intent, id: 'pi_x', metadata: { ...intent.metadata, organizationId: 'org2' } } } }, merchant), (e) => e.code === 'tenant_mismatch');
  delete process.env.STRIPE_SECRET_KEY;
});

test('card APIs need payments.charge, refuse support views and foreign origins, and are rate limited', () => {
  const auth = read('lib/staffCardPayments.ts');
  assert.match(auth, /requirePermission\(organization\.id, "payments\.charge"\)/);
  assert.match(auth, /if \(user\.effectiveUserId\) return \{ response/);
  assert.match(auth, /tenantMutationOriginAllowed\(request, organization\)/);
  assert.match(auth, /CARD_ATTEMPTS_PER_HOUR\.organization/); assert.match(auth, /CARD_ATTEMPTS_PER_HOUR\.user/); assert.match(auth, /pg_advisory_xact_lock/);
  assert.match(auth, /owner === stripeCustomerId/);
  for (const f of ['app/api/orders/[id]/card-payment/route.ts', 'app/api/orders/[id]/card-payment/confirm/route.ts', 'app/api/orders/[id]/saved-cards/route.ts']) {
    const src = read(f);
    for (const handler of src.match(/export async function (POST|DELETE)[\s\S]*?\n\}/g) || []) assert.match(handler, /await staffCardActor\(request\)/, f);
    assert.doesNotMatch(src, /transfer_data|on_behalf_of|card_number|cardNumber|\bcvc\b/i, f);
  }
  const create = read('app/api/orders/[id]/card-payment/route.ts');
  assert.match(create, /requirePermission\(organization\.id, "orders\.view"\)/);
  assert.ok(create.indexOf('claimCardAttempt(') < create.indexOf('stripe.paymentIntents.create('), 'attempts are limited before Stripe is called');
  assert.ok(create.indexOf('savedCardOwned(') < create.indexOf('stripe.paymentIntents.create('), 'saved cards are checked before charging');
  assert.match(create, /if \(!paymentsPlatformReady\(\)\) return NextResponse\.json\(\{ ready: false, reason: "platform_not_ready"/);
  const confirm = read('app/api/orders/[id]/card-payment/confirm/route.ts');
  assert.match(confirm, /intentBelongsTo\(intent, organization\.id, order\.id\)/);
  assert.match(confirm, /\{ stripeAccount: account\.accountId \}/);
});

test('saved-card profiles are tenant data, the permission is opt-in, and processed payments are refund-only', () => {
  assert.match(read('prisma/schema.prisma'), /model MerchantCustomer \{[\s\S]*@@unique\(\[organizationId, customerId, stripeAccountId\]\)/);
  assert.match(read('scripts/ensure-payments-schema.cjs'), /CREATE TABLE IF NOT EXISTS "MerchantCustomer"/);
  assert.match(read('lib/tenantErasure.cjs'), /'MerchantCustomer'/);
  assert.match(read('lib/permissions.ts'), /code: "payments\.charge"/);
  for (const f of ['app/api/signup/route.ts', 'app/api/admin/organizations/route.ts']) assert.doesNotMatch(read(f), /payments\.charge/, f + ' grants card charging only when the owner chooses');
  const payments = read('app/api/orders/[id]/payments/route.ts');
  assert.match(payments, /payment\.externalReference\?\.startsWith\("stripe:"\)\) throw new Error\("PROCESSOR_PAYMENT"\)/);
  const ui = read('app/dashboard/orders/[id]/CardTerminal.tsx');
  assert.match(ui, /<PaymentElement/); assert.match(ui, /loadStripe\(pk, \{ stripeAccount: merchantAccount \}\)/);
  assert.match(ui, /s\.reason === "platform_not_ready"\) return null/);
  assert.match(read('app/dashboard/orders/[id]/OrderPayments.tsx'), /processed\(p\) \?/);
});
