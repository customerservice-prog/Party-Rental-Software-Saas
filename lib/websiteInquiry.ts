import { z } from "zod";

// A question sent from a rental company's own website. Stored for that
// company's team to follow up; no message is sent automatically.
export const INQUIRY_LIMITS = { perEmailPerHour: 3, perBusinessPerHour: 30 } as const;

const dateOnly = /^\d{4}-\d{2}-\d{2}$/;
export const inquirySchema = z.object({
  requestId: z.string().uuid(),
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254).transform((v) => v.toLowerCase()),
  phone: z.string().trim().max(40).regex(/^[0-9+().\-\s]*$/).optional().default(""),
  eventDate: z.string().trim().refine((v) => v === "" || (dateOnly.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z"))), "date").optional().default(""),
  message: z.string().trim().min(10).max(4000),
  website: z.string().max(200).optional().default(""),
}).strict();

export type InquiryInput = z.infer<typeof inquirySchema>;
export const INQUIRY_STATUSES = ["new", "reviewed"] as const;
