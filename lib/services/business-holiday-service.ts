import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantContext } from "@/lib/database/tenant-authorization";
import type { BusinessHolidayInput } from "@/lib/validation/business";

export async function listBusinessHolidays(tx: DatabaseTransaction, context: TenantContext) {
  return tx.businessHoliday.findMany({
    where: { organizationId: context.organizationId, businessId: context.businessId },
    orderBy: [{ isActive: "desc" }, { date: "asc" }],
    take: 250,
  });
}

export async function createBusinessHoliday(tx: DatabaseTransaction, context: TenantContext, input: BusinessHolidayInput) {
  return tx.businessHoliday.create({ data: {
    organizationId: context.organizationId, businessId: context.businessId,
    date: new Date(`${input.date}T00:00:00.000Z`), name: input.name,
    description: input.description || null, isClosedAllDay: input.isClosedAllDay,
    openTime: input.openTime || null, closeTime: input.closeTime || null,
    recursAnnually: input.recursAnnually, isActive: input.isActive,
  } });
}

export async function updateBusinessHoliday(tx: DatabaseTransaction, context: TenantContext, id: string, input: BusinessHolidayInput) {
  const result = await tx.businessHoliday.updateMany({
    where: { id, organizationId: context.organizationId, businessId: context.businessId },
    data: { date: new Date(`${input.date}T00:00:00.000Z`), name: input.name,
      description: input.description || null, isClosedAllDay: input.isClosedAllDay,
      openTime: input.openTime || null, closeTime: input.closeTime || null,
      recursAnnually: input.recursAnnually, isActive: input.isActive },
  });
  if (!result.count) return null;
  return tx.businessHoliday.findFirst({ where: { id, organizationId: context.organizationId, businessId: context.businessId } });
}

export async function deleteBusinessHoliday(tx: DatabaseTransaction, context: TenantContext, id: string) {
  const result = await tx.businessHoliday.deleteMany({ where: { id, organizationId: context.organizationId, businessId: context.businessId } });
  return result.count > 0;
}
