const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Do Not Rent matching must not depend on how a phone or address was typed.
// Pure functions with a mocked data layer: no database, no production data.
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
function load(file, mocks) {
  const filename = path.join(root, file);
  const output = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const mod = { exports: {} };
  vm.runInThisContext('(function(require,module,exports){' + output + '\n})', { filename })((n) => (n in mocks ? mocks[n] : require(n)), mod, mod.exports);
  return mod.exports;
}
const created = [];
const rows = [
  { id: 'r1', email: 'Banned@Example.TEST ', phone: '(315) 555-0100', address: '12 Main St., Syracuse, NY 13212', isActive: true, createdAt: new Date('2026-01-01') },
  { id: 'r2', email: null, phone: null, address: '99 Oak Rd', isActive: true, createdAt: new Date('2026-01-02') },
];
const prisma = {
  doNotRentRestriction: { findMany: async ({ where }) => rows.filter((r) => r.isActive === where.isActive) },
  blockedBookingAttempt: { create: async ({ data }) => { created.push(data); return data; } },
};
const dnr = load('lib/doNotRent.ts', { '@prisma/client': {}, './prisma': { prisma } });

test('phone, email and address match regardless of formatting', () => {
  for (const phone of ['315-555-0100', '+1 315 555 0100', '3155550100', '1 (315) 555-0100']) assert.deepEqual(dnr.matchDoNotRent(rows, { phone }).fields, ['phone'], phone);
  assert.deepEqual(dnr.matchDoNotRent(rows, { email: 'banned@example.test' }).fields, ['email']);
  assert.deepEqual(dnr.matchDoNotRent(rows, { address: '12 main st syracuse ny 13212' }).fields, ['address']);
  assert.equal(dnr.matchDoNotRent(rows, { address: '99 OAK RD.' }).restriction.id, 'r2');
});

test('different people are not matched by accident', () => {
  assert.equal(dnr.matchDoNotRent(rows, { phone: '315-555-0101', email: 'someone@example.test', address: '121 Main St, Syracuse, NY 13212' }), null);
  assert.equal(dnr.matchDoNotRent(rows, { phone: '0100' }), null, 'too short to identify anyone');
  assert.equal(dnr.matchDoNotRent([{ id: 'x', email: null, phone: '', address: '' }], { email: '', phone: '', address: '' }), null);
  assert.equal(dnr.normalizePhone('555-01'), '');
});

test('the lookup only reads active restrictions and records attempts without failing the request', async () => {
  const match = await dnr.findDoNotRentMatch(prisma, 'org-a', { phone: '315.555.0100' });
  assert.equal(match.restriction.id, 'r1');
  assert.equal(await dnr.findDoNotRentMatch(prisma, 'org-a', { email: ' ' }), null);
  await dnr.recordBlockedAttempt('org-a', 'r1', 'checkout', { name: 'Test Person', email: 'banned@example.test', phone: '315-555-0100', address: null });
  assert.equal(created.at(-1).restrictionId, 'r1'); assert.equal(created.at(-1).source, 'checkout'); assert.equal(created.at(-1).address, null);
  const failing = load('lib/doNotRent.ts', { '@prisma/client': {}, './prisma': { prisma: { blockedBookingAttempt: { create: async () => { throw new Error('db down'); } } } } });
  await failing.recordBlockedAttempt('org-a', 'r1', 'checkout', {});
});

test('checkout and staff orders use the shared matcher and keep the customer message generic', () => {
  const checkout = read('app/api/checkout/route.ts');
  assert.match(checkout, /findDoNotRentMatch\(prisma,organization\.id,\{email,phone,address:deliveryAddress\}\)/);
  assert.match(checkout, /recordBlockedAttempt\(organization\.id,blocked\.restriction\.id,"checkout"/);
  assert.match(checkout, /We're unable to complete this booking online\. Please contact us directly\./);
  assert.doesNotMatch(checkout, /doNotRentRestriction\.findFirst/);
  const orders = read('app/api/orders/route.ts');
  assert.match(orders, /findDoNotRentMatch\(prisma,organization\.id,\{email:customer\.email,phone:customer\.phone,address:customer\.address\}\)/);
  assert.match(orders, /recordBlockedAttempt\(organization\.id,blockedId,"staff_order"/);
});

test('the support lookup is support-only, origin-checked, and never stores or returns personal details', () => {
  const route = read('app/api/admin/organizations/[id]/diagnostics/do-not-rent/route.ts');
  assert.match(route, /export async function POST/); assert.doesNotMatch(route, /export async function GET/);
  assert.match(route, /requirePlatformAdmin\("support"\)/); assert.match(route, /isAdminRequestOriginAllowed\(request\)/);
  const audit = route.match(/details: JSON\.stringify\(\{([^]*?)\}\) \}/)[1];
  assert.doesNotMatch(audit, /input\.(email|phone|address)|reason:/);
  const response = route.match(/const result = \{([^]*?)\n  \};/)[1];
  assert.doesNotMatch(response, /m\.r\.(email|phone|address)\b|reason: m|: input\./);
  assert.match(response, /hasReason: Boolean/);
  assert.match(read('lib/tenantErasure.cjs'), /'BlockedBookingAttempt'/);
});

test('indexed directory matches use the booking normalizers and distinguish address-only restrictions', () => {
  const index = dnr.indexDoNotRent([...rows, { id: 'inactive', email: 'inactive@example.test', phone: null, address: null, isActive: false }, { id: 'blank', email: '', phone: '123', address: '' }]);
  const cases = [
    [{ phone: '+1 (315) 555-0100' }, ['phone']],
    [{ email: ' BANNED@example.test ', address: '99 oak rd.' }, ['email','address']],
    [{ address: '12 main st syracuse ny 13212' }, ['address']],
    [{ email: 'inactive@example.test' }, []],
    [{ phone: '123', address: '', email: '' }, []],
    [{ phone: '315-555-0101', address: '121 Main St Syracuse NY 13212' }, []],
  ];
  for (const [input, expected] of cases) assert.deepEqual(index(input), expected);
  const list = read('app/dashboard/customers/page.tsx');
  assert.match(list, /where:\{organizationId:org\.id,isActive:true\}/);
  assert.match(list, /const restrictionFields=indexDoNotRent\(restrictions\)/);
  assert.match(list, /const fields=restrictionFields\(customer\)/);
  assert.match(list, /addressRestricted:Boolean\(!emailRestricted&&!phoneRestricted&&addressRestricted\)/);
  const detail = read('app/dashboard/customers/[id]/page.tsx');
  assert.match(detail, /where:\{organizationId:organization\.id,isActive:true\}/);
  assert.match(detail, /matchDoNotRent\(activeRestrictions,customer\)/);
  assert.match(detail, /include:\{orders:\{where:\{organizationId:organization\.id\}/);
});
