const assert=require('node:assert/strict');const {test}=require('node:test');const fs=require('node:fs');const path=require('node:path');
const root=path.resolve(__dirname,'..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('website inquiries are stored per company, rate limited and never sent anywhere',()=>{
  const pub=read('app/api/storefront/inquiries/route.ts');
  assert.match(pub,/getCurrentOrganization\(\)/);assert.match(pub,/storefrontHiddenFromPublic\(organization\)/);assert.match(pub,/tenantMutationOriginAllowed\(request, organization\)/);
  assert.match(pub,/inquirySchema\.safeParse/);assert.match(pub,/if \(website\) return reply/);assert.match(pub,/pg_advisory_xact_lock/);
  assert.match(pub,/INQUIRY_LIMITS\.perEmailPerHour/);assert.match(pub,/INQUIRY_LIMITS\.perBusinessPerHour/);
  assert.match(pub,/existing\.organizationId === organization\.id/);
  assert.doesNotMatch(pub,/sendEmail|sentMessage|twilio|resend/i);
  const api=read('app/api/inquiries/route.ts');assert.match(api,/requirePermission\(organization\.id, "customers\.manage"\)/);assert.match(api,/where: \{ id: body\.id, organizationId: organization\.id \}/);assert.match(api,/tenantMutationOriginAllowed/);
  const page=read('app/dashboard/inquiries/page.tsx');assert.match(page,/organizationId: organization\.id/);assert.match(page,/customers\.view/);
  assert.match(read('lib/tenantNavigation.ts'),/"\/dashboard\/inquiries":"customers\.view"/);
  assert.match(read('lib/tenantErasure.cjs'),/'WebsiteInquiry'/);assert.match(read('scripts/prepare-production.cjs'),/ensure-inquiries-schema\.cjs/);
  assert.match(read('app/api/pages/route.ts'),/"inquiry",/);
  assert.equal((read('app/StorefrontNav.tsx').match(/Ask a Question/g)||[]).length,2);
});
