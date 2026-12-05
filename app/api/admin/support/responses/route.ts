import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { supportStaff, noStore } from "@/lib/supportAdmin";
import { cleanText } from "@/lib/support";

// Saved responses (canned replies) shared by the platform support team.
export async function GET(request: Request) {
  const ctx = await supportStaff(request);
  if ("response" in ctx) return ctx.response;
  const responses = await prisma.supportSavedResponse.findMany({ orderBy: { title: "asc" } });
  return NextResponse.json({ responses }, { headers: noStore });
}

export async function POST(request: Request) {
  const ctx = await supportStaff(request, { write: true });
  if ("response" in ctx) return ctx.response;
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const title = cleanText(body?.title, 120), text = cleanText(body?.body, 8000);
  if (!title || !text) return NextResponse.json({ error: "Add a name and the response text." }, { status: 400 });
  const response = await prisma.supportSavedResponse.create({ data: { id: randomUUID(), title, body: text, createdBy: ctx.staff.id } });
  return NextResponse.json({ response }, { status: 201, headers: noStore });
}

export async function PATCH(request: Request) {
  const ctx = await supportStaff(request, { write: true });
  if ("response" in ctx) return ctx.response;
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const id = cleanText(body?.id, 100), title = cleanText(body?.title, 120), text = cleanText(body?.body, 8000);
  if (!id || !title || !text) return NextResponse.json({ error: "Add a name and the response text." }, { status: 400 });
  const changed = await prisma.supportSavedResponse.updateMany({ where: { id }, data: { title, body: text } });
  if (!changed.count) return NextResponse.json({ error: "Saved response not found." }, { status: 404 });
  return NextResponse.json({ success: true }, { headers: noStore });
}

export async function DELETE(request: Request) {
  const ctx = await supportStaff(request, { write: true });
  if ("response" in ctx) return ctx.response;
  const id = cleanText(new URL(request.url).searchParams.get("id"), 100);
  const removed = id ? await prisma.supportSavedResponse.deleteMany({ where: { id } }) : { count: 0 };
  if (!removed.count) return NextResponse.json({ error: "Saved response not found." }, { status: 404 });
  return NextResponse.json({ success: true }, { headers: noStore });
}
