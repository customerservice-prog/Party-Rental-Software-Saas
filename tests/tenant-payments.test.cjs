const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Rental payments must never settle in Party Rental CRM's own Stripe account.
// No network and no Stripe credentials: the account reader is injected.
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
function load() {
  const filename = path.join(root, 'lib/tenantPayments.ts');
  const out = ts.transpileModule(read('lib/tenantPayments.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const m = { exports: {} };
  vm.runInThisContext('(function(require,module,exports){' + out + '\n})', { filename })((n) => n === './stripe' ? { stripe: {} } : n === './platformControl' ? { getPlatformSetting: async (_k, f) => f } : require(n), m, m.exports);
  return m.exports;
}
const pay = load();

test('only an onboarded connected account can take rental payments', async () => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_unit_only';
  assert.deepEqual(await pay.tenantPaymentAccount(null), { ok: false, reason: 'not_connected' });
  assert.deepEqual(await pay.tenantPaymentAccount('not-an-account'), { ok: false, reason: 'invalid_account' });
  assert.deepEqual(await pay.tenantPaymentAccount('acct_123', async () => ({ id: 'acct_123', charges_enabled: false })), { ok: false, reason: 'onboarding_incomplete' });
  assert.deepEqual(await pay.tenantPaymentAccount('acct_123', async () => { throw new Error('down'); }), { ok: false, reason: 'provider_unavailable' });
  assert.deepEqual(await pay.tenantPaymentAccount('acct_123', async () => ({ id: 'acct_999', charges_enabled: true })), { ok: false, reason: 'invalid_account' });
  assert.deepEqual(await pay.tenantPaymentAccount('acct_123', async () => ({ id: 'acct_123', charges_enabled: true })), { ok: true, accountId: 'acct_123' });
  delete process.env.STRIPE_SECRET_KEY;
  assert.deepEqual(await pay.tenantPaymentAccount('acct_123', async () => ({ id: 'acct_123', charges_enabled: true })), { ok: false, reason: 'provider_unavailable' });
});

test('every rental charge settles to the rental company and the fee is bounded', () => {
  assert.deepEqual(pay.tenantChargeData('acct_123', 10000, 3), { on_behalf_of: 'acct_123', transfer_data: { destination: 'acct_123' }, application_fee_amount: 300 });
  assert.deepEqual(pay.tenantChargeData('acct_123', 10000, 0), { on_behalf_of: 'acct_123', transfer_data: { destination: 'acct_123' } });
  assert.equal(pay.tenantChargeData('acct_123', 10000, 99).application_fee_amount, 1000, 'capped at 10%');
  assert.equal(pay.clampFeePercent('nonsense'), 3);
  assert.throws(() => pay.tenantChargeData('', 100, 3));
});

test('checkout and balance payments refuse before charging when the company cannot take cards', () => {
  const checkout = read('app/api/checkout/route.ts');
  assert.doesNotMatch(checkout, /stripeAccountId\?\{application_fee_amount/);
  assert.match(checkout, /paymentAccount=needsCard\?await tenantPaymentAccount\(organization\.stripeAccountId\):null/);
  assert.ok(checkout.indexOf('tenant_payments_not_ready') < checkout.indexOf('let order:any'), 'checked before the order is created');
  assert.match(checkout, /payment_intent_data:tenantChargeData\(/);
  const portal = read('app/api/portal/[token]/pay/route.ts');
  assert.doesNotMatch(portal, /stripeAccountId \? \{/);
  assert.match(portal, /const paymentAccount = await tenantPaymentAccount\(order\.organization\.stripeAccountId\);/);
  assert.match(portal, /payment_intent_data: tenantChargeData\(paymentAccount\.accountId/);
  for (const file of ['app/api/checkout/route.ts', 'app/api/portal/[token]/pay/route.ts']) assert.doesNotMatch(read(file), /transfer_data:\s*\{\s*destination:\s*(organization|order)/, file);
});

test('connected-account onboarding is owner-only, origin-checked and never started from a support view', () => {
  const route = read('app/api/stripe/connect/route.ts');
  assert.match(route, /requireOwnerSession\(organization\.id\)/);
  assert.match(route, /tenantMutationOriginAllowed\(request, organization\)/);
  assert.match(route, /session\.effectiveUserId/);
  assert.match(route, /capabilities: \{ card_payments: \{ requested: true \}, transfers: \{ requested: true \} \}/);
});
