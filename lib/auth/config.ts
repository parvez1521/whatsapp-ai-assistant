import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { resolveVerifiedOrganization } from "@/lib/database/tenant-context";
import { withVerifiedUserContext } from "@/lib/database/user-context";
import { env } from "@/lib/env";
import { verifyPassword } from "@/lib/auth/password";
import { checkRateLimit } from "@/lib/rate-limit";
import { signInSchema } from "@/lib/validation/auth";

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/sign-in",
  },
  secret: env.NEXTAUTH_SECRET,
  providers: [
    CredentialsProvider({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = signInSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        const rateLimit = await checkRateLimit({
          key: `signin:${parsed.data.email.toLowerCase()}`,
          max: env.RATE_LIMIT_MAX_AUTH_ATTEMPTS,
          windowMs: env.RATE_LIMIT_WINDOW_MS,
        });

        if (!rateLimit.success) {
          return null;
        }

        const [user] = await prisma.$queryRaw<Array<{ id: string; email: string; name: string | null; password_hash: string }>>(Prisma.sql`
          SELECT id, email, name, password_hash FROM public.lookup_user_for_auth(${parsed.data.email.toLowerCase()})
        `);

        if (!user) {
          return null;
        }

        const isValid = await verifyPassword(parsed.data.password, user.password_hash);
        if (!isValid) {
          return null;
        }

        const membership = await withVerifiedUserContext(user.id, async (tx) => {
          const first = await tx.organizationMember.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "asc" }, select: { organizationId: true } });
          return first ? resolveVerifiedOrganization(tx, user.id, first.organizationId) : null;
        });

        if (!membership?.organization.business) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name ?? membership.organization.business.name,
          businessId: membership.organization.business.id,
          organizationId: membership.organizationId,
          role: membership.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user?.organizationId && user.businessId && user.role) {
        token.organizationId = user.organizationId;
        token.businessId = user.businessId;
        token.role = user.role;
      }

      const requestedOrganizationId =
        trigger === "update" && typeof session?.organizationId === "string" ? session.organizationId : null;

      if (token.sub && requestedOrganizationId) {
        const membership = await withVerifiedUserContext(token.sub, (tx) => resolveVerifiedOrganization(tx, token.sub!, requestedOrganizationId));

        if (membership?.organization.business) {
          token.organizationId = membership.organizationId;
          token.businessId = membership.organization.business.id;
          token.role = membership.role;
        } else {
          delete token.organizationId;
          delete token.businessId;
          delete token.role;
        }
      } else if (token.sub && !token.organizationId) {
        // Refresh pre-migration JWTs by resolving the user's first membership.
        const membership = await withVerifiedUserContext(token.sub, async (tx) => {
          const first = await tx.organizationMember.findFirst({ where: { userId: token.sub! }, orderBy: { createdAt: "asc" }, select: { organizationId: true } });
          return first ? resolveVerifiedOrganization(tx, token.sub!, first.organizationId) : null;
        });

        if (membership?.organization.business) {
          token.organizationId = membership.organizationId;
          token.businessId = membership.organization.business.id;
          token.role = membership.role;
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub && token.businessId && token.organizationId && token.role) {
        session.user.id = token.sub;
        session.user.businessId = token.businessId;
        session.user.organizationId = token.organizationId;
        session.user.role = token.role;
      }

      return session;
    },
  },
};
