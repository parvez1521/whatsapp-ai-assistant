import { z } from "zod";

export const aiResponseSchema = z.object({
  replyText: z.string().trim().min(1).max(1200),
  intent: z.enum(["FAQ", "PRICING", "BOOKING", "LEAD", "SUPPORT", "OTHER"]),
  confidence: z.number().min(0).max(1),
  needsHumanFollowUp: z.boolean(),
  reason: z.string().max(300).nullable(),
  leadData: z.object({
    name: z.string().max(120).nullable().optional(),
    serviceNeeded: z.string().max(240).nullable().optional(),
  }).nullable(),
  bookingData: z.object({
    name: z.string().max(120).nullable().optional(),
    serviceRequested: z.string().max(240).nullable().optional(),
    preferredDateText: z.string().max(160).nullable().optional(),
    preferredTimeText: z.string().max(160).nullable().optional(),
  }).nullable(),
  sourceChunkIds: z.array(z.string().min(1).max(80)).max(8),
  language: z.enum(["en", "hi", "hinglish"]),
}).strict();

export type AIResponse = z.infer<typeof aiResponseSchema>;
