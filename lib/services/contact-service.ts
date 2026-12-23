import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantContext, WorkerTenantContext } from "@/lib/database/tenant-authorization";
import { DomainEventSourceKind } from "@/generated/prisma/client";
import { recordDomainEvent } from "@/lib/automation/events/domain-event-writer";
import type { DomainEventCause } from "@/lib/automation/events/domain-event-schema";

export class ContactServiceError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function upsertContactForConversation(
  tx: DatabaseTransaction,
  context: Pick<WorkerTenantContext, "organizationId" | "businessId">,
  input: { phone: string; name?: string | null; sourceKind?: DomainEventSourceKind; cause?: DomainEventCause },
) {
  const created = await tx.contact.createMany({ data: { businessId: context.businessId, phone: input.phone, name: input.name ?? null }, skipDuplicates: true });
  let contact = await tx.contact.findUniqueOrThrow({ where: { businessId_phone: { businessId: context.businessId, phone: input.phone } }, select: { id: true, businessId: true, phone: true, name: true } });
  if (!created.count && input.name) contact = await tx.contact.update({ where: { id: contact.id, businessId: context.businessId }, data: { name: input.name }, select: { id: true, businessId: true, phone: true, name: true } });
  if (created.count) await recordDomainEvent(tx, context, {
    eventType: "CONTACT_CREATED", sourceType: "Contact", sourceId: contact.id, stateChangeId: contact.id,
    sourceKind: input.sourceKind ?? DomainEventSourceKind.EXTERNAL,
    payload: { contactId: contact.id, phone: contact.phone, name: contact.name, conversationId: null }, cause: input.cause,
  });
  return contact;
}

export async function listContactTags(tx: DatabaseTransaction, context: TenantContext) {
  return tx.contactTag.findMany({
    where: { businessId: context.businessId },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, color: true, _count: { select: { assignments: true } } },
  });
}

export async function listContacts(tx: DatabaseTransaction, context: TenantContext, input: { search?: string; tagId?: string; take?: number }) {
  const search = input.search?.trim().slice(0, 120);
  const assignedScope = context.role === "AGENT" ? { conversations: { some: { businessId: context.businessId, assignedToUserId: context.userId } } } : {};
  const rows = await tx.contact.findMany({
    where: {
      businessId: context.businessId,
      ...assignedScope,
      ...(search ? { OR: [{ name: { contains: search, mode: "insensitive" as const } }, { phone: { contains: search } }] } : {}),
      ...(input.tagId ? { tagAssignments: { some: { businessId: context.businessId, tagId: input.tagId } } } : {}),
    },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    take: Math.max(1, Math.min(100, input.take ?? 50)),
    select: {
      id: true, name: true, phone: true, createdAt: true, updatedAt: true,
      tagAssignments: { where: { businessId: context.businessId }, select: { tag: { select: { id: true, name: true, color: true } } }, orderBy: { createdAt: "asc" } },
      conversations: { where: { businessId: context.businessId, ...(context.role === "AGENT" ? { assignedToUserId: context.userId } : {}) }, select: { id: true, status: true, lastMessageAt: true }, orderBy: { lastMessageAt: "desc" }, take: 1 },
    },
  });
  return rows.map(({ tagAssignments, conversations, ...contact }) => ({ ...contact, tags: tagAssignments.map((assignment) => assignment.tag), latestConversation: conversations[0] ?? null }));
}

export async function createContactTag(tx: DatabaseTransaction, context: TenantContext, input: { name: string; color?: string }) {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name || name.length > 48) throw new ContactServiceError("Tag name must be between 1 and 48 characters.", 422);
  return tx.contactTag.create({ data: { businessId: context.businessId, name, nameNormalized: name.toLowerCase(), color: input.color ?? "#0f766e" }, select: { id: true, name: true, color: true } });
}

export async function updateContactTag(tx: DatabaseTransaction, context: TenantContext, tagId: string, input: { name?: string; color?: string }) {
  const data = {
    ...(input.name !== undefined ? { name: input.name.trim().replace(/\s+/g, " ") } : {}),
    ...(input.color !== undefined ? { color: input.color } : {}),
  };
  if (data.name !== undefined && (!data.name || data.name.length > 48)) throw new ContactServiceError("Tag name must be between 1 and 48 characters.", 422);
  const changed = await tx.contactTag.updateMany({ where: { id: tagId, businessId: context.businessId }, data: { ...data, ...(data.name !== undefined ? { nameNormalized: data.name.toLowerCase() } : {}) } });
  if (!changed.count) throw new ContactServiceError("Tag not found.", 404);
  return tx.contactTag.findFirstOrThrow({ where: { id: tagId, businessId: context.businessId }, select: { id: true, name: true, color: true } });
}

export async function deleteContactTag(tx: DatabaseTransaction, context: TenantContext, tagId: string) {
  const result = await tx.contactTag.deleteMany({ where: { id: tagId, businessId: context.businessId } });
  if (!result.count) throw new ContactServiceError("Tag not found.", 404);
  return { deleted: true };
}

