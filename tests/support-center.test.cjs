const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const ts = require('typescript');

// Support Center and tenant Help & Support. Real modules with isolated data
// adapters; no production data, no email, no network.
const root = path.resolve(__dirname, '..');
function load(file, mocks = {}) {
  const filename = path.join(root, file);
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const mod = { exports: {} };
  const nativeRequire = createRequire(filename);
  const localRequire = (name) => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name.startsWith('./') || name.startsWith('../')) { const r = path.resolve(path.dirname(filename), name); for (const ext of ['.ts', '.tsx']) if (fs.existsSync(r + ext)) return load(path.relative(root, r + ext), mocks); }
    if (name.startsWith('@/')) return load(name.slice(2) + '.ts', mocks);
    return nativeRequire(name);
  };
  vm.runInThisContext('(function(require,module,exports){' + output + '\n})', { filename })(localRequire, mod, mod.exports);
  return mod.exports;
}
const support = load('lib/support.ts');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const H = 3600000;

test('tenant messages reopen resolved requests but never closed ones', () => {
  const now = new Date();
  const r = support.afterTenantMessage({ status: 'resolved', firstResponseAt: now, reopenCount: 1, resolvedAt: now, closedAt: null }, now);
  assert.equal(r.status, 'open'); assert.equal(r.reopenCount, 2); assert.equal(r.resolvedAt, null); assert.equal(r.staffUnread, true);
  assert.equal(support.afterTenantMessage({ status: 'closed', firstResponseAt: null, reopenCount: 0, resolvedAt: now, closedAt: now }, now), null);
  const pending = support.afterTenantMessage({ status: 'pending', firstResponseAt: now, reopenCount: 0, resolvedAt: null, closedAt: null }, now);
  assert.equal(pending.status, 'open'); assert.equal(pending.reopenCount, undefined);
});

test('staff replies record the first response once and default to waiting on customer', () => {
  const t0 = new Date('2026-01-01T10:00:00Z'), t1 = new Date('2026-01-01T12:00:00Z');
  const first = support.afterStaffReply({ status: 'open', firstResponseAt: null, reopenCount: 0, resolvedAt: null, closedAt: null }, t0);
  assert.equal(first.status, 'pending'); assert.equal(first.firstResponseAt, t0); assert.equal(first.tenantUnread, true);
  const later = support.afterStaffReply({ status: 'open', firstResponseAt: t0, reopenCount: 0, resolvedAt: null, closedAt: null }, t1, 'resolved');
  assert.equal(later.firstResponseAt, undefined); assert.equal(later.status, 'resolved'); assert.equal(later.resolvedAt, t1); assert.equal(later.closedAt, null);
});

test('unanswered alerts depend on replies, not on someone opening the ticket', () => {
  const now = Date.parse('2026-01-02T12:00:00Z'), old = new Date(now - 5 * H), recent = new Date(now - 1 * H);
  assert.equal(support.isUnanswered({ status: 'open', lastTenantMessageAt: old, lastStaffMessageAt: null, createdAt: old }, now), true);
  assert.equal(support.isUnanswered({ status: 'open', lastTenantMessageAt: recent, lastStaffMessageAt: null, createdAt: old }, now), false);
  assert.equal(support.isUnanswered({ status: 'open', lastTenantMessageAt: old, lastStaffMessageAt: new Date(now - 4.5 * H), createdAt: old }, now), false);
  assert.equal(support.isUnanswered({ status: 'pending', lastTenantMessageAt: old, lastStaffMessageAt: null, createdAt: old }, now), false);
});

