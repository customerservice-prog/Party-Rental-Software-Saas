import { NextResponse } from "next/server";
import { getCurrentOrganization } from "@/lib/tenant";
import { storefrontHiddenFromPublic } from "@/lib/storefrontVisibility";
import { tenantMutationOriginAllowed } from "@/lib/tenantMutationOrigin";
import { prisma } from "@/lib/prisma";
import { INQUIRY_LIMITS, inquirySchema } from "@/lib/websiteInquiry";

// A visitor's question from a rental company's own website. Stored only for
// that company (resolved from the sanitized host/path routing), rate limited,
// and safe to retry with the same request id.
const MAX_BYTES = 16000;
const reply = (data: unknown, status = 200, headers?: Record<string, string>) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function POST(request: Request) {
  const organization = await getCurrentOrganization();
  if (!organization || await storefrontHiddenFromPublic(organization)) return reply({ error: "This website isn't accepting questions right now." }, 404);
  if (!tenantMutationOriginAllowed(request, organization)) return reply({ error: "Send your question from this website's form." }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return reply({ error: "Send the form as JSON." }, 415);
  const text = await request.text().catch(() => "");
  if (!text || text.length > MAX_BYTES) return reply({ error: "Your message is too long." }, 413);
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return reply({ error: "Enter your question." }, 400); }
  const parsed = inquirySchema.safeParse(raw);
  if (!parsed.success) return reply({ error: "Enter your name, a valid email and a message of at least 10 characters." }, 400);
  const { requestId, name, email, phone, eventDate, message, website } = parsed.data;
  if (website) return reply({ error: "The form couldn't be accepted. Please try again." }, 400);
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `inquiry:${organization.id}`);
      const existing = await tx.websiteInquiry.findUnique({ where: { id: requestId } });
      if (existing) return existing.organizationId === organization.id && existing.email === email && existing.message === message ? "saved" : "conflict";
      const since = new Date(Date.now() - 60 * 60 * 1000);
      const [mine, all] = await Promise.all([
        tx.websiteInquiry.count({ where: { organizationId: organization.id, email, createdAt: { gte: since } } }),
        tx.websiteInquiry.count({ where: { organizationId: organization.id, createdAt: { gte: since } } }),
      ]);
      if (mine >= INQUIRY_LIMITS.perEmailPerHour || all >= INQUIRY_LIMITS.perBusinessPerHour) return "limited";
      await tx.websiteInquiry.create({ data: { id: requestId, organizationId: organization.id, name, email, phone: phone || null, eventDate: eventDate || null, message, status: "new" } });
      return "saved";
    });
    if (result === "limited") return reply({ error: "Too many questions were sent recently. Please call or try again later." }, 429, { "Retry-After": "3600" });
    if (result === "conflict") return reply({ error: "This form was already used. Reload the page to send another question." }, 409);
    return reply({ received: true }, 201);
  } catch (error) {
    console.error("Website inquiry storage failed", error instanceof Error ? error.name : "unknown");
    return reply({ error: "We couldn't confirm your question was received. Please try again." }, 503);
  }
}
