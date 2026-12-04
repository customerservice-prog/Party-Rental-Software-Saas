const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const topics=require('../app/dashboard/coach-topics.json');
test('Coach lessons have unique IDs, complete steps and real tenant routes',()=>{
 assert.ok(topics.length>=25);
 assert.equal(new Set(topics.map(t=>t.id)).size,topics.length);
 for(const t of topics){
  assert.match(t.href,/^\/dashboard(?:\/[^?#]+)*$/);
  assert.ok(fs.existsSync(path.join(root,'app',t.href,'page.tsx')),t.href);
  assert.ok(t.title&&t.group&&t.summary);
  assert.equal(typeof t.owner,'boolean');
  assert.ok(t.steps.length>=2);
  for(const s of t.steps)assert.ok(s.title&&s.body);
 }
});
test('Coach is attached to tenant navigation and never performs operational mutations',()=>{
 const nav=fs.readFileSync(path.join(root,'app/dashboard/DashboardNav.tsx'),'utf8');
 const coach=fs.readFileSync(path.join(root,'app/dashboard/TenantCoach.tsx'),'utf8');
 assert.match(nav,/<TenantCoach pathname=\{pathname\} owner=\{showSettings\}/);
 assert.match(coach,/owner \|\| !t.owner/);
 assert.match(coach,/showModal/);
 assert.doesNotMatch(coach,/\bfetch\(|localStorage|sessionStorage|dangerouslySetInnerHTML/);
 assert.match(coach,/does not change records/);
});