export async function changeContactTag(tx: DatabaseTransaction, context: Pick<TenantContext, "organizationId" | "businessId">, input: { contactId: string; tagId: string; add: boolean; sourceKind?: DomainEventSourceKind; cause?: DomainEventCause }) {
  const [contact, tag] = await Promise.all([
    tx.contact.findFirst({ where: { id: input.contactId, businessId: context.businessId }, select: { id: true } }),
    tx.contactTag.findFirst({ where: { id: input.tagId, businessId: context.businessId }, select: { id: true } }),
  ]);
  if (!contact || !tag) throw new ContactServiceError("Contact or tag not found.", 404);
  if (input.add) {
    const created = await tx.contactTagAssignment.createMany({ data: { businessId: context.businessId, contactId: contact.id, tagId: tag.id }, skipDuplicates: true });
    const assignment = await tx.contactTagAssignment.findUnique({ where: { businessId_contactId_tagId: { businessId: context.businessId, contactId: contact.id, tagId: tag.id } }, select: { id: true } });
    if (created.count && assignment) await recordDomainEvent(tx, context, {
      eventType: "CONTACT_TAG_ADDED", sourceType: "ContactTagAssignment", sourceId: assignment.id, stateChangeId: assignment.id,
      sourceKind: input.cause ? DomainEventSourceKind.WORKFLOW : input.sourceKind ?? DomainEventSourceKind.HUMAN,
      payload: { contactId: contact.id, tagId: tag.id, assignmentId: assignment.id }, cause: input.cause,
    });
    return { contactId: contact.id, tagId: tag.id, assigned: true, changed: created.count > 0 };
  }
  const assignment = await tx.contactTagAssignment.findUnique({ where: { businessId_contactId_tagId: { businessId: context.businessId, contactId: contact.id, tagId: tag.id } }, select: { id: true } });
  const deleted = await tx.contactTagAssignment.deleteMany({ where: { businessId: context.businessId, contactId: contact.id, tagId: tag.id } });
  if (deleted.count && assignment) await recordDomainEvent(tx, context, {
    eventType: "CONTACT_TAG_REMOVED", sourceType: "ContactTagAssignment", sourceId: assignment.id, stateChangeId: `removed:${assignment.id}`,
    sourceKind: input.cause ? DomainEventSourceKind.WORKFLOW : input.sourceKind ?? DomainEventSourceKind.HUMAN,
    payload: { contactId: contact.id, tagId: tag.id, assignmentId: assignment.id }, cause: input.cause,
  });
  return { contactId: contact.id, tagId: tag.id, assigned: false, changed: deleted.count > 0 };
}

/** All contacts for CSV export (optionally one tag segment). */
export async function exportContacts(tx: DatabaseTransaction, context: TenantContext, input: { tagId?: string }) {
  const rows = await tx.contact.findMany({
    where: {
      businessId: context.businessId,
      ...(input.tagId ? { tagAssignments: { some: { businessId: context.businessId, tagId: input.tagId } } } : {}),
    },
    orderBy: [{ name: "asc" }, { phone: "asc" }],
    take: 5000,
    select: {
      name: true, phone: true,
      tagAssignments: { where: { businessId: context.businessId }, select: { tag: { select: { name: true } } } },
      conversations: { where: { businessId: context.businessId }, select: { status: true }, orderBy: { lastMessageAt: "desc" }, take: 1 },
    },
  });
  return rows.map((row) => ({
    name: row.name,
    phone: row.phone,
    tags: row.tagAssignments.map((a) => a.tag.name),
    status: row.conversations[0]?.status ?? "NO_CONVERSATION",
  }));
}

/** Tag segments with contact counts, for segment lists/broadcast targeting. */
export async function listContactSegments(tx: DatabaseTransaction, context: TenantContext) {
  const [tags, total] = await Promise.all([
    listContactTags(tx, context),
    tx.contact.count({ where: { businessId: context.businessId } }),
  ]);
  return {
    totalContacts: total,
    segments: tags.map((tag) => ({ tagId: tag.id, name: tag.name, color: tag.color, contactCount: tag._count.assignments })),
  };
}

/** Import contacts from parsed CSV rows. Existing phones are skipped, tags created on demand. */
export async function importContacts(
  tx: DatabaseTransaction,
  context: TenantContext,
  rows: Array<{ name: string | null; phone: string; tags: string[] }>,
) {
  let imported = 0;
  let skippedDuplicates = 0;
  for (const row of rows) {
    const created = await tx.contact.createMany({
      data: { businessId: context.businessId, phone: row.phone, name: row.name },
      skipDuplicates: true,
    });
    if (!created.count) { skippedDuplicates += 1; continue; }
    imported += 1;
    if (row.tags.length) {
      const contact = await tx.contact.findUniqueOrThrow({
        where: { businessId_phone: { businessId: context.businessId, phone: row.phone } },
        select: { id: true },
      });
      for (const tagName of row.tags) {
        const name = tagName.trim().replace(/\s+/g, " ").slice(0, 48);
        if (!name) continue;
        const tag = await tx.contactTag.upsert({
          where: { businessId_nameNormalized: { businessId: context.businessId, nameNormalized: name.toLowerCase() } },
          create: { businessId: context.businessId, name, nameNormalized: name.toLowerCase() },
          update: {},
          select: { id: true },
        });
        await tx.contactTagAssignment.createMany({
          data: { businessId: context.businessId, contactId: contact.id, tagId: tag.id },
          skipDuplicates: true,
        });
      }
    }
  }
  return { imported, skippedDuplicates };
}
