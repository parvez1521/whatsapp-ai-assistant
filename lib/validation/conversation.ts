import { z } from "zod";

export const assignConversationSchema = z.object({
  // User IDs may be Prisma CUIDs or UUIDs from external identity/bootstrap paths.
  assignedToUserId: z.union([z.string().cuid(), z.string().uuid()]).nullable(),
});

export const updateConversationStatusSchema = z.object({
  status: z.enum(["OPEN", "NEEDS_HUMAN", "CLOSED"]).optional(),
  autoReplyPaused: z.boolean().optional(),
}).refine((value) => value.status !== undefined || value.autoReplyPaused !== undefined);
