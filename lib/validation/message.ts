import { z } from "zod";

export const manualWhatsAppReplySchema = z.object({
  clientRequestId: z.string().uuid(),
  content: z.string().trim().min(1).max(4096),
});
