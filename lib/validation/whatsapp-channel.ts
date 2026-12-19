import { z } from "zod";

const metaIdSchema = z.string().trim().regex(/^\d{5,40}$/, "Enter a numeric Meta ID.");
const accessTokenSchema = z.string().min(20).max(4096).regex(/^\S+$/, "Access token must not contain whitespace.");

export const connectWhatsAppChannelSchema = z.object({
  displayName: z.string().trim().max(120).optional().default(""),
  phoneNumberId: metaIdSchema,
  whatsappBusinessAccountId: metaIdSchema,
  accessToken: accessTokenSchema,
});

export const updateWhatsAppChannelCredentialsSchema = z.object({
  displayName: z.string().trim().max(120).optional(),
  phoneNumberId: metaIdSchema,
  whatsappBusinessAccountId: metaIdSchema,
  accessToken: accessTokenSchema,
});

export type ConnectWhatsAppChannelInput = z.infer<typeof connectWhatsAppChannelSchema>;
