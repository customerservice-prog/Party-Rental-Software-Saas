const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Party Rental CRM Payments. Rental money must only ever settle on the rental
// company's own merchant account; the platform only earns its accepted fee.
// No network, no Stripe credentials: providers and data are injected.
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
let setting = null;
const mp = load('lib/merchantPayments.ts', { './platformControl': { getPlatformSetting: async (_k, f) => setting ?? f } });
const pay = load('lib/tenantPayments.ts', { './stripe': { stripe: {} }, './prisma': { prisma: {} }, './merchantPayments': mp });
const merchant = (over = {}) => async () => ({ stripeAccountId: 'acct_123', pausedAt: null, feeBasisPoints: 25, feeFixedCents: 0, termsAcceptedAt: new Date(), ...over });

test('only an approved, verified, un-paused merchant account can take rental payments', async () => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_unit_only';
  const ok = async () => ({ id: 'acct_123', charges_enabled: true });
  assert.deepEqual(await pay.tenantPaymentAccount('org', { merchant: async () => null, read: ok }), { ok: false, reason: 'not_connected' });
  assert.deepEqual(await pay.tenantPaymentAccount('org', { merchant: merchant({ stripeAccountId: 'bad' }), read: ok }), { ok: false, reason: 'invalid_account' });
  assert.deepEqual(await pay.tenantPaymentAccount('org', { merchant: merchant({ pausedAt: new Date() }), read: ok }), { ok: false, reason: 'paused' });
  assert.deepEqual(await pay.tenantPaymentAccount('org', { merchant: merchant({ termsAcceptedAt: null }), read: ok }), { ok: false, reason: 'fee_not_accepted' });
  assert.deepEqual(await pay.tenantPaymentAccount('org', { merchant: merchant(), read: async () => ({ id: 'acct_123', charges_enabled: false }) }), { ok: false, reason: 'onboarding_incomplete' });
  assert.deepEqual(await pay.tenantPaymentAccount('org', { merchant: merchant(), read: async () => { throw new Error('down'); } }), { ok: false, reason: 'provider_unavailable' });
  assert.deepEqual(await pay.tenantPaymentAccount('org', { merchant: merchant(), read: async () => ({ id: 'acct_999', charges_enabled: true }) }), { ok: false, reason: 'invalid_account' });
  assert.deepEqual(await pay.tenantPaymentAccount('org', { merchant: merchant(), read: ok }), { ok: true, accountId: 'acct_123', feeBasisPoints: 25, feeFixedCents: 0 });
  delete process.env.STRIPE_SECRET_KEY;
  assert.deepEqual(await pay.tenantPaymentAccount('org', { merchant: merchant(), read: ok }), { ok: false, reason: 'provider_unavailable' });
});

test('charges are direct charges on the merchant account with the accepted fee only', () => {
  const c = pay.tenantDirectCharge({ accountId: 'acct_123', feeBasisPoints: 25, feeFixedCents: 0 }, 50000, { orderId: 'o1' });
  assert.deepEqual(c.requestOptions, { stripeAccount: 'acct_123' });
  assert.equal(c.applicationFeeCents, 125);
  assert.deepEqual(c.paymentIntentData, { application_fee_amount: 125, metadata: { orderId: 'o1', applicationFeeCents: '125' } });
  assert.equal(pay.tenantDirectCharge({ accountId: 'acct_123', feeBasisPoints: 0, feeFixedCents: 0 }, 50000, {}).paymentIntentData.application_fee_amount, undefined);
  assert.throws(() => pay.tenantDirectCharge({ accountId: '', feeBasisPoints: 25, feeFixedCents: 0 }, 100, {}));
  assert.equal(mp.applicationFeeCents(50, 300, 100), 50, 'never more than the charge');
  assert.equal(mp.applicationFeeCents(10000, 25, 30), 55);
});

