const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const ts = require('typescript');

// Platform administrators and tenant staff sign in through separate NextAuth
// endpoints and cookies so the owner can keep both open in one browser.
const root = path.resolve(__dirname, '..');
function load(file, mocks = {}) {
  const filename = path.join(root, file);
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const mod = { exports: {} };
  const nativeRequire = createRequire(filename);
  const localRequire = name => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name.startsWith('./')) return load(path.relative(root, path.resolve(path.dirname(filename), name) + '.ts'), mocks);
    if (name.startsWith('@/')) return load(name.slice(2) + '.ts', mocks);
    return nativeRequire(name);
  };
  vm.runInThisContext('(function(require,module,exports){' + output + '\n})', { filename })(localRequire, mod, mod.exports);
  return mod.exports;
}

const noop = async () => {};
function auth(users, organizationStatus = 'active') {
  const db = {
    organization: { findUnique: async () => { if(organizationStatus === 'error') throw Error('lookup unavailable'); return organizationStatus === null ? null : { id: 'tenant-1', status: organizationStatus }; } },
    user: {
      findFirst: async ({ where }) => users.find(u => u.username === where.username && u.role === where.role) || null,
      findUnique: async ({ where }) => where.id ? users.find(u => u.id === where.id) || null : users.find(u => u.organizationId === where.organizationId_username.organizationId && u.username === where.organizationId_username.username) || null,
      update: async () => null,
    },
  };
  return load('lib/auth.ts', {
    './prisma': { prisma: db }, './tenant': { getCurrentOrganization: async () => null }, './totp': {},
    './sessionRegistry.cjs': { createRegisteredSession: async () => ({ key: 'k', id: 'r' }), validateRegisteredSession: async () => true, signOutRegisteredSession: noop },
    './loginSecurity': { getClientIp: () => '127.0.0.1', isLoginBurstLimited: async () => false, isLoginLocked: async () => false, noteLoginAttemptStart: noop, noteLoginFailure: noop, clearLoginFailures: noop },
    'bcryptjs': { compare: async (a, b) => a === b },
    'next-auth/providers/credentials': { __esModule: true, default: options => options },
  });
}
const users = [
  { id: 'admin-1', organizationId: 'platform', username: 'platform-owner', password: 'correct-password', role: 'platform_admin', isActive: true, sessionVersion: 0 },
  { id: 'owner-1', organizationId: 'tenant-1', username: 'demo-owner', password: 'correct-password', role: 'owner', isActive: true, sessionVersion: 0 },
];
const req = { headers: {} };

test('platform and tenant sign-in use different cookie names', () => {
  const { authOptions, platformAuthOptions } = auth(users);
  assert.equal(authOptions.cookies, undefined, 'tenant keeps NextAuth default cookies');
  assert.match(platformAuthOptions.cookies.sessionToken.name, /prcrm-platform\.session-token$/);
  assert.match(platformAuthOptions.cookies.csrfToken.name, /prcrm-platform\.csrf-token$/);
  assert.equal(platformAuthOptions.cookies.sessionToken.options.httpOnly, true);
  assert.equal(platformAuthOptions.pages.signIn, '/platform-login');
});

test('each endpoint only signs in its own kind of account, whatever scope is submitted', async () => {
  const { authOptions, platformAuthOptions } = auth(users);
  const tenant = authOptions.providers[0].authorize, platform = platformAuthOptions.providers[0].authorize;
  assert.equal((await platform({ username: 'platform-owner', password: 'correct-password', loginScope: 'platform' }, req)).id, 'admin-1');
  assert.equal(await platform({ username: 'demo-owner', password: 'correct-password', loginScope: 'tenant', tenantSlug: 'demo' }, req), null);
  assert.equal(await tenant({ username: 'platform-owner', password: 'correct-password', loginScope: 'platform' }, req), null);
  assert.equal((await tenant({ username: 'demo-owner', password: 'correct-password', loginScope: 'tenant', tenantSlug: 'demo' }, req)).id, 'owner-1');
});

