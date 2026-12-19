"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck2, AlertCircle } from "lucide-react";
import { toast } from "sonner";

import { BookingTable } from "@/components/dashboard/booking-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { BookingAppointmentListItem, BookingRequestListItem } from "@/types/domain";

type CandidateSlotDto = {
  startAt: string;
  endAt: string;
  localDate: string;
  localStartTime: string;
  localEndTime: string;
  remainingCapacity: number;
  capacity: number;
};

function formatSlotInTimezone(startAt: Date | string, endAt: Date | string, timezone: string) {
  const start = new Date(startAt);
  const end = new Date(endAt);
  const dateFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const timeFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${dateFmt.format(start)} · ${timeFmt.format(start)}–${timeFmt.format(end)}`;
}

function defaultDateInTimezone(timezone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function BookingWorkspace({
  timezone,
  bookings,
  appointments,
}: {
  timezone: string;
  bookings: BookingRequestListItem[];
  appointments: BookingAppointmentListItem[];
}) {
  const router = useRouter();
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [pickerDate, setPickerDate] = useState(() => defaultDateInTimezone(timezone));
  const [slots, setSlots] = useState<CandidateSlotDto[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function loadSlotsForDate(date: string) {
    setLoadingSlots(true);
    setConflictError(null);
    try {
      const response = await fetch(`/api/bookings/availability?from=${encodeURIComponent(date)}&to=${encodeURIComponent(date)}`);
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setSlots([]);
        toast.error(payload?.error || "Unable to load availability.");
        return;
      }
      setSlots(payload.slots ?? []);
    } finally {
      setLoadingSlots(false);
    }
  }

  async function openReschedule(appointmentId: string) {
    setRescheduleId(appointmentId);
    await loadSlotsForDate(pickerDate);
  }

  async function handleReschedule(appointmentId: string, slot: CandidateSlotDto) {
    setBusyId(appointmentId);
    setConflictError(null);
    try {
      const response = await fetch(`/api/bookings/appointments/${appointmentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reschedule",
          startAt: slot.startAt,
          endAt: slot.endAt,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (response.status === 409) {
        const msg = payload?.error || "Selected slot is unavailable or at full capacity.";
        setConflictError(msg);
        toast.error(msg);
        await loadSlotsForDate(pickerDate);
        return;
      }
      if (!response.ok) {
        toast.error(payload?.error || "Unable to reschedule appointment.");
        return;
      }
      toast.success("Appointment rescheduled.");
      setRescheduleId(null);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(appointmentId: string) {
    setBusyId(appointmentId);
    setConflictError(null);
    try {
      const response = await fetch(`/api/bookings/appointments/${appointmentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(payload?.error || "Unable to cancel appointment.");
        return;
      }
      toast.success("Appointment cancelled and slot freed.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarCheck2 className="h-5 w-5" />
            Appointments ({timezone})
          </CardTitle>
          <CardDescription>
            Confirmed appointments occupy slot capacity. Rescheduling or cancelling frees the previous slot atomically.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {conflictError && (
            <div className="flex items-start gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{conflictError}</span>
            </div>
          )}

          {appointments.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No confirmed appointments yet. Confirm a booking request below against available slots.
            </p>
          ) : (
            <div className="space-y-3">
              {appointments.map((appt) => (
                <div
                  key={appt.id}
                  className="rounded-2xl border border-border/70 p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{appt.customerName || "Unknown customer"}</span>
                        <StatusBadge status={appt.status} />
                      </div>
                      <div className="text-sm text-muted-foreground">{appt.customerPhone}</div>
                      <div className="text-sm font-medium">
                        {formatSlotInTimezone(appt.startAt, appt.endAt, timezone)}
                      </div>
                      {appt.serviceRequested ? (
                        <div className="text-xs text-muted-foreground">{appt.serviceRequested}</div>
                      ) : null}
                    </div>
                    {appt.status === "CONFIRMED" && (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyId === appt.id}
                          onClick={() => openReschedule(appt.id)}
                        >
                          Reschedule
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busyId === appt.id}
                          onClick={() => handleCancel(appt.id)}
                        >
                          Cancel
                        </Button>
                      </div>
                    )}
                  </div>

                  {rescheduleId === appt.id && (
                    <div className="mt-4 space-y-3 border-t border-border/70 pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          type="date"
                          aria-label="Reschedule date"
                          className="w-44"
                          value={pickerDate}
                          onChange={(e) => {
                            setPickerDate(e.target.value);
                            if (e.target.value) void loadSlotsForDate(e.target.value);
                          }}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setRescheduleId(null)}
                        >
                          Close
                        </Button>
                      </div>
                      {loadingSlots ? (
                        <p className="text-xs text-muted-foreground">Loading candidate slots...</p>
                      ) : slots.length === 0 ? (
                        <p className="text-xs text-muted-foreground">No available slots on {pickerDate}.</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {slots.map((slot) => (
                            <Button
                              key={slot.startAt}
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={busyId === appt.id}
                              onClick={() => handleReschedule(appt.id, slot)}
                            >
                              {slot.localStartTime}–{slot.localEndTime} ({slot.remainingCapacity}/{slot.capacity})
                            </Button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <BookingTable bookings={bookings} timezone={timezone} />
    </div>
  );
}