test('metrics come only from recorded tickets', () => {
  const now = Date.parse('2026-02-01T00:00:00Z'), d = (h) => new Date(now - h * H);
  const base = { priority: 'normal', assignedToUserId: null, staffUnread: false, lastTenantMessageAt: null, lastStaffMessageAt: null, satisfaction: null, reopenCount: 0, resolvedAt: null, firstResponseAt: null };
  const rows = [
    { ...base, status: 'resolved', category: 'bookings', createdAt: d(10), firstResponseAt: d(9), resolvedAt: d(5), satisfaction: 5 },
    { ...base, status: 'closed', category: 'bookings', createdAt: d(20), firstResponseAt: d(17), resolvedAt: d(10), satisfaction: 4, reopenCount: 1 },
    { ...base, status: 'open', category: 'website', priority: 'urgent', createdAt: d(6), lastTenantMessageAt: d(6), staffUnread: true },
    { ...base, status: 'open', category: 'bookings', createdAt: d(24 * 40) },
  ];
  const m = support.supportMetrics(rows, now);
  assert.equal(m.open, 2); assert.equal(m.urgentActive, 1); assert.equal(m.unanswered, 2); assert.equal(m.newReplies, 1);
  assert.equal(m.createdLast30, 3); assert.equal(m.resolvedLast30, 2); assert.equal(m.reopenedLast30, 1);
  assert.equal(m.medianFirstResponseMs, 2 * H); assert.equal(m.medianResolutionMs, 7.5 * H);
  assert.equal(m.satisfactionAverage, 4.5); assert.equal(m.topCategories[0].category, 'bookings'); assert.equal(m.topCategories[0].count, 2);
  assert.equal(support.supportMetrics([], now).medianFirstResponseMs, null);
});

test('tickets support opened for a tenant do not count as instant first responses', () => {
  const now = Date.parse('2026-02-01T00:00:00Z'), d = (h) => new Date(now - h * H);
  const base = { priority: 'normal', category: 'inventory', assignedToUserId: null, staffUnread: false, lastTenantMessageAt: null, lastStaffMessageAt: null, satisfaction: null, reopenCount: 0, resolvedAt: null };
  const staffOpened = { ...base, status: 'pending', openedByStaff: true, createdAt: d(2), firstResponseAt: d(2), lastStaffMessageAt: d(2) };
  assert.equal(support.supportMetrics([staffOpened], now).medianFirstResponseMs, null);
  const tenantOpened = { ...base, status: 'pending', openedByStaff: false, createdAt: d(5), firstResponseAt: d(2) };
  assert.equal(support.supportMetrics([staffOpened, tenantOpened], now).medianFirstResponseMs, 3 * H);
  assert.equal(support.supportMetrics([staffOpened, tenantOpened], now).createdLast30, 2);
});

test('owners see all company requests, employees only their own', () => {
  assert.equal(support.tenantCanSeeTicket({ userId: 'u1', role: 'owner' }, { createdByUserId: 'u2' }), true);
  assert.equal(support.tenantCanSeeTicket({ userId: 'u1', role: 'staff' }, { createdByUserId: 'u1' }), true);
  assert.equal(support.tenantCanSeeTicket({ userId: 'u1', role: 'staff' }, { createdByUserId: 'u2' }), false);
  assert.equal(support.tenantCanSeeTicket({ userId: 'u1', role: 'staff' }, { createdByUserId: null }), false);
});

