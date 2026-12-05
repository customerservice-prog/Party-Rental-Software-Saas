import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { supportStaff, noStore } from "@/lib/supportAdmin";
import { cleanText, isSupportCategory } from "@/lib/support";

function slugify(v: string) { return v.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80); }
function fields(body: Record<string, unknown>) {
  const title = cleanText(body.title, 160), summary = cleanText(body.summary, 400), text = cleanText(body.body, 20000), category = body.category;
  if (!title || !summary || !text || !isSupportCategory(category)) return null;
  return { title, summary, body: text, category, published: body.published === true };
}

export async function GET(request: Request) {
  const ctx = await supportStaff(request);
  if ("response" in ctx) return ctx.response;
  const articles = await prisma.supportArticle.findMany({ orderBy: [{ published: "desc" }, { category: "asc" }, { title: "asc" }] });
  return NextResponse.json({ articles }, { headers: noStore });
}

export async function POST(request: Request) {
  const ctx = await supportStaff(request, { write: true });
  if ("response" in ctx) return ctx.response;
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const data = body && fields(body);
  if (!data) return NextResponse.json({ error: "Add a title, summary, category and article text." }, { status: 400 });
  let slug = slugify(data.title) || "article";
  if (await prisma.supportArticle.findUnique({ where: { slug } })) slug = slug + "-" + randomUUID().slice(0, 6);
  const article = await prisma.supportArticle.create({ data: { id: randomUUID(), slug, createdBy: ctx.staff.id, ...data } });
  await prisma.auditLog.create({ data: { organizationId: null, performedBy: ctx.staff.id, action: "platform.support.article_created", details: JSON.stringify({ articleId: article.id, slug, published: data.published }) } });
  return NextResponse.json({ article }, { status: 201, headers: noStore });
}

export async function PATCH(request: Request) {
  const ctx = await supportStaff(request, { write: true });
  if ("response" in ctx) return ctx.response;
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const id = cleanText(body?.id, 100), data = body && fields(body);
  if (!id || !data) return NextResponse.json({ error: "Add a title, summary, category and article text." }, { status: 400 });
  const changed = await prisma.supportArticle.updateMany({ where: { id }, data });
  if (!changed.count) return NextResponse.json({ error: "Article not found." }, { status: 404 });
  await prisma.auditLog.create({ data: { organizationId: null, performedBy: ctx.staff.id, action: "platform.support.article_updated", details: JSON.stringify({ articleId: id, published: data.published }) } });
  return NextResponse.json({ success: true }, { headers: noStore });
}

export async function DELETE(request: Request) {
  const ctx = await supportStaff(request, { write: true });
  if ("response" in ctx) return ctx.response;
  const id = cleanText(new URL(request.url).searchParams.get("id"), 100);
  const removed = id ? await prisma.supportArticle.deleteMany({ where: { id } }) : { count: 0 };
  if (!removed.count) return NextResponse.json({ error: "Article not found." }, { status: 404 });
  await prisma.auditLog.create({ data: { organizationId: null, performedBy: ctx.staff.id, action: "platform.support.article_deleted", details: JSON.stringify({ articleId: id }) } });
  return NextResponse.json({ success: true }, { headers: noStore });
}
