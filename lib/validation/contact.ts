import { z } from "zod";

export const contactTagSchema = z.object({
  name: z.string().trim().min(1).max(48),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
}).strict();

export const contactTagUpdateSchema = contactTagSchema.partial().refine((input) => Object.keys(input).length > 0, "Provide a tag field to update.").strict();

export const contactTagAssignmentSchema = z.object({
  contactId: z.string().min(1).max(64),
  tagId: z.string().min(1).max(64),
}).strict();
