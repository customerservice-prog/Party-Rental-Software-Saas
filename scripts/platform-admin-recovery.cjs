// One-time, audited platform administrator password recovery.
//
// The owner sets PLATFORM_ADMIN_RECOVERY_PASSWORD (12+ characters) in Railway
// Variables and redeploys. The predeploy step (prepare-production.cjs ->
// ensure-platform-admin.js) then, exactly once per recovery value:
//   - replaces the original platform administrator's password hash,
//   - reactivates the account if it was deactivated,
//   - revokes every existing session for that account (sessionVersion + 1),
//   - optionally clears authenticator (MFA) enrollment when
//     PLATFORM_ADMIN_RECOVERY_RESET_MFA=true,
//   - writes an AuditLog entry with no secret material.
// A keyed fingerprint (HMAC with NEXTAUTH_SECRET) of the applied value is kept
// in PlatformSetting so later deploys with the same variable do nothing; the
// owner should still delete the variable after signing in.
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");

const SETTING_KEY = "platform_admin_recovery_applied";
const MIN_LENGTH = 12;

function fingerprint(secret, userId, value) {
  return crypto.createHmac("sha256", secret).update(`${userId}:${value}`).digest("hex");
}

// Pure decision logic, unit tested in tests/platform-admin-recovery.test.cjs.
function planRecovery({ env, admin, appliedFingerprint }) {
  const value = env.PLATFORM_ADMIN_RECOVERY_PASSWORD || "";
  if (!value) return { action: "none" };
  if (value.length < MIN_LENGTH) {
    return { action: "refuse", reason: `PLATFORM_ADMIN_RECOVERY_PASSWORD must be at least ${MIN_LENGTH} characters.` };
  }
  const secret = env.NEXTAUTH_SECRET || "";
  if (!secret) return { action: "refuse", reason: "NEXTAUTH_SECRET is required for administrator recovery." };
  if (!admin) return { action: "refuse", reason: "No platform administrator exists to recover." };
  const print = fingerprint(secret, admin.id, value);
  if (appliedFingerprint && appliedFingerprint === print) {
    return { action: "already-applied" };
  }
  return {
    action: "apply",
    fingerprint: print,
    resetMfa: String(env.PLATFORM_ADMIN_RECOVERY_RESET_MFA || "").toLowerCase() === "true",
  };
}

async function readApplied(prisma) {
  const rows = await prisma
    .$queryRawUnsafe(`SELECT "value" FROM "PlatformSetting" WHERE "key"=$1 LIMIT 1`, SETTING_KEY)
    .catch(() => []);
  const value = rows[0] && rows[0].value;
  return value && typeof value === "object" ? value.fingerprint || null : null;
}

async function runRecovery(prisma, env = process.env) {
  if (!env.PLATFORM_ADMIN_RECOVERY_PASSWORD) return { action: "none" };
  const admin = await prisma.user.findFirst({ where: { role: "platform_admin" }, orderBy: { createdAt: "asc" } });
  const plan = planRecovery({ env, admin, appliedFingerprint: admin ? await readApplied(prisma) : null });

  if (plan.action === "refuse") throw new Error(plan.reason);
  if (plan.action === "already-applied") {
    console.log("Platform admin recovery already applied for this value; nothing changed. Remove PLATFORM_ADMIN_RECOVERY_PASSWORD from Railway Variables.");
    return plan;
  }

  const passwordHash = await bcrypt.hash(env.PLATFORM_ADMIN_RECOVERY_PASSWORD, 12);
  const data = {
    password: passwordHash,
    isActive: true,
    forcePasswordReset: false,
    sessionVersion: { increment: 1 },
  };
  if (plan.resetMfa) Object.assign(data, { mfaEnabled: false, mfaSecret: null });

  await prisma.$transaction([
    prisma.user.update({ where: { id: admin.id }, data }),
    prisma.$executeRawUnsafe(
      `INSERT INTO "PlatformSetting" ("key","value","updatedBy","updatedAt") VALUES ($1,$2::jsonb,'deployment-recovery',CURRENT_TIMESTAMP)
       ON CONFLICT ("key") DO UPDATE SET "value"=EXCLUDED."value","updatedBy"=EXCLUDED."updatedBy","updatedAt"=CURRENT_TIMESTAMP`,
      SETTING_KEY,
      JSON.stringify({ fingerprint: plan.fingerprint, appliedAt: new Date().toISOString(), userId: admin.id }),
    ),
    prisma.auditLog.create({
      data: {
        organizationId: admin.organizationId,
        action: "platform_admin_password_recovery",
        performedBy: "deployment:railway-variable",
        details: JSON.stringify({ userId: admin.id, username: admin.username, sessionsRevoked: true, mfaReset: plan.resetMfa }),
      },
    }),
  ]);
  console.log(
    `Platform admin recovery applied for username "${admin.username}": password replaced, existing sessions revoked${plan.resetMfa ? ", authenticator enrollment cleared" : ""}. Remove PLATFORM_ADMIN_RECOVERY_PASSWORD from Railway Variables after signing in.`,
  );
  return plan;
}

module.exports = { planRecovery, runRecovery, fingerprint, SETTING_KEY, MIN_LENGTH };
