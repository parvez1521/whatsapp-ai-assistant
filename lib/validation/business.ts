import { z } from "zod";

export const businessProfileSchema = z.object({
  name: z.string().min(2).max(120),
  category: z.string().min(2).max(80),
  timezone: z.string().min(2).max(64),
  phoneNumber: z.string().max(40).optional().or(z.literal("")),
  location: z.string().max(255).optional().or(z.literal("")),
});

export const botSettingSchema = z.object({
  openingHours: z.string().max(3000).optional().or(z.literal("")),
  servicesOffered: z.string().max(5000).optional().or(z.literal("")),
  pricingNotes: z.string().max(3000).optional().or(z.literal("")),
  toneOfVoice: z.string().max(160).optional().or(z.literal("")),
  businessDescription: z.string().max(2000).optional().or(z.literal("")),
  responseLanguage: z.enum(["AUTO", "ENGLISH", "HINDI", "HINGLISH"]).default("AUTO"),
  responseStyle: z.enum(["PROFESSIONAL", "FRIENDLY", "CASUAL", "FORMAL", "CONCISE"]).default("FRIENDLY"),
  customInstructions: z.string().max(1500).optional().or(z.literal("")),
  greetingMessage: z.string().max(300).optional().or(z.literal("")),
  fallbackMessage: z.string().max(500).optional().or(z.literal("")),
  maxResponseLength: z.coerce.number().int().min(80).max(600).default(400),
  escalationMessage: z.string().min(10).max(500),
  leadCaptureEnabled: z.boolean(),
  bookingCaptureEnabled: z.boolean(),
  autoReplyEnabled: z.boolean(),
});

export const faqSchema = z.object({
  id: z.string().cuid().optional(),
  question: z.string().min(5).max(300),
  answer: z.string().min(5).max(2000),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const businessHolidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  isClosedAllDay: z.boolean(),
  openTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().or(z.literal("")),
  closeTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().or(z.literal("")),
  recursAnnually: z.boolean().default(false),
  isActive: z.boolean().default(true),
}).strict().superRefine((value, ctx) => {
  const date = new Date(`${value.date}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value.date) ctx.addIssue({ code: "custom", path: ["date"], message: "Choose a valid calendar date." });
  if (value.isClosedAllDay && (value.openTime || value.closeTime)) ctx.addIssue({ code: "custom", path: ["openTime"], message: "Closed holidays cannot have opening hours." });
  if (!value.isClosedAllDay && (!value.openTime || !value.closeTime)) ctx.addIssue({ code: "custom", path: ["openTime"], message: "Add both opening and closing times for a custom holiday schedule." });
});

export type BusinessProfileInput = z.infer<typeof businessProfileSchema>;
export type BotSettingInput = z.infer<typeof botSettingSchema>;
export type FAQInput = z.infer<typeof faqSchema>;
export type BusinessHolidayInput = z.infer<typeof businessHolidaySchema>;
