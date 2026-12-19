import { describe, expect, it } from "vitest";
import { assignConversationSchema } from "./conversation";

describe("conversation assignment input", () => {
  it("accepts both Prisma CUID and UUID user identifiers", () => {
    expect(assignConversationSchema.safeParse({ assignedToUserId: "clh2s3t4u0000abcde1234567" }).success).toBe(true);
    expect(assignConversationSchema.safeParse({ assignedToUserId: "5d74eb96-75f0-47ba-8fe7-7bf148cc484d" }).success).toBe(true);
  });

  it("keeps unassignment explicit and rejects malformed identifiers", () => {
    expect(assignConversationSchema.safeParse({ assignedToUserId: null }).success).toBe(true);
    expect(assignConversationSchema.safeParse({ assignedToUserId: "arbitrary" }).success).toBe(false);
  });
});
