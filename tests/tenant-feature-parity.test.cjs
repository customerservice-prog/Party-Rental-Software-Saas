const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('tenant inventory exposes dedicated new, item, and category workspaces', () => {
  for (const file of [
    'app/dashboard/inventory/new/page.tsx',
    'app/dashboard/inventory/[id]/page.tsx',
    'app/dashboard/inventory/[id]/ItemWorkspace.tsx',
    'app/dashboard/categories/page.tsx',
  ]) assert.ok(fs.existsSync(path.join(root, file)), file+' should exist');

  const inventory = read('app/dashboard/inventory/page.tsx');
  const actions = read('app/dashboard/inventory/InventoryActions.tsx');
  assert.match(actions, /\/dashboard\/inventory\/new/);
  assert.match(inventory, /\/dashboard\/categories/);
  assert.match(inventory, /\/dashboard\/inventory\/"\+item\.id/);

  // Secondary tools live in Home > All tools, as in Friendly's admin.
  assert.match(read('app/dashboard/HomeTools.tsx'), /href:"\/dashboard\/categories",label:"Categories"/);
});

test('tenant delivery workspace exposes printable invoices and contracts', () => {
  for (const file of [
    'app/dashboard/deliveries/print-invoices/page.tsx',
    'app/dashboard/deliveries/print-contracts/page.tsx',
    'app/dashboard/deliveries/PrintButton.tsx',
  ]) assert.ok(fs.existsSync(path.join(root, file)), file+' should exist');

  const delivery = read('app/dashboard/deliveries/page.tsx');
  assert.match(delivery, /\/dashboard\/deliveries\/print-invoices/);
  assert.match(delivery, /\/dashboard\/deliveries\/print-contracts/);

  const css = read('app/dashboard/tenant.css');
  assert.match(css, /Phase 4: printable delivery documents/);
  assert.match(css, /@media print/);
  assert.match(css, /\.print-document/);
});

test('Phase 4 pages remain tenant scoped and permission grounded', () => {
  const item = read('app/dashboard/inventory/[id]/page.tsx');
  assert.match(item, /organizationId:organization\.id/);
  assert.match(item, /requirePermission\(organization\.id,"inventory\.view"\)/);

  for (const file of [
    'app/dashboard/deliveries/print-invoices/page.tsx',
    'app/dashboard/deliveries/print-contracts/page.tsx',
  ]) {
    const source = read(file);
    assert.match(source, /organizationId:organization\.id/);
    assert.match(source, /requirePermission\(organization\.id,"orders\.view"\)/);
  }
});


test('inventory add-on changes require inventory manage permission', () => {
  const source = read('app/api/addons/route.ts');
  assert.doesNotMatch(source, /requireStaffSession/);
  assert.match(source, /requirePermission\(organization\.id, "inventory\.view"\)/);
  assert.equal((source.match(/requirePermission\(organization\.id, "inventory\.manage"\)/g) || []).length, 3);
});


test('inventory list uses dedicated item workspace instead of inline editor', () => {
  const list = read('app/dashboard/inventory/page.tsx');
  const workspace = read('app/dashboard/inventory/[id]/ItemWorkspace.tsx');
  assert.match(list, /InventoryActions/);
  assert.match(list, /\/dashboard\/inventory\/"\+item\.id/);
  assert.doesNotMatch(list, /editingItemId/);
  assert.doesNotMatch(list, /expandedAddonItemId/);
  assert.match(workspace, /Save Item/);
  assert.match(workspace, /Item updated\./);
});
