import { z } from "zod";

const timestamp = z.string().regex(/^\d{1,12}$/).optional();

const mediaObject = z.object({
  id: z.string().optional(),
  mime_type: z.string().optional(),
  caption: z.string().optional(),
  filename: z.string().optional(),
  voice: z.boolean().optional(),
}).passthrough();

export const whatsappWebhookSchema = z.object({
  object: z.string(),
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            metadata: z.object({ phone_number_id: z.string().optional() }).optional(),
            contacts: z.array(z.object({
              wa_id: z.string(),
              profile: z.object({ name: z.string().optional() }).optional(),
            })).optional(),
            messages: z.array(z.object({
              id: z.string(),
              from: z.string(),
              timestamp,
              type: z.string().default("text"),
              text: z.object({ body: z.string().optional() }).optional(),
              audio: mediaObject.optional(),
              image: mediaObject.optional(),
              video: mediaObject.optional(),
              document: mediaObject.optional(),
              sticker: mediaObject.optional(),
              location: z.object({
                latitude: z.number().optional(),
                longitude: z.number().optional(),
                name: z.string().optional(),
                address: z.string().optional(),
              }).passthrough().optional(),
              contacts: z.array(z.object({
                name: z.object({ formatted_name: z.string().optional() }).passthrough().optional(),
              }).passthrough()).optional(),
              interactive: z.object({
                type: z.string().optional(),
                button_reply: z.object({ id: z.string().optional(), title: z.string().optional() }).passthrough().optional(),
                list_reply: z.object({ id: z.string().optional(), title: z.string().optional(), description: z.string().optional() }).passthrough().optional(),
              }).passthrough().optional(),
              button: z.object({ text: z.string().optional(), payload: z.string().optional() }).passthrough().optional(),
              reaction: z.object({ emoji: z.string().optional() }).passthrough().optional(),
            }).passthrough()).optional(),
            statuses: z.array(z.object({
              id: z.string(),
              status: z.string(),
              recipient_id: z.string().optional(),
              timestamp,
              errors: z.array(z.object({ code: z.number().optional() }).passthrough()).optional(),
            })).optional(),
          }).passthrough(),
        }).passthrough(),
      ),
    }).passthrough(),
  ),
}).passthrough();
