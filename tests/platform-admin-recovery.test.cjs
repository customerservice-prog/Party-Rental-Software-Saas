const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { planRecovery, fingerprint } = require("../scripts/platform-admin-recovery.cjs");

const admin = { id: "admin_1", username: "owner", organizationId: "org_platform" };
const env = (extra = {}) => ({ NEXTAUTH_SECRET: "test-secret", ...extra });

test("recovery does nothing unless the owner sets the variable", () => {
  assert.equal(planRecovery({ env: env(), admin }).action, "none");
});

test("recovery refuses short passwords, a missing secret or a missing admin", () => {
  assert.equal(planRecovery({ env: env({ PLATFORM_ADMIN_RECOVERY_PASSWORD: "short" }), admin }).action, "refuse");
  assert.equal(planRecovery({ env: { PLATFORM_ADMIN_RECOVERY_PASSWORD: "long-enough-value" }, admin }).action, "refuse");
  assert.equal(planRecovery({ env: env({ PLATFORM_ADMIN_RECOVERY_PASSWORD: "long-enough-value" }), admin: null }).action, "refuse");
});

test("recovery applies once per value and is idempotent on later deploys", () => {
  const e = env({ PLATFORM_ADMIN_RECOVERY_PASSWORD: "long-enough-value" });
  const first = planRecovery({ env: e, admin, appliedFingerprint: null });
  assert.equal(first.action, "apply");
  assert.equal(first.resetMfa, false);
  assert.equal(planRecovery({ env: e, admin, appliedFingerprint: first.fingerprint }).action, "already-applied");
  const changed = planRecovery({ env: env({ PLATFORM_ADMIN_RECOVERY_PASSWORD: "another-long-value" }), admin, appliedFingerprint: first.fingerprint });
  assert.equal(changed.action, "apply");
});

test("fingerprint is keyed and never contains the password", () => {
  const print = fingerprint("test-secret", "admin_1", "long-enough-value");
  assert.notEqual(print, fingerprint("other-secret", "admin_1", "long-enough-value"));
  assert.ok(!print.includes("long-enough-value"));
});

test("MFA is cleared only when explicitly requested", () => {
  const plan = planRecovery({ env: env({ PLATFORM_ADMIN_RECOVERY_PASSWORD: "long-enough-value", PLATFORM_ADMIN_RECOVERY_RESET_MFA: "true" }), admin });
  assert.equal(plan.resetMfa, true);
});

test("recovery revokes sessions, audits without secrets and runs from the predeploy bootstrap", () => {
  const src = fs.readFileSync(path.join(__dirname, "../scripts/platform-admin-recovery.cjs"), "utf8");
  assert.match(src, /sessionVersion: \{ increment: 1 \}/);
  assert.match(src, /platform_admin_password_recovery/);
  assert.doesNotMatch(src, /details:[^\n]*RECOVERY_PASSWORD/);
  const boot = fs.readFileSync(path.join(__dirname, "../scripts/ensure-platform-admin.js"), "utf8");
  assert.match(boot, /runRecovery\(prisma\)/);
  assert.match(boot, /preserving account credentials/);
});
