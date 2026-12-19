-- Add the organization model without removing or rewriting any existing business data.
CREATE TYPE "OrganizationRole" AS ENUM ('OWNER', 'ADMIN', 'AGENT');

CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OrganizationMember" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "OrganizationRole" NOT NULL DEFAULT 'AGENT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OrganizationMember_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Business" ADD COLUMN "organizationId" TEXT;

-- Backfill one organization per existing business and retain its owner as OWNER.
INSERT INTO "Organization" ("id", "name", "createdAt", "updatedAt")
SELECT 'org_' || b."id", b."name", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Business" AS b;

INSERT INTO "OrganizationMember" ("id", "organizationId", "userId", "role", "createdAt", "updatedAt")
SELECT 'member_' || b."id", 'org_' || b."id", b."ownerUserId", 'OWNER', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Business" AS b;

UPDATE "Business" AS b SET "organizationId" = 'org_' || b."id";
ALTER TABLE "Business" ALTER COLUMN "organizationId" SET NOT NULL;

ALTER TABLE "Business" DROP CONSTRAINT "Business_ownerUserId_fkey";
DROP INDEX "Business_ownerUserId_key";
ALTER TABLE "Business" DROP COLUMN "ownerUserId";

ALTER TABLE "Conversation" ADD COLUMN "assignedToUserId" TEXT;

CREATE INDEX "Organization_name_idx" ON "Organization"("name");
CREATE INDEX "OrganizationMember_userId_createdAt_idx" ON "OrganizationMember"("userId", "createdAt");
CREATE UNIQUE INDEX "OrganizationMember_organizationId_userId_key" ON "OrganizationMember"("organizationId", "userId");
CREATE UNIQUE INDEX "Business_organizationId_key" ON "Business"("organizationId");
CREATE INDEX "Conversation_assignedToUserId_lastMessageAt_idx" ON "Conversation"("assignedToUserId", "lastMessageAt" DESC);

ALTER TABLE "OrganizationMember"
  ADD CONSTRAINT "OrganizationMember_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OrganizationMember"
  ADD CONSTRAINT "OrganizationMember_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Business"
  ADD CONSTRAINT "Business_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Conversation"
  ADD CONSTRAINT "Conversation_assignedToUserId_fkey"
  FOREIGN KEY ("assignedToUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
