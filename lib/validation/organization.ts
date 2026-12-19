import { z } from "zod";

export const organizationProfileSchema = z.object({
  name: z.string().trim().min(2).max(120),
});

export const addOrganizationMemberSchema = z.object({
  email: z.string().trim().email().max(254),
  role: z.enum(["ADMIN", "AGENT"]),
});

export const updateOrganizationMemberSchema = z.object({
  role: z.enum(["ADMIN", "AGENT"]),
});

export type AssignableOrganizationRole = z.infer<typeof addOrganizationMemberSchema>["role"];
