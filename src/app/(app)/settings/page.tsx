"use client";

import { CalendarOff, ExternalLink, LocateFixed, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { PageHead } from "@/components/shell";
import { useToast } from "@/components/toast";
import { Button, ConfirmDialog, EmptyState, Field, inputCls, Section } from "@/components/ui";
import { useApp } from "@/lib/app";
import { addHoliday, deleteHoliday, resetDemoData, saveSettings } from "@/lib/db";
import { getPosition, mapsLink } from "@/lib/geo";
import { fmtKey, todayKey } from "@/lib/time";
import type { Settings } from "@/lib/types";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function SettingsPage() {
  const { me, scope, run } = useApp();
  const toast = useToast();
  const [s, setS] = useState<Settings>(scope.settings);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [reset, setReset] = useState(false);
  const [hDate, setHDate] = useState("");
  const [hName, setHName] = useState("");
  const today = todayKey();

  // Pick up changes saved in another tab, unless there are unsaved edits here.
  useEffect(() => {
    if (!dirty) setS(scope.settings);
  }, [scope.settings, dirty]);

  const set = (patch: Partial<Settings>) => {
    setS((p) => ({ ...p, ...patch }));
    setDirty(true);
  };
  const num = (v: string) => (v === "" ? NaN : Number(v));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    if (await run(() => saveSettings(me.id, s), "Settings saved.")) setDirty(false);
    setBusy(false);
  };

  const useMine = async () => {
    setLocating(true);
    try {
      const p = await getPosition();
      set({ officeLat: p.lat, officeLng: p.lng });
      toast.success(`Location filled in (accurate to ±${Math.round(p.accuracy)} m). Save to apply.`);
    } catch {
      toast.error("Could not get your location. Allow location access for this site and try again.");
    }
    setLocating(false);
  };

  const upcoming = scope.holidays.filter((h) => h.date >= today);
  const past = scope.holidays.filter((h) => h.date < today).reverse();

  return (
    <>
      <PageHead title="Settings," lead="office, timings and holidays." />
      <form onSubmit={save}>
        <Section
          title="Office location"
          right={
            <a
              href={mapsLink(s.officeLat, s.officeLng)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-berry hover:underline"
            >
              View on Google Maps <ExternalLink size={13} />
            </a>
          }
        >
          <div className="grid max-w-3xl lg:max-w-none gap-4 sm:grid-cols-3">
            <Field label="Latitude">
              <input className={inputCls} type="number" step="any" value={Number.isNaN(s.officeLat) ? "" : s.officeLat} onChange={(e) => set({ officeLat: num(e.target.value) })} required />
            </Field>
            <Field label="Longitude">
              <input className={inputCls} type="number" step="any" value={Number.isNaN(s.officeLng) ? "" : s.officeLng} onChange={(e) => set({ officeLng: num(e.target.value) })} required />
            </Field>
            <Field label="Allowed radius (metres)">
              <input className={inputCls} type="number" min={10} step={1} value={Number.isNaN(s.radiusM) ? "" : s.radiusM} onChange={(e) => set({ radiusM: num(e.target.value) })} required />
            </Field>
          </div>
          <Button type="button" variant="secondary" className="mt-4" onClick={useMine} loading={locating}>
            <LocateFixed size={16} /> Use my current location
          </Button>
        </Section>

        <Section title="Timings">
          <div className="grid max-w-3xl lg:max-w-none gap-4 sm:grid-cols-4">
            <Field label="Office starts">
              <input className={inputCls} type="time" value={s.workStart} onChange={(e) => set({ workStart: e.target.value })} required />
            </Field>
            <Field label="Office ends">
              <input className={inputCls} type="time" value={s.workEnd} onChange={(e) => set({ workEnd: e.target.value })} required />
            </Field>
            <Field label="Late after">
              <input className={inputCls} type="time" value={s.lateAfter} onChange={(e) => set({ lateAfter: e.target.value })} required />
            </Field>
            <Field label="Half day under (hours)">
              <input className={inputCls} type="number" min={0.5} step={0.5} value={Number.isNaN(s.halfDayHours) ? "" : s.halfDayHours} onChange={(e) => set({ halfDayHours: num(e.target.value) })} required />
            </Field>
          </div>
          <fieldset className="mt-4">
            <legend className="mb-1.5 text-[13px] font-semibold">Weekly off</legend>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((d, i) => {
                const on = s.weeklyOff.includes(i);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set({ weeklyOff: on ? s.weeklyOff.filter((x) => x !== i) : [...s.weeklyOff, i].sort() })}
                    className={`min-h-11 rounded-full px-4 text-[13px] font-semibold sm:min-h-10 ${
                      on ? "bg-berry text-white" : "bg-bg text-muted hover:bg-line hover:text-ink"
                    }`}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </Section>

        <Section title="Leave balances per year">
          <div className="grid max-w-3xl lg:max-w-none gap-4 sm:grid-cols-3">
            {(["casual", "sick", "paid"] as const).map((k) => (
              <Field key={k} label={`${k[0].toUpperCase()}${k.slice(1)} leave (days)`}>
                <input
                  className={inputCls}
                  type="number"
                  min={0}
                  step={0.5}
                  value={Number.isNaN(s.leaveAllowance[k]) ? "" : s.leaveAllowance[k]}
                  onChange={(e) => set({ leaveAllowance: { ...s.leaveAllowance, [k]: num(e.target.value) } })}
                  required
                />
              </Field>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button type="submit" loading={busy} disabled={!dirty}>
              Save settings
            </Button>
            {dirty && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setS(scope.settings);
                  setDirty(false);
                }}
              >
                Discard changes
              </Button>
            )}
          </div>
        </Section>
      </form>

      <Section title="Holidays">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => addHoliday(me.id, hDate, hName), "Holiday added.")) {
              setHDate("");
              setHName("");
            }
          }}
        >
          <Field label="Date">
            <input className={inputCls} type="date" value={hDate} onChange={(e) => setHDate(e.target.value)} required />
          </Field>
          <Field label="Name" className="min-w-[200px] flex-1 sm:max-w-xs">
            <input className={inputCls} value={hName} onChange={(e) => setHName(e.target.value)} placeholder="For example: Diwali" required />
          </Field>
          <Button type="submit" disabled={!hDate || !hName.trim()}>
            Add holiday
          </Button>
        </form>
        <div className="mt-4">
          {scope.holidays.length ? (
            <ul className="divide-y divide-line border-y border-line">
              {[...upcoming, ...past].map((h) => (
                <li key={h.id} className={`flex items-center gap-3 py-1.5 text-[15px] ${h.date < today ? "text-muted" : ""}`}>
                  <span className="w-36 shrink-0 font-semibold tabular-nums">{fmtKey(h.date, "EEE, d MMM yyyy")}</span>
                  <span className="min-w-0 flex-1 truncate">{h.name}</span>
                  <button
                    onClick={() => run(() => deleteHoliday(me.id, h.id), "Holiday deleted.")}
                    aria-label={`Delete ${h.name}`}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#982B22] hover:bg-[#FDE3E1]"
                  >
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<CalendarOff size={20} />} title="No holidays yet" text="Add one above. Holidays are skipped when counting leave days." />
          )}
        </div>
      </Section>

      <Section title="Demo data">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-xl text-sm text-ink/85">
            This test version stores everything in this browser. Resetting restores the sample employees, about 30 days of sample attendance, leaves, holidays and default settings.
          </p>
          <Button type="button" variant="danger" onClick={() => setReset(true)}>
            <RotateCcw size={16} /> Reset demo data
          </Button>
        </div>
      </Section>

      <ConfirmDialog
        open={reset}
        onClose={() => setReset(false)}
        danger
        title="Reset demo data?"
        text="All changes made in this browser (attendance, requests, leaves, employees and settings) will be replaced with fresh sample data. This cannot be undone."
        confirmLabel="Reset everything"
        onConfirm={async () => {
          await run(() => resetDemoData(me.id), "Demo data has been reset.");
          setDirty(false);
          setReset(false);
        }}
      />
    </>
  );
}
