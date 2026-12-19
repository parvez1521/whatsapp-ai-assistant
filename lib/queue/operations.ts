import { env } from "@/lib/env";

export function isOperationsAdmin(userId: string) {
  return env.OPERATIONS_ADMIN_USER_IDS.split(",").map((id) => id.trim()).filter(Boolean).includes(userId);
}
