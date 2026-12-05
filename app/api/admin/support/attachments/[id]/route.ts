import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { supportStaff } from "@/lib/supportAdmin";
import { attachmentResponse } from "@/lib/supportAttachments";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await supportStaff(request);
  if ("response" in ctx) return ctx.response;
  const { id } = await params;
  const row = await prisma.supportAttachment.findUnique({ where: { id } });
  if (!row) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return attachmentResponse(row);
}
