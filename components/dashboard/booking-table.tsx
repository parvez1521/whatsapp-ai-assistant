"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { AlertCircle, CalendarSearch } from "lucide-react";
import { toast } from "sonner";

import { BookingStatusForm } from "@/components/forms/booking-status-form";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { BookingRequestListItem } from "@/types/domain";

type CandidateSlotDto = {
  startAt: string;
  endAt: string;
  localDate: string;
  localStartTime: string;
  localEndTime: string;
  remainingCapacity: number;
  capacity: number;
};

function defaultDateInTimezone(timezone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function BookingTable({
  bookings,
  timezone = "UTC",
}: {
  bookings: BookingRequestListItem[];
  timezone?: string;
}) {
  const router = useRouter();
  const [activeBookingId, setActiveBookingId] = useState<string | null>(null);
  const [pickerDate, setPickerDate] = useState(() => defaultDateInTimezone(timezone));
  const [slots, setSlots] = useState<CandidateSlotDto[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);

  async function loadSlots(date: string) {
    setLoadingSlots(true);
    setConflictError(null);
    try {
      const response = await fetch(`/api/bookings/availability?from=${encodeURIComponent(date)}&to=${encodeURIComponent(date)}`);
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setSlots([]);
        toast.error(payload?.error || "Unable to load available slots.");
        return;
      }
      setSlots(payload.slots ?? []);
    } finally {
      setLoadingSlots(false);
    }
  }

  async function openSlotPicker(bookingId: string) {
    setActiveBookingId(bookingId);
    await loadSlots(pickerDate);
  }

  async function confirmSlot(booking: BookingRequestListItem, slot: CandidateSlotDto) {
    setConfirming(true);
    setConflictError(null);
    try {
      const response = await fetch("/api/bookings/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingRequestId: booking.id,
          customerName: booking.name,
          customerPhone: booking.phone,
          serviceRequested: booking.serviceRequested,
          startAt: slot.startAt,
          endAt: slot.endAt,
          notes: booking.notes,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (response.status === 409) {
        const msg = payload?.error || "Selected slot is unavailable or at full capacity.";
        setConflictError(msg);
        toast.error(msg);
        await loadSlots(pickerDate);
        return;
      }
      if (!response.ok) {
        toast.error(payload?.error || "Unable to confirm appointment.");
        return;
      }
      toast.success("Appointment confirmed.");
      setActiveBookingId(null);
      router.refresh();
    } finally {
      setConfirming(false);
    }
  }

  if (!bookings.length) {
    return (
      <EmptyState
        icon={CalendarSearch}
        title="No booking requests yet"
        description="Booking intent detected by the bot will appear here for manual confirmation and follow-up."
      />
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Booking requests</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {conflictError && (
          <div className="flex items-start gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{conflictError}</span>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
              <tr>
                <th className="pb-3 pr-4 font-medium">Customer</th>
                <th className="pb-3 pr-4 font-medium">Request</th>
                <th className="pb-3 pr-4 font-medium">Status</th>
                <th className="pb-3 font-medium">Follow-up &amp; slot confirmation</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => (
                <tr key={booking.id} className="border-t border-border/70">
                  <td className="py-4 pr-4 align-top">
                    <div className="font-semibold">{booking.name || "Unknown customer"}</div>
                    <div className="text-muted-foreground">{booking.phone}</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      Captured {formatDistanceToNow(new Date(booking.createdAt), { addSuffix: true })}
                    </div>
                  </td>
                  <td className="py-4 pr-4 align-top text-muted-foreground">
                    <div>{booking.serviceRequested || "Not specified"}</div>
                    <div className="mt-1 text-xs">
                      {booking.preferredDateText || "Date not provided"}
                      {" · "}
                      {booking.preferredTimeText || "Time not provided"}
                    </div>
                  </td>
                  <td className="py-4 pr-4 align-top">
                    <StatusBadge status={booking.status} />
                  </td>
                  <td className="min-w-60 space-y-3 py-4 align-top">
                    <BookingStatusForm bookingId={booking.id} notes={booking.notes} status={booking.status} />
                    {booking.status !== "CONFIRMED" && (
                      <div className="space-y-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openSlotPicker(booking.id)}
                        >
                          Confirm against availability
                        </Button>
                        {activeBookingId === booking.id && (
                          <div className="space-y-2 rounded-2xl border border-border/70 p-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <Input
                                type="date"
                                aria-label="Availability date"
                                className="w-40"
                                value={pickerDate}
                                onChange={(e) => {
                                  setPickerDate(e.target.value);
                                  if (e.target.value) void loadSlots(e.target.value);
                                }}
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setActiveBookingId(null)}
                              >
                                Close
                              </Button>
                            </div>
                            {loadingSlots ? (
                              <p className="text-xs text-muted-foreground">Loading slots...</p>
                            ) : slots.length === 0 ? (
                              <p className="text-xs text-muted-foreground">No available slots on {pickerDate}.</p>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {slots.map((slot) => (
                                  <Button
                                    key={slot.startAt}
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    disabled={confirming}
                                    onClick={() => confirmSlot(booking, slot)}
                                  >
                                    {slot.localStartTime}–{slot.localEndTime} ({slot.remainingCapacity}/{slot.capacity})
                                  </Button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
