import { randomUUID } from "crypto";
import { SUPPORT_LIMITS } from "./support";

// Screenshots only. The type is decided from the file's own bytes, never from
// the browser-supplied name or MIME type, and served back with that type.
const SIGNATURES: { type: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { type: "image/png", ext: "png", test: (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { type: "image/jpeg", ext: "jpg", test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: "image/gif", ext: "gif", test: (b) => b.length > 6 && b.subarray(0, 6).toString("ascii").startsWith("GIF8") },
  { type: "image/webp", ext: "webp", test: (b) => b.length > 12 && b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP" },
];

export function detectImageType(buffer: Buffer) {
  return SIGNATURES.find((s) => s.test(buffer)) || null;
}

export function safeFileName(name: string, ext: string) {
  const base = name.replace(/\.[^.]*$/, "").replace(/[^a-zA-Z0-9 _-]+/g, "").trim().slice(0, 60) || "screenshot";
  return base + "." + ext;
}

export type PreparedAttachment = { id: string; fileName: string; contentType: string; size: number; data: Buffer };

export class AttachmentError extends Error {}

// Accepts File-like objects from Request.formData().
export async function prepareAttachments(files: unknown[]): Promise<PreparedAttachment[]> {
  const real = files.filter((f): f is File => typeof f === "object" && f !== null && "arrayBuffer" in f && typeof (f as File).size === "number" && (f as File).size > 0);
  if (real.length > SUPPORT_LIMITS.attachmentsPerMessage) throw new AttachmentError(`Attach up to ${SUPPORT_LIMITS.attachmentsPerMessage} screenshots per message.`);
  const out: PreparedAttachment[] = [];
  for (const file of real) {
    if (file.size > SUPPORT_LIMITS.attachmentBytes) throw new AttachmentError("Each screenshot must be 2 MB or smaller.");
    const data = Buffer.from(await file.arrayBuffer());
    if (data.length > SUPPORT_LIMITS.attachmentBytes) throw new AttachmentError("Each screenshot must be 2 MB or smaller.");
    const kind = detectImageType(data);
    if (!kind) throw new AttachmentError("Screenshots must be PNG, JPG, GIF or WebP images.");
    out.push({ id: randomUUID(), fileName: safeFileName(file.name || "screenshot", kind.ext), contentType: kind.type, size: data.length, data });
  }
  return out;
}

export function attachmentResponse(row: { fileName: string; contentType: string; data: Uint8Array | Buffer }) {
  const body = Buffer.from(row.data);
  return new Response(body, {
    headers: {
      "Content-Type": row.contentType,
      "Content-Length": String(body.length),
      "Content-Disposition": `inline; filename="${row.fileName.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
    },
  });
}
