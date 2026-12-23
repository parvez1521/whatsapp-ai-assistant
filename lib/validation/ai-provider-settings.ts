import { z } from "zod";

import { isCatalogModel } from "@/lib/ai/providers/free-model-catalog";

export const aiProviderSettingInputSchema = z
  .object({
    provider: z.string().trim().min(1).max(40),
    model: z.string().trim().min(1).max(160),
    /** Omit to keep the stored key; send clearKey to remove it. Never echoed back. */
    apiKey: z.string().trim().min(8).max(512).optional(),
    clearKey: z.boolean().optional().default(false),
    enabled: z.boolean(),
    priority: z.number().int().min(1).max(999),
  })
  .refine((value) => isCatalogModel(value.provider, value.model), {
    message: "Provider/model is not in the free-model catalog.",
    path: ["model"],
  })
  .refine((value) => !(value.apiKey && value.clearKey), {
    message: "Send either a new API key or clearKey, not both.",
    path: ["apiKey"],
  });

export const aiProviderSettingDeleteSchema = z
  .object({
    provider: z.string().trim().min(1).max(40),
    model: z.string().trim().min(1).max(160),
  })
  .refine((value) => isCatalogModel(value.provider, value.model), {
    message: "Provider/model is not in the free-model catalog.",
    path: ["model"],
  });

export type AIProviderSettingInput = z.infer<typeof aiProviderSettingInputSchema>;
