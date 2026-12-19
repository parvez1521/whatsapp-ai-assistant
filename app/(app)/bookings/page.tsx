import { redirect } from "next/navigation";
import { BookingWorkspace } from "@/components/dashboard/booking-workspace";
import { PageHeader } from "@/components/shared/page-header";
import { listBookingAppointments } from "@/lib/booking/booking-settings-service";
import { withTenantContext } from "@/lib/database/tenant-context";
import { listBookingRequests } from "@/lib/services/dashboard-service";
import { hasPermission } from "@/lib/tenant/authorization";

export default async function BookingsPage() {
  const data = await withTenantContext({}, async (tx, context) => {
    if (!hasPermission(context.role, "viewLeads")) return null;
    const [business, bookings, appointments] = await Promise.all([
      tx.business.findUniqueOrThrow({
        where: { id: context.businessId },
        select: { timezone: true },
      }),
      listBookingRequests(tx, context, 50),
      listBookingAppointments(tx, context, 50),
    ]);
    return {
      timezone: business.timezone || "UTC",
      bookings,
      appointments,
    };
  });
  if (!data) redirect("/dashboard");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bookings &amp; availability"
        description="Confirm booking requests against real business availability, or reschedule and cancel appointments."
      />
      <BookingWorkspace
        timezone={data.timezone}
        bookings={data.bookings}
        appointments={data.appointments}
      />
    </div>
  );
}
