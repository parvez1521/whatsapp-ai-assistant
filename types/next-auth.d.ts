import { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & {
      id: string;
      businessId: string;
      organizationId: string;
      role: import("@/generated/prisma/client").OrganizationRole;
    };
  }

  interface User {
    businessId: string;
    organizationId: string;
    role: import("@/generated/prisma/client").OrganizationRole;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    businessId?: string;
    organizationId?: string;
    role?: import("@/generated/prisma/client").OrganizationRole;
  }
}