test('merchant accounts have no Stripe dashboard, Stripe-run verification and Stripe-owned losses', () => {
  const params = mp.merchantAccountCreateParams({ id: 'org1', name: 'Acme Rentals', contactEmail: 'owner@example.test' }, { legalName: 'Acme LLC', businessType: 'company', website: null, monthlyVolumeCents: 1, averageTicketCents: 1, maxTicketCents: 1, onlinePercent: 50, seasonal: false }, 'https://www.partyrentalcrm.com/t/acme');
  assert.deepEqual(params.controller, { stripe_dashboard: { type: 'none' }, requirement_collection: 'stripe', losses: { payments: 'stripe' }, fees: { payer: 'account' } });
  assert.deepEqual(params.capabilities, { card_payments: { requested: true }, transfers: { requested: true } });
  assert.equal(params.type, undefined); assert.equal(params.business_profile.mcc, '7394'); assert.equal(params.metadata.organizationId, 'org1');
  assert.equal(params.business_profile.url, 'https://www.partyrentalcrm.com/t/acme');
});

test('the fee must be explicitly approved, bounded and disclosed', async () => {
  setting = null; assert.equal(await mp.approvedFeeSchedule(), null);
  setting = { basisPoints: 25, fixedCents: 0, approvedBy: 'admin', approvedAt: '2026-12-05T00:00:00Z', version: 1 }; assert.equal((await mp.approvedFeeSchedule()).basisPoints, 25);
  setting = { ...setting, basisPoints: 301 }; assert.equal(await mp.approvedFeeSchedule(), null);
  setting = { ...setting, basisPoints: 25, approvedBy: '' }; assert.equal(await mp.approvedFeeSchedule(), null);
  assert.equal(mp.describeFee(25, 0), '0.25%'); assert.equal(mp.describeFee(50, 10), '0.5% + 10¢');
});

test('merchant status comes from Stripe account state, never from the tenant', () => {
  assert.equal(mp.deriveMerchantStatus(null, false), 'not_started');
  assert.equal(mp.deriveMerchantStatus({ charges_enabled: true, requirements: { past_due: [] } }, false), 'active');
  assert.equal(mp.deriveMerchantStatus({ charges_enabled: true, requirements: { past_due: ['external_account'] } }, false), 'restricted');
  assert.equal(mp.deriveMerchantStatus({ charges_enabled: false, details_submitted: false }, false), 'verification');
  assert.equal(mp.deriveMerchantStatus({ charges_enabled: false, details_submitted: true, requirements: { pending_verification: ['company.tax_id'] } }, false), 'review');
  assert.equal(mp.deriveMerchantStatus({ charges_enabled: false, details_submitted: true, requirements: { disabled_reason: 'rejected.fraud' } }, false), 'rejected');
  assert.equal(mp.deriveMerchantStatus({ charges_enabled: true }, true), 'paused');
  assert.deepEqual(mp.accountSessionComponents('paused'), {});
  assert.equal(mp.accountSessionComponents('active').payments.features.refund_management, true);
});

test('processing profile accepts only sane, non-sensitive answers', () => {
  const good = { legalName: 'Acme LLC', businessType: 'company', website: 'https://acme.example', monthlyVolume: 20000, averageTicket: 450, maxTicket: 3000, onlinePercent: 60, seasonal: true };
  assert.equal(mp.parseProcessingProfile(good).profile.monthlyVolumeCents, 2000000);
  assert.match(mp.parseProcessingProfile({ ...good, maxTicket: 10 }).error, /largest sale/);
  assert.match(mp.parseProcessingProfile({ ...good, website: 'acme' }).error, /https/);
  assert.match(mp.parseProcessingProfile({ ...good, businessType: 'llc' }).error, /business type/);
  assert.equal(mp.parseProcessingProfile({ ...good, ssn: '000-00-0000' }).profile.ssn, undefined);
});

test('keys never mix live and test, and payments open only when fully configured', () => {
  process.env.STRIPE_SECRET_KEY = 'sk_live_x'; process.env.STRIPE_PUBLISHABLE_KEY = 'pk_test_abc'; assert.equal(mp.publishableKey(), null);
  process.env.STRIPE_PUBLISHABLE_KEY = 'pk_live_abc'; assert.equal(mp.publishableKey(), 'pk_live_abc'); assert.equal(mp.paymentsPlatformReady(), false);
  process.env.STRIPE_CONNECT_WEBHOOK_SECRET = 'whsec_x'; assert.equal(mp.paymentsPlatformReady(), true);
  for (const k of ['STRIPE_SECRET_KEY', 'STRIPE_PUBLISHABLE_KEY', 'STRIPE_CONNECT_WEBHOOK_SECRET']) delete process.env[k];
});

