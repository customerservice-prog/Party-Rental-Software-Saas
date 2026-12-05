const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Support repair tool: "why is this item unavailable?". The rules are pure;
// data access is mocked out, so no database or production data is touched.
const root = path.resolve(__dirname, '..');
const stub = new Proxy({}, { get: () => () => { throw new Error('no database in unit tests'); } });
function load(file) {
  const filename = path.join(root, file);
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const mod = { exports: {} };
  const req = (name) => {
    if (name === './availability') return { HARD_BLOCKING_STATUSES: ['missing', 'out_of_service', 'retired'], PENDING_HOLD_MS: 1800000, bookingOrderWhere: stub, getAvailableQuantity: stub, getBookedQuantity: stub, getItemBookingRestriction: stub, getOperationalQuantity: stub, getPackageComponentDemandWithClient: stub };
    if (name === './prisma') return { prisma: stub };
    if (name === './storefrontVisibility') return { STOREFRONT_REQUIRE_PUBLISH_FLAG: 'storefront_require_publish' };
    return stub;
  };
  vm.runInThisContext('(function(require,module,exports){' + output + '\n})', { filename })(req, mod, mod.exports);
  return mod.exports;
}
const { explainAvailability } = load('lib/itemAvailabilityExplain.ts');

const facts = (over = {}) => ({
  item: { name: 'Castle Bounce House', quantity: 2, status: 'available', displayToCustomer: true, categoryName: 'Inflatables', categoryVisible: true, restriction: null, ...(over.item || {}) },
  storefrontHidden: false, unitsOut: { maintenance: 0, missing: 0, retired: 0 }, heldQuantity: 0, operational: 2,
  directBooked: 0, packageDemand: 0, orders: [], components: [], closedNote: null, closedOnDate: false, available: 2, requested: 1,
  ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'item')),
});
const step = (r, key) => r.steps.find((s) => s.key === key);

test('a free, visible, available item is bookable online', () => {
  const r = explainAvailability(facts());
  assert.equal(r.bookableOnline, true); assert.equal(r.bookableByStaff, true);
  assert.ok(r.steps.every((s) => s.state === 'ok'));
  assert.match(r.summary, /Customers can book 1 online/);
});

test('fully booked dates name the cause and list it as blocking', () => {
  const orders = [{ orderNumber: 'ORD-1', status: 'confirmed', eventDate: '2026-12-20T00:00:00.000Z', eventEndDate: null, quantity: 2, holdEndsAt: null }];
  const r = explainAvailability(facts({ directBooked: 2, orders, available: 0 }));
  assert.equal(r.bookableByStaff, false); assert.equal(r.bookableOnline, false);
  assert.equal(step(r, 'booked').state, 'problem');
  assert.match(r.summary, /fully booked/);
});

test('an unpublished storefront blocks online booking but not staff orders', () => {
  const r = explainAvailability(facts({ storefrontHidden: true }));
  assert.equal(r.bookableByStaff, true); assert.equal(r.bookableOnline, false);
  assert.equal(step(r, 'website').state, 'problem');
  assert.match(r.summary, /Staff can book it, but online booking is blocked because the website is not taking online bookings/);
});

test('hidden items and attention-only conditions block online checkout only', () => {
  const hidden = explainAvailability(facts({ item: { displayToCustomer: false } }));
  assert.equal(hidden.bookableOnline, false); assert.equal(hidden.bookableByStaff, true);
  const damaged = explainAvailability(facts({ item: { status: 'needs_repair' } }));
  assert.equal(damaged.bookableOnline, false); assert.equal(damaged.bookableByStaff, true);
  assert.match(step(damaged, 'condition').detail, /online checkout only accepts items marked Available/);
});

test('hard-blocking conditions and booking blocks stop every booking', () => {
  const retired = explainAvailability(facts({ item: { status: 'retired', restriction: '"Castle Bounce House" is not currently available to rent.' } }));
  assert.equal(retired.bookableByStaff, false); assert.equal(step(retired, 'condition').state, 'problem');
  assert.equal(step(retired, 'block'), undefined);
  const blocked = explainAvailability(facts({ item: { restriction: 'Not available for booking until 1/1/2027.' } }));
  assert.equal(blocked.bookableByStaff, false); assert.equal(step(blocked, 'block').state, 'problem');
});

