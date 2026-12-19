import type { OrganizationRole } from "@/generated/prisma/client";

export type Permission =
  | "manageOrganization"
  | "manageMembers"
  | "manageBusinessSettings"
  | "manageWhatsApp"
  | "manageKnowledge"
  | "viewAnalytics"
  | "viewLeads"
  | "manageConversations"
  | "assignConversations"
  | "manageAutomations"
  | "manageContactTags";

const ROLE_PERMISSIONS: Record<OrganizationRole, ReadonlySet<Permission>> = {
  OWNER: new Set([
    "manageOrganization",
    "manageMembers",
    "manageBusinessSettings",
    "manageWhatsApp",
    "manageKnowledge",
    "viewAnalytics",
    "viewLeads",
    "manageConversations",
    "assignConversations",
    "manageAutomations",
    "manageContactTags",
  ]),
  ADMIN: new Set([
    "manageMembers",
    "manageBusinessSettings",
    "manageWhatsApp",
    "manageKnowledge",
    "viewAnalytics",
    "viewLeads",
    "manageConversations",
    "assignConversations",
    "manageAutomations",
    "manageContactTags",
  ]),
  AGENT: new Set(["manageConversations"]),
};

export function hasPermission(role: OrganizationRole, permission: Permission) {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function mayAssignRole(actorRole: OrganizationRole, targetRole: OrganizationRole) {
  if (targetRole === "OWNER") return false;
  if (actorRole === "OWNER") return true;
  return actorRole === "ADMIN" && targetRole === "AGENT";
}
