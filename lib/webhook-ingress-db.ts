import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/lib/env";

let client: PrismaClient | undefined;

export function getWebhookIngressDatabase() {
  if (!env.WEBHOOK_INGRESS_DATABASE_URL) throw new Error("WEBHOOK_INGRESS_DATABASE_URL is required for webhook ingress.");
  if (!client) {
    const adapter = new PrismaPg({ connectionString: env.WEBHOOK_INGRESS_DATABASE_URL, max: 2, connectionTimeoutMillis: 5_000 });
    client = new PrismaClient({ adapter, log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"] });
  }
  return client;
}
