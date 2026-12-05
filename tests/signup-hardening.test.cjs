const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Public signup must not let a tenant pose as the platform, create invalid
// DNS names, or be used to mass-create accounts.
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const src = (f) => { const filename = path.join(root, f); const out = ts.transpileModule(read(f), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText; const m = { exports: {} }; vm.runInThisContext('(function(require,module,exports){' + out + '\n})', { filename })(require, m, m.exports); return m.exports; };
const { tenantSlugProblem, RESERVED_TENANT_SLUGS } = src('lib/tenantSlug.ts');

test('platform-looking subdomains are reserved', () => {
  for (const slug of ['www', 'admin', 'api', 'billing', 'login', 'support', 'help', 'status', 'mail', 'partyrentalcrm', 'secure', 'checkout']) assert.match(tenantSlugProblem(slug), /reserved/, slug);
  assert.ok(RESERVED_TENANT_SLUGS.size > 50);
});

test('subdomains must be valid DNS labels of a sensible length', () => {
  for (const slug of ['-abc', 'abc-', 'ab', 'a'.repeat(49), 'xn--abc', 'a--b', 'Abc', 'a_b', 'a.b']) assert.ok(tenantSlugProblem(slug), slug);
  for (const slug of ['friendly-party-rentals', 'demo-party-rentals-2', 'ci-launch-desktop', 'abc', 'a1b2c3', 'a'.repeat(48)]) assert.equal(tenantSlugProblem(slug), null, slug);
});

test('public signup checks the subdomain, bounds every field and rate-limits by hashed network', () => {
  const route = read('app/api/signup/route.ts');
  assert.match(route, /const slugProblem = tenantSlugProblem\(slug\)/);
  assert.match(route, /businessName: z\.string\(\)\.trim\(\)\.min\(2\)\.max\(120\)/);
  assert.match(route, /password: z\.string\(\)\.min\(8\)\.max\(200\)/);
  assert.match(route, /pg_advisory_xact_lock\(hashtext\(\$1\)\)", "platform-public-signup"/);
  assert.match(route, /SIGNUPS_PER_NETWORK_PER_HOUR = 3/); assert.match(route, /status: 429/);
  assert.match(route, /createHash\("sha256"\)\.update\("signup:" \+ \(process\.env\.NEXTAUTH_SECRET/);
  assert.doesNotMatch(route, /details: JSON\.stringify\(\{[^}]*\bip\b/);
  assert.match(route, /return "taken" as const/);
});

test('platform-created tenants follow the same subdomain rules', () => {
  assert.match(read('app/api/admin/organizations/route.ts'), /tenantSlugProblem\(data\.slug\)/);
});
