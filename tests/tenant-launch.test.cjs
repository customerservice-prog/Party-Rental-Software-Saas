const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('signup provisions the website draft within the tenant creation without publishing it',()=>{
 const signup=read('app/api/signup/route.ts');
 assert.match(signup,/website: \{ create: \{ draftSections: JSON.stringify\(buildDefaultSections\(\{ name: businessName \}\)\) \} \}/);
 assert.doesNotMatch(signup,/publishedSections:|publishedAt:/);
});
test('setup center scopes all operational checks to the authenticated owner and distinguishes manual review',()=>{
 const page=read('app/dashboard/launch/page.tsx');
 assert.match(page,/viewer.organizationId!==organization.id/);
 assert.match(page,/viewer.role!=="owner"/);
 assert.match(page,/const organizationId=organization.id/);
 assert.match(page,/Manual checks|manual checks/);
 assert.match(page,/live processing is not verified/);
 assert.match(page,/data-testid="setup-count"/);
 const entry=read('app/dashboard/TenantSetupEntry.tsx');
 assert.match(entry,/viewer.organizationId!==organizationId/);
 assert.match(entry,/viewer.support/);
});

test('platform-created tenants also receive their own unpublished draft',()=>{const route=read('app/api/admin/organizations/route.ts');assert.match(route,/website:\{create:\{draftSections:JSON.stringify\(buildDefaultSections\(\{name:data.businessName\}\)\)\}\}/);assert.doesNotMatch(route,/publishedAt:|publishedSections:/)});
