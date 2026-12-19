import type { TenantBusinessScope } from "@/lib/database/tenant-authorization";
import { withTenantContext } from "@/lib/database/tenant-context";
import { createAIStorage } from "@/lib/ai/services/ai-storage";

export function createSessionAIStorage(expected: TenantBusinessScope) {
  return createAIStorage(async (operation) => {
    const value = await withTenantContext({}, operation);
    if (value === null) throw new Error("Tenant membership is no longer available.");
    return value;
  }, expected);
}