test('units out of service and inventory holds explain reduced stock', () => {
  const r = explainAvailability(facts({ unitsOut: { maintenance: 1, missing: 0, retired: 0 }, heldQuantity: 1, operational: 0, available: 0 }));
  assert.equal(step(r, 'stock').state, 'problem');
  assert.match(step(r, 'stock').detail, /1 unit in maintenance, 1 held by open inventory exceptions; 0 can be rented/);
  const zero = explainAvailability(facts({ item: { quantity: 0 }, operational: 0, available: 0 }));
  assert.match(step(zero, 'stock').fix, /Set the item's quantity/);
});

test('unpaid checkout holds, package parts and closed dates are explained', () => {
  const orders = [{ orderNumber: 'ORD-2', status: 'pending', eventDate: '2026-12-20T00:00:00.000Z', eventEndDate: null, quantity: 1, holdEndsAt: '2026-12-05T12:30:00.000Z' }];
  const r = explainAvailability(facts({ directBooked: 1, orders, available: 1, closedOnDate: true, closedNote: 'Holiday', components: [{ name: 'Blower', perPackage: 1, remaining: 0, restriction: null }] }));
  assert.equal(step(r, 'holds').state, 'warning');
  assert.equal(step(r, 'components').state, 'problem');
  assert.equal(step(r, 'closed').state, 'info');
  assert.equal(r.bookableByStaff, false);
});

test('asking for more than is free is reported with the real count', () => {
  const r = explainAvailability(facts({ directBooked: 1, available: 1, requested: 2 }));
  assert.equal(r.bookableByStaff, false);
  assert.match(r.summary, /only 1 available/);
});

test('the lookup is support-only, audited, read-only and never returns customer details', () => {
  const route = fs.readFileSync(path.join(root, 'app/api/admin/organizations/[id]/diagnostics/availability/route.ts'), 'utf8');
  assert.match(route, /requirePlatformAdmin\("support"\)/);
  assert.match(route, /platform\.tenant\.diagnostics_item_check/);
  assert.doesNotMatch(route, /export async function (POST|PATCH|PUT|DELETE)/);
  const lib = fs.readFileSync(path.join(root, 'lib/itemAvailabilityExplain.ts'), 'utf8');
  assert.match(lib, /getAvailableQuantity\(organizationId, itemId, item\.quantity, start, end\)/);
  const orderSelect = lib.match(/order: \{ select: \{([^}]*)\} \}/)[1];
  assert.doesNotMatch(orderSelect, /customer|email|phone|address/i);
});

const deliveryLoad = () => {
  const filename = path.join(root, 'lib/deliveryExplain.ts');
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const zonesFile = path.join(root, 'lib/deliveryZones.ts');
  const zonesOut = ts.transpileModule(fs.readFileSync(zonesFile, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const zones = { exports: {} }; vm.runInThisContext('(function(require,module,exports){' + zonesOut + '\n})', { filename: zonesFile })(require, zones, zones.exports);
  const mod = { exports: {} }; vm.runInThisContext('(function(require,module,exports){' + output + '\n})', { filename })((n) => n === './deliveryZones' ? zones.exports : require(n), mod, mod.exports);
  return mod.exports;
};
const { explainDeliveryQuote } = deliveryLoad();
const zoned = { enabled: true, outside: 'contact', zones: [{ name: 'Near', zipCodes: ['13212'], feeCents: 4500 }] };

test('delivery check prices an address exactly like checkout and explains the area', () => {
  const r = explainDeliveryQuote(zoned, 75, '12 Main St, Syracuse, NY 13212');
  assert.equal(r.quote.allowed, true); assert.equal(r.quote.fee, 45); assert.equal(r.quote.area, 'Near');
  assert.match(r.summary, /\$45\.00 delivery .*Near area/);
});

test('delivery check explains refusals: outside areas, missing ZIP, broken settings', () => {
  const outside = explainDeliveryQuote(zoned, 75, '1 Oak Rd, Albany, NY 12207');
  assert.equal(outside.quote.allowed, false); assert.equal(outside.steps.find((s) => s.key === 'zone').state, 'problem');
  const noZip = explainDeliveryQuote(zoned, 75, '12 Main St, Syracuse');
  assert.equal(noZip.steps.find((s) => s.key === 'zip').state, 'problem');
  const broken = explainDeliveryQuote({ enabled: true, outside: 'flat', zones: [] }, 75, '12 Main St, Syracuse, NY 13212');
  assert.equal(broken.quote.allowed, false); assert.equal(broken.steps[0].state, 'problem');
  const flatFree = explainDeliveryQuote(null, 0, 'anything');
  assert.equal(flatFree.quote.fee, 0); assert.equal(flatFree.steps.find((s) => s.key === 'flat').state, 'warning');
});

test('delivery check keeps the address out of URLs and audit records', () => {
  const route = fs.readFileSync(path.join(root, 'app/api/admin/organizations/[id]/diagnostics/delivery/route.ts'), 'utf8');
  assert.match(route, /export async function POST/); assert.doesNotMatch(route, /export async function GET/);
  assert.match(route, /requirePlatformAdmin\("support"\)/); assert.match(route, /isAdminRequestOriginAllowed\(request\)/);
  const audit = route.match(/details: JSON\.stringify\(\{([^}]*)\}\)/)[1];
  assert.doesNotMatch(audit, /address/);
});
