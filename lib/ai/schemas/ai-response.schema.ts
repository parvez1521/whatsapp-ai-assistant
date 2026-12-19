import { z } from "zod";

const nullableText = (max: number) => z.preprocess(
  (value) => (typeof value === "string" && ["null", "undefined", ""].includes(value.trim().toLowerCase()) ? null : value),
  z.string().max(max).nullable().optional(),
);

export const aiResponseSchema = z.object({
  replyText: z.string().trim().min(1).max(1200),
  intent: z.preprocess(
    (value) => (typeof value === "string" ? value.trim().toUpperCase() : value),
    z.enum(["FAQ", "PRICING", "BOOKING", "LEAD", "SUPPORT", "OTHER"]).catch("OTHER"),
  ),
  confidence: z.preprocess(
    (value) => (typeof value === "string" && value.trim() !== "" ? Number(value) : value),
    z.number().min(0).max(1),
  ),
  needsHumanFollowUp: z.preprocess(
    (value) => (typeof value === "string" ? value.trim().toLowerCase() === "true" : value),
    z.boolean().catch(false),
  ),
  reason: nullableText(300).default(null),
  leadData: z.object({
    name: nullableText(120),
    serviceNeeded: nullableText(240),
  }).nullable().catch(null),
  bookingData: z.object({
    name: nullableText(120),
    serviceRequested: nullableText(240),
    preferredDateText: nullableText(160),
    preferredTimeText: nullableText(160),
  }).nullable().catch(null),
  sourceChunkIds: z.array(z.string().min(1).max(80)).max(8).catch([]),
  language: z.preprocess(
    (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
    z.enum(["en", "hi", "hinglish"]).catch("hinglish"),
  ),
});

export type AIResponse = z.infer<typeof aiResponseSchema>;