const attach = load('lib/supportAttachments.ts');
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
test('screenshots are identified from their bytes, not their name', async () => {
  assert.equal(attach.detectImageType(png).type, 'image/png');
  assert.equal(attach.detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0])).type, 'image/jpeg');
  assert.equal(attach.detectImageType(Buffer.from('GIF89a......')).type, 'image/gif');
  assert.equal(attach.detectImageType(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')])).type, 'image/webp');
  assert.equal(attach.detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>')), null);
  const [a] = await attach.prepareAttachments([new File([png], 'my "shot".png.html', { type: 'text/html' })]);
  assert.equal(a.contentType, 'image/png'); assert.equal(a.fileName, 'my shotpng.png'); assert.equal(a.size, png.length);
  await assert.rejects(attach.prepareAttachments([new File(['<html>'], 'x.png', { type: 'image/png' })]), /PNG, JPG, GIF or WebP/);
  await assert.rejects(attach.prepareAttachments([1, 2, 3, 4].map(() => new File([png], 'a.png'))), /up to 3/);
  await assert.rejects(attach.prepareAttachments([new File([png, Buffer.alloc(2 * 1024 * 1024)], 'big.png')]), /2 MB/);
  const res = attach.attachmentResponse({ fileName: 'a.png', contentType: 'image/png', data: png });
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff'); assert.match(res.headers.get('Content-Security-Policy'), /sandbox/); assert.equal(res.headers.get('Cache-Control'), 'private, no-store');
});

function tenantContext({ role = 'owner', effectiveUserId, originOk = true } = {}) {
  return load('lib/supportTenant.ts', {
    'next/server': { NextResponse: { json: (b, i) => new Response(JSON.stringify(b), i) } },
    './tenant': { requireCurrentOrganization: async () => ({ id: 'org-a', slug: 'a', customDomain: null }) },
    './authz': { requireStaffSession: async () => ({ id: effectiveUserId ? 'admin-1' : 'user-1', role, organizationId: 'org-a', ...(effectiveUserId ? { effectiveUserId } : {}) }), authzErrorResponse: () => new Response(null, { status: 401 }) },
    './tenantMutationOrigin': { tenantMutationOriginAllowed: () => originOk },
    './prisma': { prisma: { user: { findFirst: async ({ where }) => ({ name: where.id === 'user-1' ? 'Pat Owner' : 'Viewed User' }) } } },
  });
}
const req = new Request('https://a.example/api/support/tickets', { method: 'POST' });

test('tenant support writes are refused from platform support views and other origins', async () => {
  const viaSupport = await tenantContext({ effectiveUserId: 'user-9' }).supportViewer(req, { write: true });
  assert.equal(viaSupport.response.status, 403);
  const read = await tenantContext({ effectiveUserId: 'user-9' }).supportViewer(req);
  assert.equal(read.viewer.userId, 'user-9'); assert.equal(read.viewer.supportView, true);
  assert.equal((await tenantContext({ originOk: false }).supportViewer(req, { write: true })).response.status, 403);
  const ok = await tenantContext().supportViewer(req, { write: true });
  assert.deepEqual(ok.viewer, { organizationId: 'org-a', userId: 'user-1', role: 'owner', name: 'Pat Owner', supportView: false });
});

test('ticket queries are always scoped to the signed-in company (and own tickets for employees)', () => {
  const lib = tenantContext();
  assert.deepEqual(lib.ticketVisibilityWhere({ organizationId: 'org-a', userId: 'u1', role: 'owner' }), { organizationId: 'org-a' });
  assert.deepEqual(lib.ticketVisibilityWhere({ organizationId: 'org-a', userId: 'u1', role: 'staff' }), { organizationId: 'org-a', createdByUserId: 'u1' });
});

function attachmentRoute(viewer, rows) {
  const matches = (row, where) => Object.entries(where).every(([k, v]) => row[k] === v);
  return load('app/api/support/attachments/[id]/route.ts', {
    'next/server': { NextResponse: { json: (b, i) => new Response(JSON.stringify(b), i) } },
    '@/lib/supportTenant': { supportViewer: async () => ({ viewer }), ticketVisibilityWhere: tenantContext().ticketVisibilityWhere },
    '@/lib/prisma': { prisma: {
      supportAttachment: { findUnique: async ({ where }) => rows.attachments.find((a) => a.id === where.id) || null },
      supportTicket: { findFirst: async ({ where }) => rows.tickets.find((t) => matches(t, where)) || null },
      supportMessage: { findFirst: async ({ where }) => rows.messages.find((m) => matches(m, where)) || null },
    } },
  });
}
test('screenshots are never served across companies or from internal notes', async () => {
  const rows = {
    tickets: [{ id: 't-a', organizationId: 'org-a', createdByUserId: 'u1' }, { id: 't-b', organizationId: 'org-b', createdByUserId: 'u7' }],
    messages: [{ id: 'm-public', ticketId: 't-a', internal: false }, { id: 'm-internal', ticketId: 't-a', internal: true }, { id: 'm-b', ticketId: 't-b', internal: false }],
    attachments: [{ id: 'att-public', ticketId: 't-a', messageId: 'm-public', fileName: 'a.png', contentType: 'image/png', data: png }, { id: 'att-internal', ticketId: 't-a', messageId: 'm-internal', fileName: 'b.png', contentType: 'image/png', data: png }, { id: 'att-b', ticketId: 't-b', messageId: 'm-b', fileName: 'c.png', contentType: 'image/png', data: png }],
  };
  const owner = { organizationId: 'org-a', userId: 'u1', role: 'owner' }, otherStaff = { organizationId: 'org-a', userId: 'u2', role: 'staff' };
  const get = async (viewer, id) => (await attachmentRoute(viewer, rows).GET(new Request('https://a.example/x'), { params: Promise.resolve({ id }) })).status;
  assert.equal(await get(owner, 'att-public'), 200);
  assert.equal(await get(owner, 'att-internal'), 404);
  assert.equal(await get(owner, 'att-b'), 404);
  assert.equal(await get(otherStaff, 'att-public'), 404);
});

test('tenant ticket detail excludes internal notes at the query level', async () => {
  const calls = [];
  const store = load('lib/supportStore.ts', { './prisma': { prisma: {
    supportTicket: { findFirst: async ({ where }) => { calls.push(['ticket', where]); return where.organizationId === 'org-a' ? { id: 't1', number: 7, subject: 's', category: 'other', area: null, priority: 'normal', status: 'open', createdByName: 'Pat', createdByUserId: 'u1', createdAt: new Date(), updatedAt: new Date(), resolvedAt: null, closedAt: null, satisfaction: null, satisfactionComment: null, tenantUnread: false, assignedToUserId: 'admin-1' } : null; } },
    supportMessage: { findMany: async ({ where }) => { calls.push(['messages', where]); return [{ id: 'm1', authorType: 'staff', authorName: 'Sam', body: 'Hi', createdAt: new Date() }]; } },
    supportAttachment: { findMany: async () => [] },
  } } });
  const detail = await store.tenantTicketDetail('t1', 'org-a');
  assert.deepEqual(calls[1][1], { ticketId: 't1', internal: false });
  assert.equal(detail.ticket.assignedToUserId, undefined);
  assert.match(detail.messages[0].authorName, /Party Rental CRM Support/);
  assert.equal(await store.tenantTicketDetail('t1', 'org-b'), null);
});

test('admin support APIs require the support capability and origin checks for changes', () => {
  assert.match(read('lib/supportAdmin.ts'), /requirePlatformAdmin\("support"\)/);
  assert.match(read('lib/supportAdmin.ts'), /isAdminRequestOriginAllowed/);
  for (const f of ['app/api/admin/support/tickets/route.ts', 'app/api/admin/support/tickets/[id]/route.ts', 'app/api/admin/support/articles/route.ts', 'app/api/admin/support/responses/route.ts']) {
    const src = read(f);
    for (const verb of ['POST', 'PATCH', 'DELETE']) if (src.includes('export async function ' + verb)) assert.match(src.split('export async function ' + verb)[1].slice(0, 200), /supportStaff\(request, \{ write: true \}\)/, f + ' ' + verb);
  }
  assert.match(read('app/api/admin/organizations/[id]/diagnostics/route.ts'), /requirePlatformAdmin\("support"\)/);
});

test('support tables are created additively and covered by tenant export and deletion', () => {
  const ensure = read('scripts/ensure-support-schema.cjs');
  for (const t of ['SupportTicket', 'SupportMessage', 'SupportAttachment', 'SupportSavedResponse', 'SupportArticle']) { assert.match(ensure, new RegExp('CREATE TABLE IF NOT EXISTS "' + t + '"')); assert.match(read('prisma/schema.prisma'), new RegExp('model ' + t + ' \\{')); }
  assert.doesNotMatch(ensure, /DROP |TRUNCATE|DELETE FROM/);
  assert.match(ensure, /ON CONFLICT \("slug"\) DO NOTHING/);
  assert.match(read('scripts/prepare-production.cjs'), /ensure-support-schema\.cjs/);
  const erasure = read('lib/tenantErasure.cjs');
  assert.match(erasure, /const DIRECT=\[[^\]]*'SupportTicket',/);
  assert.match(erasure, /SupportAttachment:\['SupportTicket','ticketId'\],SupportMessage:\['SupportTicket','ticketId'\]/);
});

test('Help & Support is reachable for every tenant role and linked from the header', () => {
  assert.match(read('lib/tenantNavigation.ts'), /"\/dashboard\/help"/);
  assert.match(read('app/dashboard/DashboardNav.tsx'), /<HelpNavLink/);
  assert.match(read('app/admin/navigation.ts'), /href:'\/admin\/support',label:'Support Center'/);
});

function diagnostics(org, extra = {}) {
  const empty = async () => [];
  const prisma = {
    organization: { findFirst: async () => org },
    user: { findMany: async () => extra.users || [{ id: 'o1', name: 'Owner', username: 'owner', role: 'owner', isActive: true, forcePasswordReset: false, lastLoginAt: new Date(), tenantRoleId: null }] },
    tenantRole: { findMany: empty }, item: { findMany: async () => extra.items || [] }, category: { findMany: async () => extra.categories || [] },
    depositRule: { findMany: empty }, businessHours: { findMany: empty }, closedDate: { count: async () => 0 }, driver: { findMany: async () => extra.drivers || [] },
    sentMessage: { findMany: async () => extra.failed || [] }, blockedBookingAttempt: { count: async () => 0 },
    order: { count: async () => 0, findMany: empty }, marketingConsent: { groupBy: empty },
    $queryRawUnsafe: async () => [],
  };
  return load('lib/tenantDiagnostics.ts', { './prisma': { prisma }, './platformControl': { platformFeatureEnabled: async () => extra.flag || false } });
}
const baseOrg = { id: 'org-a', name: 'Acme', slug: 'acme', planTier: 'starter', status: 'active', trialEndsAt: null, customDomain: null, logoUrl: null, taxRate: 8, flatDeliveryFee: 25, deliveryPolicy: null, stripeAccountId: null, resendApiKey: 'SECRET-KEY-MUST-NOT-LEAK', senderEmail: 'hi@acme.test', twilioAccountSid: null, twilioAuthToken: 'SECRET-TOKEN', twilioFromNumber: null, autoConfirmationEnabled: false, autoReminderEnabled: false, autoBalanceReminderEnabled: false, automationsLastRunAt: null, subscription: { status: 'active', planTier: 'starter' }, website: null };

test('diagnostics explain real problems from tenant records without exposing secrets', async () => {
  const lib = diagnostics({ ...baseOrg, taxRate: 875 }, {
    flag: true,
    items: [{ id: 'i1', name: 'Bounce House', cost: 0, quantity: 0, picture: null, displayToCustomer: true, status: 'available', blockBookingsUntil: null, categoryId: 'c1' }],
    categories: [{ id: 'c1', name: 'Inflatables', displayToCustomer: false }],
    drivers: [{ name: 'Dan', isActive: true, pin: '' }],
    failed: [{ channel: 'email', providerError: 'Invalid API key', createdAt: new Date() }],
  });
  const report = await lib.runTenantDiagnostics('org-a');
  const by = Object.fromEntries(report.results.map((r) => [r.id, r]));
  assert.equal(by.tax_rate.state, 'problem'); assert.match(by.tax_rate.cause, /decimal/);
  assert.equal(by.website_published.state, 'problem'); assert.match(by.website_published.finding, /coming-soon/);
  assert.equal(by.pricing.state, 'warning'); assert.equal(by.availability.state, 'info'); assert.match(by.availability.finding, /quantity 0/);
  assert.equal(by.website_products.state, 'warning'); assert.equal(by.drivers.state, 'problem'); assert.equal(by.failed_messages.state, 'problem');
  assert.equal(by.stripe.state, 'warning'); assert.equal(by.logo.state, 'warning'); assert.equal(by.email.state, 'ok');
  const json = JSON.stringify(report);
  assert.doesNotMatch(json, /SECRET-KEY-MUST-NOT-LEAK|SECRET-TOKEN/);
  for (const r of report.results) { assert.ok(r.checked && r.finding, r.id); if (r.state === 'problem') assert.ok(r.fix, r.id + ' explains how to fix'); }
  assert.equal(lib.diagnosticSummary(report.results).problem >= 4, true);
});

test('diagnostics flag a catalog-only inventory that is entirely hidden from customers', async () => {
  const item = (id, name, displayToCustomer) => ({ id, name, cost: 2, quantity: 2, picture: 'https://x/c.jpg', displayToCustomer, status: 'available', blockBookingsUntil: null, categoryId: 'c1' });
  const categories = [{ id: 'c1', name: 'Chairs', displayToCustomer: true }];
  const allHidden = await diagnostics(baseOrg, { items: [item('i1', 'White Plastic Folding Chair', false), item('i2', 'White Resin Folding Chair', false)], categories }).runTenantDiagnostics('org-a');
  const a = allHidden.results.find((r) => r.id === 'visible_items');
  assert.equal(a.state, 'problem'); assert.match(a.finding, /All 2 items are hidden/); assert.match(a.cause, /catalog/); assert.ok(a.fix);
  const some = await diagnostics(baseOrg, { items: [item('i1', 'Chair A', true), item('i2', 'Chair B', false)], categories }).runTenantDiagnostics('org-a');
  const b = some.results.find((r) => r.id === 'visible_items');
  assert.equal(b.state, 'info'); assert.match(b.finding, /1 of 2 items are shown; hidden: Chair B/);
});

test('diagnostics report a healthy account as healthy and unknown tenants as missing', async () => {
  const lib = diagnostics({ ...baseOrg, logoUrl: 'https://x/logo.png', stripeAccountId: 'acct_1', website: { publishedAt: new Date(), draftSections: '[]', publishedSections: '[]' } }, { items: [{ id: 'i1', name: 'Tent', cost: 150, quantity: 2, picture: 'https://x/tent.jpg', displayToCustomer: true, status: 'available', blockBookingsUntil: null, categoryId: 'c1' }], categories: [{ id: 'c1', name: 'Tents', displayToCustomer: true }] });
  const report = await lib.runTenantDiagnostics('org-a');
  assert.equal(report.results.filter((r) => r.state === 'problem').length, 0, JSON.stringify(report.results.filter((r) => r.state === 'problem')));
  const missing = await load('lib/tenantDiagnostics.ts', { './prisma': { prisma: { organization: { findFirst: async () => null } } }, './platformControl': { platformFeatureEnabled: async () => false } }).runTenantDiagnostics('nope');
  assert.equal(missing.tenant, null);
});

test('alerts queue raises urgent and unanswered support requests without exposing the conversation', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'app/admin/alerts/page.tsx'), 'utf8');
  assert.match(src, /prisma\.supportTicket\.findMany\(\{where:\{status:\{in:\["open","pending"\]\}\}/);
  assert.match(src, /isUnanswered\(t,now\.getTime\(\)\)/);
  assert.match(src, /priority==="urgent"/);
  const select = src.match(/supportTicket\.findMany\(\{[^]*?select:\{([^}]*)\}/)[1];
  const fields = select.split(',').map((f) => f.split(':')[0].trim());
  for (const hidden of ['subject', 'messages', 'body', 'satisfactionComment']) assert.equal(fields.includes(hidden), false, hidden);
  assert.match(src, /requirePlatformAdmin\('operations'\)/);
});

test('tenant confirmations survive the reload after resolve, rate, reopen and reply', () => {
  const page = read('app/dashboard/help/page.tsx');
  assert.match(page, /await openTicket\(selected\.ticket\.id\); setNotice\(message\);/);
  assert.match(page, /await openTicket\(selected\.ticket\.id\); setNotice\(b\.reopened/);
  assert.doesNotMatch(page, /setNotice\([^)]*\); await openTicket/);
});