test('a token is revoked when presented to the other scope', async () => {
  const { authOptions, platformAuthOptions } = auth(users);
  assert.equal((await authOptions.callbacks.jwt({ token: { id: 'admin-1', role: 'platform_admin', sessionVersion: 0, registryKey: 'k' } })).revoked, true);
  assert.equal((await platformAuthOptions.callbacks.jwt({ token: { id: 'owner-1', role: 'owner', sessionVersion: 0, registryKey: 'k' } })).revoked, true);
  assert.notEqual((await platformAuthOptions.callbacks.jwt({ token: { id: 'admin-1', role: 'platform_admin', sessionVersion: 0, registryKey: 'k' } })).revoked, true);
  assert.notEqual((await authOptions.callbacks.jwt({ token: { id: 'owner-1', role: 'owner', sessionVersion: 0, registryKey: 'k' } })).revoked, true);
});

test('existing tenant sessions are revoked when the tenant is suspended, missing or unverifiable', async () => {
  for (const status of ['suspended', null, 'error']) {
    const {authOptions, platformAuthOptions} = auth(users, status);
    const token = {id:'owner-1',role:'owner',sessionVersion:0,registryKey:'k'};
    const result = await authOptions.callbacks.jwt({token});
    assert.equal(result.revoked,true);
    assert.equal(result.organizationId,null);
    assert.equal(result.role,'revoked');
    assert.notEqual((await platformAuthOptions.callbacks.jwt({token:{id:'admin-1',role:'platform_admin',sessionVersion:0,registryKey:'k'}})).revoked,true);
  }
});

function sessions(cookie, platformUser) {
  const tenantSession = { user: { id: 'owner-9', role: 'owner', organizationId: 'tenant-9' } };
  const platformSession = platformUser ? { user: platformUser } : null;
  const tenantOpts = { scope: 'tenant' }, platformOpts = { scope: 'platform' };
  process.env.NEXTAUTH_SECRET = 'test-secret';
  const support = load('lib/supportSession.ts');
  const value = cookie === 'valid' ? support.createSupportSession('tenant-1', 'admin-1', 'owner-1', 0) : cookie === 'tampered' ? support.createSupportSession('tenant-1', 'admin-1', 'owner-1', 0) + 'x' : cookie === 'other-admin' ? support.createSupportSession('tenant-1', 'admin-2', 'owner-1', 0) : undefined;
  return load('lib/sessions.ts', {
    './auth': { authOptions: tenantOpts, platformAuthOptions: platformOpts },
    './supportSession': support,
    'next/headers': { cookies: async () => ({ get: name => (name === support.SUPPORT_COOKIE && value ? { value } : undefined) }) },
    'next-auth': { getServerSession: async opts => (opts === platformOpts ? platformSession : opts === tenantOpts ? tenantSession : null) },
  });
}
const admin = { id: 'admin-1', role: 'platform_admin' };

test('tenant pages use the tenant cookie unless this admin has a valid support view', async () => {
  assert.equal((await sessions(undefined, admin).getTenantContextSession()).user.id, 'owner-9');
  assert.equal((await sessions('valid', admin).getTenantContextSession()).user.id, 'admin-1');
  assert.equal((await sessions('tampered', admin).getTenantContextSession()).user.id, 'owner-9');
  assert.equal((await sessions('other-admin', admin).getTenantContextSession()).user.id, 'owner-9');
  assert.equal((await sessions('valid', null).getTenantContextSession()).user.id, 'owner-9');
  assert.equal((await sessions('valid', { ...admin, revoked: true }).getTenantContextSession()).user.id, 'owner-9');
});

test('platform console reads only the platform cookie and tenant code never calls next-auth directly', () => {
  const adminLib = fs.readFileSync(path.join(root, 'lib/admin.ts'), 'utf8');
  assert.match(adminLib, /getPlatformSession\(\)/);
  for (const file of ['lib/authz.ts', 'lib/tenant.ts', 'app/dashboard/layout.tsx', 'app/api/account/change-password/route.ts', 'app/api/account/sessions/route.ts', 'app/api/usage/route.ts', 'app/api/training/progress/route.ts']) {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(src, /getTenantContextSession\(\)/, file);
    assert.doesNotMatch(src, /getServerSession\(/, file);
  }
  const route = fs.readFileSync(path.join(root, 'app/api/platform-auth/[...nextauth]/route.ts'), 'utf8');
  assert.match(route, /NextAuth\(platformAuthOptions\)/);
  for (const file of ['app/platform-login/page.tsx', 'app/admin/AdminNav.tsx']) {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    assert.doesNotMatch(src, /from "next-auth\/react"/, file);
    assert.match(src, /platformAuthClient/, file);
  }
});
