import { z } from "zod";

export const knowledgeSchema = z.object({
  title: z.string().trim().min(1).max(160),
  category: z.string().trim().max(80).nullable().optional(),
  sourceType: z.enum(["TEXT", "BUSINESS_INFO", "SERVICE", "PRODUCT", "PRICING", "POLICY", "HOURS", "MARKDOWN", "TXT"]),
  content: z.string().trim().min(1).max(100_000),
  enabled: z.boolean().default(true),
});

export const knowledgePatchSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  category: z.string().trim().max(80).nullable().optional(),
  content: z.string().trim().min(1).max(100_000).optional(),
  enabled: z.boolean().optional(),
});
