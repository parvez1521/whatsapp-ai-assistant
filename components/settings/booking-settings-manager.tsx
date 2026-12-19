"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

type ScheduleRule = {
  weekday: number;
  startTime: string;
  endTime: string;
  enabled: boolean;
};

type ScheduleException = {
  id: string;
  date: string;
  isClosed: boolean;
  startTime: string | null;
  endTime: string | null;
  reason: string | null;
};

type BookingSettings = {
  slotDurationMinutes: number;
  bufferMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  capacityPerSlot: number;
  autoConfirmEnabled: boolean;
};

export function BookingSettingsManager({
  timezone,
  initialSettings,
  initialRules,
  initialExceptions,
}: {
  timezone: string;
  initialSettings: BookingSettings;
  initialRules: ScheduleRule[];
  initialExceptions: ScheduleException[];
}) {
  const router = useRouter();
  const [settings, setSettings] = useState<BookingSettings>(initialSettings);
  const [rules, setRules] = useState<ScheduleRule[]>(initialRules);
  const [exceptions, setExceptions] = useState<ScheduleException[]>(initialExceptions);
  const [saving, setSaving] = useState(false);

  const [excDate, setExcDate] = useState("");
  const [excClosed, setExcClosed] = useState(true);
  const [excStart, setExcStart] = useState("10:00");
  const [excEnd, setExcEnd] = useState("14:00");
  const [excReason, setExcReason] = useState("");
  const [addingException, setAddingException] = useState(false);

  async function saveSettingsAndSchedule() {
    setSaving(true);
    try {
      const response = await fetch("/api/settings/booking", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...settings,
          scheduleRules: rules,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(payload?.error || "Unable to save booking settings.");
        return;
      }
      toast.success("Booking settings and weekly schedule saved.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function addException(e: React.FormEvent) {
    e.preventDefault();
    if (!excDate) {
      toast.error("Select a date for the schedule exception.");
      return;
    }
    setAddingException(true);
    try {
      const response = await fetch("/api/settings/booking/exceptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: excDate,
          isClosed: excClosed,
          startTime: excClosed ? null : excStart,
          endTime: excClosed ? null : excEnd,
          reason: excReason.trim() || null,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(payload?.error || "Unable to save schedule exception.");
        return;
      }
      setExceptions((prev) => {
        const filtered = prev.filter((item) => item.date !== payload.date);
        return [...filtered, payload].sort((a, b) => a.date.localeCompare(b.date));
      });
      setExcDate("");
      setExcReason("");
      toast.success("Schedule exception saved.");
      router.refresh();
    } finally {
      setAddingException(false);
    }
  }

  async function removeException(id: string) {
    const response = await fetch(`/api/settings/booking/exceptions/${id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      toast.error("Unable to delete schedule exception.");
      return;
    }
    setExceptions((prev) => prev.filter((item) => item.id !== id));
    toast.success("Schedule exception removed.");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Slot &amp; capacity rules</CardTitle>
          <CardDescription>
            All slots are calculated in your business timezone ({timezone}).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="slotDurationMinutes">Slot duration (minutes)</Label>
              <Input
                id="slotDurationMinutes"
                type="number"
                min={5}
                max={480}
                value={settings.slotDurationMinutes}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, slotDurationMinutes: Number(e.target.value) || 30 }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bufferMinutes">Buffer between slots (minutes)</Label>
              <Input
                id="bufferMinutes"
                type="number"
                min={0}
                max={240}
                value={settings.bufferMinutes}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, bufferMinutes: Number(e.target.value) || 0 }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="minNoticeMinutes">Minimum notice (minutes)</Label>
              <Input
                id="minNoticeMinutes"
                type="number"
                min={0}
                max={43200}
                value={settings.minNoticeMinutes}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, minNoticeMinutes: Number(e.target.value) || 0 }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="maxAdvanceDays">Maximum advance (days)</Label>
              <Input
                id="maxAdvanceDays"
                type="number"
                min={1}
                max={365}
                value={settings.maxAdvanceDays}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, maxAdvanceDays: Number(e.target.value) || 1 }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="capacityPerSlot">Capacity per slot</Label>
              <Input
                id="capacityPerSlot"
                type="number"
                min={1}
                max={100}
                value={settings.capacityPerSlot}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, capacityPerSlot: Number(e.target.value) || 1 }))
                }
              />
            </div>
            <div className="flex items-center justify-between rounded-2xl border border-border/70 px-4 py-3">
              <div className="pr-3">
                <Label htmlFor="autoConfirmEnabled" className="font-medium">
                  Auto-confirm workflow slots
                </Label>
                <p className="text-xs text-muted-foreground">
                  Off by default; staff confirm requests manually.
                </p>
              </div>
              <Switch
                id="autoConfirmEnabled"
                checked={settings.autoConfirmEnabled}
                onCheckedChange={(checked) =>
                  setSettings((s) => ({ ...s, autoConfirmEnabled: checked }))
                }
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Weekly schedule</CardTitle>
          <CardDescription>
            Set open weekdays and local hours used to generate candidate appointment slots.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {rules.map((rule) => (
            <div
              key={rule.weekday}
              className="flex flex-col gap-3 rounded-2xl border border-border/70 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                <Switch
                  aria-label={`Enable ${WEEKDAY_NAMES[rule.weekday]}`}
                  checked={rule.enabled}
                  onCheckedChange={(checked) =>
                    setRules((prev) =>
                      prev.map((item) =>
                        item.weekday === rule.weekday ? { ...item, enabled: checked } : item,
                      ),
                    )
                  }
                />
                <span className="w-24 text-sm font-medium">{WEEKDAY_NAMES[rule.weekday]}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="time"
                  aria-label={`${WEEKDAY_NAMES[rule.weekday]} start time`}
                  className="w-32"
                  disabled={!rule.enabled}
                  value={rule.startTime}
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((item) =>
                        item.weekday === rule.weekday ? { ...item, startTime: e.target.value } : item,
                      ),
                    )
                  }
                />
                <span className="text-xs text-muted-foreground">to</span>
                <Input
                  type="time"
                  aria-label={`${WEEKDAY_NAMES[rule.weekday]} end time`}
                  className="w-32"
                  disabled={!rule.enabled}
                  value={rule.endTime}
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((item) =>
                        item.weekday === rule.weekday ? { ...item, endTime: e.target.value } : item,
                      ),
                    )
                  }
                />
              </div>
            </div>
          ))}
          <div className="pt-2">
            <Button onClick={saveSettingsAndSchedule} disabled={saving}>
              {saving ? "Saving..." : "Save booking settings"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Schedule exceptions</CardTitle>
          <CardDescription>
            Override a specific calendar date as closed or with custom hours.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={addException} className="grid gap-3 rounded-2xl border border-border/70 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="excDate">Date</Label>
              <Input
                id="excDate"
                type="date"
                value={excDate}
                onChange={(e) => setExcDate(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-3 pt-5">
              <Switch
                id="excClosed"
                checked={excClosed}
                onCheckedChange={(checked) => setExcClosed(checked)}
              />
              <Label htmlFor="excClosed">Closed all day</Label>
            </div>
            {!excClosed && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="excStart">Start time</Label>
                  <Input
                    id="excStart"
                    type="time"
                    value={excStart}
                    onChange={(e) => setExcStart(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="excEnd">End time</Label>
                  <Input
                    id="excEnd"
                    type="time"
                    value={excEnd}
                    onChange={(e) => setExcEnd(e.target.value)}
                  />
                </div>
              </>
            )}
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
              <Label htmlFor="excReason">Reason (optional)</Label>
              <Input
                id="excReason"
                placeholder="Public holiday or special hours"
                value={excReason}
                onChange={(e) => setExcReason(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" variant="secondary" disabled={addingException} className="w-full">
                {addingException ? "Adding..." : "Add exception"}
              </Button>
            </div>
          </form>

          {exceptions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No schedule exceptions configured.</p>
          ) : (
            <div className="space-y-2">
              {exceptions.map((exc) => (
                <div
                  key={exc.id}
                  className="flex flex-col gap-2 rounded-2xl border border-border/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="text-sm">
                    <span className="font-medium">{exc.date}</span>
                    {" · "}
                    <span className="text-muted-foreground">
                      {exc.isClosed ? "Closed all day" : `${exc.startTime}–${exc.endTime}`}
                    </span>
                    {exc.reason ? <span className="text-muted-foreground"> — {exc.reason}</span> : null}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => removeException(exc.id)}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
