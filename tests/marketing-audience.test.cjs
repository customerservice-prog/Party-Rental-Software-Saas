const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const mod={exports:{}};new Function('exports',ts.transpileModule(read('lib/marketingAudience.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod.exports);
const {evaluateMarketingAudience}=mod.exports;
test('audiences require explicit consent, deduplicate and respect restrictions and all exclusions',()=>{
 const c=(id,email,phone=null,orders=[])=>({id,email,phone,firstName:id,lastName:'Test',leadSource:'website',orders});
 const customers=[c('a','a@example.com'),c('dup','A@example.com'),c('b','b@example.com'),c('c','c@example.com'),c('d','d@example.com'),c('e','e@example.com','315-555-0100'),c('f','f@example.com',null,[{eventDate:'2030-01-01'}]),c('g','g@example.com')];
 const consents=['a','c','d','e','f','g'].map(k=>({email:k+'@example.com',status:k==='c'?'opted_out':k==='g'?'excluded':'opted_in'}));
 const r=evaluateMarketingAudience(customers,consents,[{email:null,phone:'+1 315 555 0100'}],{excludeUpcoming:true,excludedEmails:['D@example.com']},new Date('2026-01-01'));
 assert.deepEqual(r.eligible.map(x=>x.email),['a@example.com']);assert.equal(r.counts.duplicate,1);assert.equal(r.counts.noConsent,1);assert.equal(r.counts.suppressed,2);assert.equal(r.counts.restricted,1);assert.equal(r.counts.upcoming,1);assert.equal(r.counts.campaignExcluded,1);
});
test('marketing routes scope drafts and preferences and cannot send campaigns',()=>{const route=read('app/api/marketing/campaigns/route.ts'),consent=read('app/api/marketing/audiences/route.ts');assert.match(route,/requirePermission\(org.id,"customers.message"\)/);assert.match(route,/organizationId:org.id/);assert.match(route,/expectedUpdatedAt/);assert.doesNotMatch(route,/sendEmailViaResend|api.resend.com/);assert.match(consent,/requireOwnerSession\(org.id\)/);assert.match(consent,/organizationId_email/);assert.match(read('lib/tenantErasure.cjs'),/'MarketingCampaign','MarketingConsent'/);assert.match(read('scripts/prepare-production.cjs'),/ensure-marketing-schema.cjs/);});