test('checkout and balance payments run on the merchant account and refuse before charging otherwise', () => {
  const checkout = read('app/api/checkout/route.ts');
  assert.match(checkout, /paymentAccount=needsCard\?await tenantPaymentAccount\(organization\.id\):null/);
  assert.ok(checkout.indexOf('tenant_payments_not_ready') < checkout.indexOf('let order:any'), 'checked before the order is created');
  assert.match(checkout, /payment_intent_data:charge\.paymentIntentData/);
  assert.match(checkout, /\},charge\.requestOptions\);/);
  const portal = read('app/api/portal/[token]/pay/route.ts');
  assert.match(portal, /tenantPaymentAccount\(order\.organizationId\)/);
  assert.match(portal, /\}, charge\.requestOptions\);/);
  for (const file of ['app/api/checkout/route.ts', 'app/api/portal/[token]/pay/route.ts']) assert.doesNotMatch(read(file), /transfer_data|on_behalf_of/, file);
  assert.equal(fs.existsSync(path.join(root, 'app/api/stripe/connect/route.ts')), false, 'merchants never connect their own Stripe account');
});

test('tenant payments APIs are owner-only; support views and other origins cannot act as the merchant', () => {
  const auth = read('lib/merchantAuth.ts');
  assert.match(auth, /requireOwnerSession\(organization\.id\)/); assert.match(auth, /session\.effectiveUserId/); assert.match(auth, /tenantMutationOriginAllowed\(request, organization\)/);
  for (const f of ['app/api/payments/application/route.ts', 'app/api/payments/account-session/route.ts']) assert.match(read(f), /merchantOwner\(request, \{ write: true \}\)/, f);
  const app = read('app/api/payments/application/route.ts');
  assert.match(app, /body\.feeVersion !== schedule\.version/); assert.match(app, /idempotencyKey: "prcrm-merchant-" \+ org\.id/);
  assert.doesNotMatch(app, /ssn|routing|account_number|tax_id/i, 'sensitive data is collected by Stripe only');
  const page = read('app/dashboard/payments/page.tsx'); assert.match(page, /viewer\.role !== "owner"/);
});

test('merchant webhook events only touch the tenant that owns the account', () => {
  const hook = read('lib/paymentsWebhook.ts');
  assert.match(hook, /findUnique\(\{ where: \{ stripeAccountId: accountId \} \}\)/);
  assert.match(hook, /session\.metadata\?\.organizationId !== merchant\.organizationId\) throw new PaymentsEventError\("tenant_mismatch"\)/);
  assert.match(hook, /event\.livemode !== \(mode === "live"\)/);
  assert.match(hook, /skipDuplicates: true/);
  const route = read('app/api/webhooks/stripe-connect/route.ts');
  assert.match(route, /STRIPE_CONNECT_WEBHOOK_SECRET/); assert.match(route, /constructEvent\(await request\.text\(\), signature, secret\)/);
});

test('Merchant Services requires billing access; approving the fee requires a platform administrator', () => {
  const api = read('app/api/admin/payments/route.ts');
  assert.match(api, /requirePlatformAdmin\("billing"\)/); assert.match(api, /isAdminRequestOriginAllowed\(request\)/);
  assert.match(api, /platformAllows\(role, "platform"\)/); assert.match(api, /body\.confirm !== "APPROVE"/);
  assert.match(api, /platform\.payments\.fee_approved/); assert.match(api, /platform\.payments\.merchant_paused/);
  assert.match(read('app/admin/payments/layout.tsx'), /requirePlatformAdmin\('billing'\)/);
  assert.match(read('lib/adminNavigationAccess.ts'), /payments:'billing'/);
  for (const t of ['MerchantAccount', 'MerchantCharge', 'MerchantDispute', 'PaymentsWebhookReceipt']) assert.match(read('lib/tenantErasure.cjs'), new RegExp("'" + t + "'"), t);
  assert.match(read('scripts/prepare-production.cjs'), /ensure-payments-schema\.cjs/);
});
