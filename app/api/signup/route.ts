import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { TRIAL_DAYS } from "@/lib/plans";
import { buildDefaultSections } from "@/lib/websiteSections";
import { TENANT_SLUG_MAX, tenantSlugProblem } from "@/lib/tenantSlug";
import { normalizeRequestedDomain } from "@/lib/tenantDomainRequest";
import { requireFirstWebsitePublication, createSignupDomainRequest } from "@/lib/newTenantLaunch";

const signupSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .min(3)
    .max(TENANT_SLUG_MAX)
    .regex(/^[a-z0-9-]+$/, "Slug must be lowercase letters, numbers, and dashes only"),
  ownerName: z.string().trim().min(2).max(120),
  username: z.string().trim().min(3).max(60).regex(/^[A-Za-z0-9._@-]+$/, "Use letters, numbers, dots, dashes, underscores or @"),
  password: z.string().min(8).max(200),
  contactEmail: z.string().trim().max(254).email(),
  requestedDomain: z.string().trim().max(260).optional(),
});

// Public signup limits: a few new companies per network per hour and a
// platform-wide ceiling. The network is stored only as a salted hash.
const SIGNUPS_PER_NETWORK_PER_HOUR = 3;
const SIGNUPS_PER_HOUR = 30;
const clientIp = (req: Request) => (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || (req.headers.get("x-real-ip") || "").trim() || "unknown";
const networkKey = (req: Request) => createHash("sha256").update("signup:" + (process.env.NEXTAUTH_SECRET || "") + ":" + clientIp(req)).digest("hex").slice(0, 32);

// Starter staff roles created automatically for every new organization.
// These are just editable presets (an owner can rename, reassign
// permissions, or delete them at any time from Dashboard > Roles) - they
// exist so an owner inviting their first staff member isn't forced to
// build a permission set from scratch. Owners themselves never need a
// TenantRole; they implicitly have every permission (see lib/permissions.ts).
const DEFAULT_TENANT_ROLES: { name: string; slug: string; permissions: string[] }[] = [
  {
    name: "Manager",
    slug: "manager",
    permissions: [
      "orders.view",
      "orders.manage",
      "orders.export",
      "customers.view",
      "customers.manage",
      "customers.message",
      "inventory.view",
      "inventory.manage",
      "drivers.view",
      "drivers.manage",
      "reports.view",
      "coupons.manage",
    ],
  },
  {
    name: "Front Desk",
    slug: "front-desk",
    permissions: [
      "orders.view",
      "orders.manage",
      "customers.view",
      "customers.manage",
      "customers.message",
      "inventory.view",
    ],
  },
  {
    name: "Driver",
    slug: "driver",
    permissions: ["orders.view", "drivers.view"],
  },
];

export async function POST(req: Request) {
  const body = await req.json().catch(()=>null);
  const parsed = signupSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { businessName, slug, ownerName, username, password, contactEmail } =
    parsed.data;

  const requestedDomain=normalizeRequestedDomain(parsed.data.requestedDomain);
  if(parsed.data.requestedDomain&&!requestedDomain)return NextResponse.json({error:"Enter a valid external domain name you control, or leave it blank."},{status:400});

  const slugProblem = tenantSlugProblem(slug);
  if (slugProblem) return NextResponse.json({ error: "Business address: " + slugProblem }, { status: 400 });

  const existing = await prisma.organization.findUnique({ where: { slug } });
  if (existing) {
    return NextResponse.json(
      { error: "That subdomain is already taken. Please choose another." },
      { status: 409 }
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const trialEndsAt = new Date();
  trialEndsAt.setDate(trialEndsAt.getDate() + TRIAL_DAYS);

  const network = networkKey(req);
  const created = await prisma.$transaction(async (tx) => {
   // Serialize the low-volume public signup gate across instances.
   await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(hashtext($1))", "platform-public-signup");
   const since = new Date(Date.now() - 60 * 60 * 1000);
   const [fromNetwork, total] = await Promise.all([
    tx.auditLog.count({ where: { action: "tenant.signup", createdAt: { gte: since }, details: { contains: network } } }),
    tx.auditLog.count({ where: { action: "tenant.signup", createdAt: { gte: since } } }),
   ]);
   if (fromNetwork >= SIGNUPS_PER_NETWORK_PER_HOUR || total >= SIGNUPS_PER_HOUR) return null;
   if (await tx.organization.findUnique({ where: { slug }, select: { id: true } })) return "taken" as const;
  const organization = await tx.organization.create({
    data: {
      name: businessName,
      slug,
      contactEmail,
      planTier: "starter",
      status: "trial",
      trialEndsAt,
      users: {
        create: {
          name: ownerName,
          username,
          password: passwordHash,
          role: "owner",
        },
      },
      website: { create: { draftSections: JSON.stringify(buildDefaultSections({ name: businessName })) } },
      subscription: {
        create: {
          planTier: "starter",
          status: "trialing",
        },
      },
      tenantRoles: {
        create: DEFAULT_TENANT_ROLES.map((role) => ({
          name: role.name,
          slug: role.slug,
          permissions: role.permissions,
          isSystem: true,
        })),
      },
    },
    include:{users:{where:{role:"owner"},select:{id:true,name:true},take:1}},
  });
   await requireFirstWebsitePublication(tx,organization.id,"public-signup");
   if(requestedDomain){const owner=organization.users[0];if(!owner)throw new Error("New tenant owner missing");await createSignupDomainRequest(tx,{organizationId:organization.id,ownerId:owner.id,ownerName:owner.name,hostname:requestedDomain});}

   await tx.auditLog.create({ data: { organizationId: organization.id, action: "tenant.signup", performedBy: "public-signup", details: JSON.stringify({ network, slug: organization.slug }) } });
   return organization;
  }, { isolationLevel: "ReadCommitted", timeout: 10000 });

  if (created === null) return NextResponse.json({ error: "Too many new accounts were created from this network recently. Please try again in an hour or contact us." }, { status: 429, headers: { "Retry-After": "3600" } });
  if (created === "taken") return NextResponse.json({ error: "That subdomain is already taken. Please choose another." }, { status: 409 });

  return NextResponse.json({
    organizationId: created.id,
    slug: created.slug,
  });
}
