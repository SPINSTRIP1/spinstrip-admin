"use client";

import { useState } from "react";
import { CopyCheck, Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import Field from "@/components/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useUpdatePlace, WEEK_DAYS, type DayHours, type HolidayHours, type OperatingHours, type Place } from "@/hooks/use-places";
import { EditCard } from "./form-bits";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const RECURRING_DATE = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const ONE_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Every weekday in order, filling days the place never set as closed. */
const fullWeek = (hours: OperatingHours | null): DayHours[] =>
  WEEK_DAYS.map((day) => {
    const found = hours?.schedule.find((d) => d.day.toLowerCase() === day.toLowerCase());
    return found
      ? { day, isOpen: found.isOpen, openingTime: found.openingTime ?? "09:00", closingTime: found.closingTime ?? "17:00" }
      : { day, isOpen: false, openingTime: "09:00", closingTime: "17:00" };
  });

/** What the API expects: times only on open days. */
const toPayload = (schedule: DayHours[], holidays: HolidayHours[]): OperatingHours => ({
  schedule: schedule.map(({ day, isOpen, openingTime, closingTime }) => (isOpen ? { day, isOpen, openingTime, closingTime } : { day, isOpen })),
  holidays: holidays.map(({ name, date, isRecurring, isOpen, openingTime, closingTime }) => ({
    name: name.trim(),
    date: date.trim(),
    isRecurring,
    isOpen,
    ...(isOpen && { openingTime, closingTime }),
  })),
});

function TimeRange({
  value,
  onChange,
  disabled,
  label,
}: {
  value: { openingTime?: string; closingTime?: string };
  onChange: (next: { openingTime?: string; closingTime?: string }) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <Input
        type="time"
        aria-label={`${label} opens`}
        value={value.openingTime ?? ""}
        disabled={disabled}
        onChange={(e) => onChange({ ...value, openingTime: e.target.value })}
        className="w-[120px]"
      />
      <span className="text-xs text-muted-foreground">to</span>
      <Input
        type="time"
        aria-label={`${label} closes`}
        value={value.closingTime ?? ""}
        disabled={disabled}
        onChange={(e) => onChange({ ...value, closingTime: e.target.value })}
        className="w-[120px]"
      />
    </div>
  );
}

export default function HoursPanel({ place }: { place: Place }) {
  const update = useUpdatePlace();
  const [schedule, setSchedule] = useState<DayHours[]>(() => fullWeek(place.operatingHours));
  const [holidays, setHolidays] = useState<HolidayHours[]>(() => place.operatingHours?.holidays ?? []);

  const original = JSON.stringify(toPayload(fullWeek(place.operatingHours), place.operatingHours?.holidays ?? []));
  const dirty = JSON.stringify(toPayload(schedule, holidays)) !== original;

  const setDay = (i: number, patch: Partial<DayHours>) => setSchedule((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const setHoliday = (i: number, patch: Partial<HolidayHours>) => setHolidays((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const copyFirstOpenDay = () => {
    const first = schedule.find((d) => d.isOpen);
    if (!first) return toast.error("Open at least one day first.");
    setSchedule((rows) => rows.map((r) => ({ ...r, isOpen: true, openingTime: first.openingTime, closingTime: first.closingTime })));
  };

  const validate = () => {
    for (const d of schedule) {
      if (d.isOpen && (!TIME.test(d.openingTime ?? "") || !TIME.test(d.closingTime ?? ""))) return `Set opening and closing times for ${d.day}.`;
    }
    for (const h of holidays) {
      if (!h.name.trim()) return "Give every holiday a name.";
      if (h.isRecurring ? !RECURRING_DATE.test(h.date.trim()) : !ONE_DATE.test(h.date.trim())) {
        return `"${h.name || "Holiday"}": use MM-DD for a yearly holiday or YYYY-MM-DD for one date.`;
      }
      if (h.isOpen && (!TIME.test(h.openingTime ?? "") || !TIME.test(h.closingTime ?? ""))) return `Set opening and closing times for ${h.name}.`;
    }
    return null;
  };

  const onSave = () => {
    const problem = validate();
    if (problem) return toast.error(problem);
    update.mutate(
      { id: place.id, changes: { operatingHours: toPayload(schedule, holidays) } },
      { onSuccess: () => toast.success("Opening hours saved"), onError: (err) => toast.error(err.message) },
    );
  };

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <EditCard title="Weekly hours" description="Times are 24-hour. 00:00 to 23:59 shows as open 24 hours." onSave={onSave} saving={update.isPending} dirty={dirty}>
        <div className="flex justify-end">
          <Button type="button" variant="soft" size="sm" onClick={copyFirstOpenDay}>
            <CopyCheck /> Same hours every day
          </Button>
        </div>
        <ul className="divide-y">
          {schedule.map((d, i) => (
            <li key={d.day} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <label className="flex min-w-[140px] items-center gap-3 text-sm font-medium text-foreground">
                <Switch checked={d.isOpen} onCheckedChange={(isOpen) => setDay(i, { isOpen })} aria-label={`Open on ${d.day}`} />
                {d.day}
              </label>
              {d.isOpen ? (
                <TimeRange label={d.day} value={d} onChange={(t) => setDay(i, t)} />
              ) : (
                <span className="text-xs text-muted-foreground">Closed</span>
              )}
            </li>
          ))}
        </ul>
      </EditCard>

      <EditCard title="Holidays" description="Days with different hours. Saved together with the weekly hours." onSave={onSave} saving={update.isPending} dirty={dirty}>
        {holidays.length === 0 && <p className="text-sm text-muted-foreground">No holidays set.</p>}
        {holidays.map((h, i) => (
          <div key={i} className="space-y-3 rounded-xl border p-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_150px_auto]">
              <Field label="Name">
                <Input value={h.name} onChange={(e) => setHoliday(i, { name: e.target.value })} placeholder="Christmas Day" />
              </Field>
              <Field label={h.isRecurring ? "Date (MM-DD)" : "Date (YYYY-MM-DD)"}>
                <Input value={h.date} onChange={(e) => setHoliday(i, { date: e.target.value })} placeholder={h.isRecurring ? "12-25" : "2026-12-25"} />
              </Field>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="self-end"
                aria-label={`Remove ${h.name || "holiday"}`}
                onClick={() => setHolidays((rows) => rows.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                <Switch checked={h.isRecurring} onCheckedChange={(isRecurring) => setHoliday(i, { isRecurring })} /> Every year
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                <Switch
                  checked={h.isOpen}
                  onCheckedChange={(isOpen) => setHoliday(i, { isOpen, openingTime: h.openingTime ?? "10:00", closingTime: h.closingTime ?? "16:00" })}
                />
                Open
              </label>
              {h.isOpen && <TimeRange label={h.name || "Holiday"} value={h} onChange={(t) => setHoliday(i, t)} />}
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="soft"
          size="sm"
          onClick={() => setHolidays((rows) => [...rows, { name: "", date: "", isRecurring: true, isOpen: false }])}
        >
          <Plus /> Add holiday
        </Button>
      </EditCard>
    </div>
  );
}
