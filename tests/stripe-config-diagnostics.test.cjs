const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Operators paste Stripe settings into the host. The health page must say
// exactly what is wrong with each one without echoing any part of it.
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const src = ts.transpileModule(read('lib/stripeMode.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const m = { exports: {} }; vm.runInThisContext('(function(module,exports){' + src + '\n})')(m, m.exports);
const s = m.exports;
// Built at runtime so no key-shaped literal lives in the repo.
const SECRET = ['sk', 'live', 'FixtureOnly0123456789'].join('_');

test('the secret key check names the problem and never repeats the key', () => {
  assert.deepEqual(s.describeStripeSecret(SECRET), { ok: true, text: 'Live secret key present · provider not checked' });
  assert.equal(s.describeStripeSecret('rk_test_abc').text, 'Test secret key present · provider not checked');
  assert.equal(s.describeStripeSecret(undefined).text, 'Credential absent');
  assert.match(s.describeStripeSecret(' ' + SECRET).text, /spaces or line breaks/);
  assert.match(s.describeStripeSecret(SECRET + '\n').text, /spaces or line breaks/);
  assert.match(s.describeStripeSecret('"' + SECRET + '"').text, /quotes/);
  assert.match(s.describeStripeSecret('pk_live_abc123').text, /publishable key \(pk_\)/);
  assert.match(s.describeStripeSecret('whsec_abc123').text, /webhook signing secret/);
  assert.match(s.describeStripeSecret('mk_something').text, /not a Stripe secret key/);
  for (const v of [' ' + SECRET, '"' + SECRET + '"', 'pk_live_abc123XYZ', 'whsec_abc123XYZ', 'garbage-value-123']) {
    const text = s.describeStripeSecret(v).text;
    assert.doesNotMatch(text, /FixtureOnly|abc123|garbage/, 'never echoes the value');
  }
});

test('the publishable key and webhook secrets are checked the same way', () => {
  assert.equal(s.describeStripePublishable('pk_live_abc', SECRET).text, 'Live publishable key present · matches the secret key');
  assert.match(s.describeStripePublishable('pk_test_abc', SECRET).text, /test but the secret key is live/);
  assert.match(s.describeStripePublishable(SECRET, 'pk_live_abc').text, /holds a secret key/);
  assert.match(s.describeStripePublishable(' pk_live_abc', SECRET).text, /spaces/);
  assert.equal(s.describeStripePublishable(undefined, SECRET).text, 'Absent');
  assert.equal(s.describeSigningSecret('X', 'whsec_abc123').ok, true);
  assert.match(s.describeSigningSecret('STRIPE_CONNECT_WEBHOOK_SECRET', 'sk_live_abc').text, /not a webhook signing secret/);
  assert.match(s.describeSigningSecret('X', '"whsec_abc"').text, /quotes/);
  assert.equal(s.describeSigningSecret('X', undefined).text, 'Signing secret absent');
  assert.equal(s.stripeKeyMode(' ' + SECRET), null, 'a malformed key is never used');
});

test('health and revenue pages use the checks', () => {
  const health = read('app/admin/health/page.tsx');
  for (const fn of ['describeStripeSecret()', 'describeStripePublishable()', 'describeSigningSecret("STRIPE_PLATFORM_WEBHOOK_SECRET"', 'describeSigningSecret("STRIPE_CONNECT_WEBHOOK_SECRET"']) assert.ok(health.includes(fn), fn);
  assert.match(read('app/api/admin/billing/activity/route.ts'), /problem: process\.env\.STRIPE_SECRET_KEY \? describeStripeSecret\(\)\.text : null/);
});
