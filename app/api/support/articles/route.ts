import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { supportViewer } from "@/lib/supportTenant";
import { cleanText } from "@/lib/support";

// Published platform help articles (no tenant data).
export async function GET(request: Request) {
  const ctx = await supportViewer(request);
  if ("response" in ctx) return ctx.response;
  const q = cleanText(new URL(request.url).searchParams.get("q"), 100);
  const articles = await prisma.supportArticle.findMany({
    where: { published: true, ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { summary: { contains: q, mode: "insensitive" } }, { body: { contains: q, mode: "insensitive" } }] } : {}) },
    orderBy: [{ category: "asc" }, { title: "asc" }], take: 100,
    select: { id: true, slug: true, title: true, category: true, summary: true, body: true, updatedAt: true },
  });
  return NextResponse.json({ articles }, { headers: { "Cache-Control": "private, no-store" } });
}
