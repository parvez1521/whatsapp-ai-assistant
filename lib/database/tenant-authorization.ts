import type { OrganizationRole } from "@/generated/prisma/client";

export type TenantContext = Readonly<{
  userId: string;
  organizationId: string;
  businessId: string;
  role: OrganizationRole;
}>;

/** Shared tenant identifiers accepted by repositories; actor-specific authority stays in its caller. */
export type TenantBusinessScope = Readonly<{ organizationId: string; businessId: string }>;

/** Worker scope can only be constructed from a persisted, currently leased job or channel row. */
export type WorkerTenantContext = TenantBusinessScope & Readonly<{
  channelId: string;
  leaseId?: string;
  leaseAt?: Date;
}>;

export class TenantContextError extends Error {
  constructor(message = "Tenant access is not available.") {
    super(message);
    this.name = "TenantContextError";
  }
}

