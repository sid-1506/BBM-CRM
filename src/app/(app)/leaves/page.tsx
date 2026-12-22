"use client";

import { CalendarPlus, ChevronLeft, ChevronRight, Palmtree } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { LEAVE_TONE, LeaveCard, leaveLabel } from "@/components/requests";
import { PageHead } from "@/components/shell";
import { Button, EmptyState, ErrorNote, Field, inputCls, Modal, Section, Stat, TONES } from "@/components/ui";
import { useApp } from "@/lib/app";
import { countWorkingDays, holidayOn, isWeeklyOff, leaveBalances } from "@/lib/attendance";
import { applyLeave } from "@/lib/db";
import { dayOfWeek, fmtKey, monthKeys, todayKey } from "@/lib/time";
import { LEAVE_TYPES, type LeaveType } from "@/lib/types";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function LeavesPage() {
  const { me, scope, isAdmin, userName } = useApp();
  const today = todayKey();
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const [filter, setFilter] = useState<string>(isAdmin ? "all" : me.id);
  const [drag, setDrag] = useState<{ a: string; b: string } | null>(null);
  const [apply, setApply] = useState<{ from: string; to: string } | null>(null);

  const days = useMemo(() => monthKeys(ym.y, ym.m), [ym]);
  const lead = (dayOfWeek(days[0]) + 6) % 7;
  const shown = useMemo(
    () =>
      scope.leaves.filter(
        (l) => (l.status === "approved" || l.status === "pending") && (filter === "all" || l.userId === filter)
      ),
    [scope.leaves, filter]
  );
  const balances = leaveBalances(me.id, ym.y, scope.leaves, scope.settings);
  const mine = scope.leaves.filter((l) => l.userId === me.id).sort((a, b) => b.from.localeCompare(a.from));
  const waiting = isAdmin
    ? scope.leaves.filter((l) => l.status === "pending" && l.userId !== me.id).sort((a, b) => a.from.localeCompare(b.from))
    : [];

  // "Apply for leave" links elsewhere open the form straight away.
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("apply")) return;
    window.history.replaceState(null, "", "/leaves");
    setApply({ from: today, to: today });
  }, [today]);

  // Finish a drag wherever the mouse is released.
  useEffect(() => {
    if (!drag) return;
    const up = () => {
      const [from, to] = [drag.a, drag.b].sort();
      setDrag(null);
      setApply({ from, to });
    };
    window.addEventListener("mouseup", up);
    return () => window.removeEventListener("mouseup", up);
  }, [drag]);

  const inDrag = (d: string) => drag && d >= (drag.a < drag.b ? drag.a : drag.b) && d <= (drag.a < drag.b ? drag.b : drag.a);
  const move = (n: number) => {
    const d = new Date(ym.y, ym.m + n, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  };
  const navBtn = "grid h-11 w-11 place-items-center rounded-full bg-bg text-ink hover:bg-line sm:h-10 sm:w-10";

  return (
    <>
      <PageHead
        title="Leaves,"
        lead={`you have ${balances.reduce((n, b) => n + b.remaining, 0)} days left.`}
        text="Tap a date in the calendar, or drag across several, to apply."
        actions={
          <Button onClick={() => setApply({ from: today, to: today })}>
            <CalendarPlus size={16} /> Apply for leave
          </Button>
        }
      />

      <Section title={`Balance ${ym.y}`}>
        <div className="grid grid-cols-3 gap-4 pt-1">
          {balances.map((b) => (
            <Stat key={b.type} tone={LEAVE_TONE[b.type]} label={`${b.label}${b.pending ? `, ${b.pending} waiting` : ""}`} value={b.remaining} />
          ))}
        </div>
      </Section>

      <Section
        title="Calendar"
        right={
          isAdmin && (
            <label className="flex items-center gap-2 text-[13px] text-muted">
              <span className="hidden sm:inline">Show</span>
              <select className={`${inputCls} !w-auto min-w-[170px]`} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Employee filter">
                <option value="all">Everyone</option>
                {scope.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.id === me.id ? "Me" : u.name}
                  </option>
                ))}
              </select>
            </label>
          )
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button className={navBtn} onClick={() => move(-1)} aria-label="Previous month">
            <ChevronLeft size={17} />
          </button>
          <button className={navBtn} onClick={() => move(1)} aria-label="Next month">
            <ChevronRight size={17} />
          </button>
          <h3 className="px-1 text-[17px] font-medium tracking-[-0.02em]" aria-live="polite">
            {fmtKey(days[0], "MMMM yyyy")}
          </h3>
          <Button size="sm" variant="secondary" className="ml-auto" onClick={() => setYm({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 })}>
            Today
          </Button>
        </div>

        <div className="select-none border-t border-line">
          <div className="grid grid-cols-7 border-b border-line text-[13px] text-muted">
            {WEEK.map((w) => (
              <div key={w} className="px-1 py-2 sm:px-2">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: lead }, (_, i) => (
              <div key={`b${i}`} className="border-b border-line" />
            ))}
            {days.map((d) => {
              const holiday = holidayOn(d, scope.holidays);
              const off = isWeeklyOff(d, scope.settings);
              const items = holiday || off ? [] : shown.filter((l) => l.from <= d && l.to >= d);
              const sel = inDrag(d);
              return (
                <button
                  key={d}
                  type="button"
                  onMouseDown={(e) => e.button === 0 && setDrag({ a: d, b: d })}
                  onMouseEnter={() => drag && setDrag({ a: drag.a, b: d })}
                  onClick={() => {
                    // Taps and keyboard presses select a single date.
                    setDrag(null);
                    setApply({ from: d, to: d });
                  }}
                  aria-label={`${fmtKey(d, "EEEE, d MMMM")}${holiday ? `, holiday: ${holiday.name}` : off ? ", weekly off" : ""}${items.length ? `, ${items.length} leave(s)` : ""}. Apply for leave`}
                  className={`relative flex min-h-[62px] flex-col items-stretch gap-1 border-b border-line p-1 text-left sm:min-h-[104px] sm:p-2 ${
                    sel ? "bg-[#F3C9DB]/60" : off ? "bg-bg/70 hover:bg-bg" : "hover:bg-bg"
                  }`}
                >
                  <span
                    className={`grid h-6 w-6 place-items-center self-start rounded-full text-[15px] font-medium tabular-nums sm:h-8 sm:w-8 sm:text-[17px] ${
                      d === today ? "bg-berry text-white" : d < today ? "text-muted" : "text-ink"
                    }`}
                  >
                    {Number(d.slice(8))}
                  </span>
                  {holiday && (
                    <span className="truncate rounded-md bg-[#F1E3AE] px-1 py-0.5 text-[10px] font-semibold text-[#6E540A] sm:px-1.5 sm:text-[11px]">
                      <span className="sm:hidden">Hol</span>
                      <span className="hidden sm:inline">{holiday.name}</span>
                    </span>
                  )}
                  {off && !holiday && <span className="hidden text-[11px] text-muted sm:block">Weekly off</span>}
                  {items.slice(0, 3).map((l) => {
                    const t = TONES[LEAVE_TONE[l.type]];
                    return (
                      <span
                        key={l.id}
                        title={`${userName(l.userId)} · ${leaveLabel(l.type)} · ${l.status}`}
                        className={`truncate rounded-md px-1 py-0.5 text-[10px] font-semibold sm:px-1.5 sm:text-[11px] ${t.text} ${
                          l.status === "pending" ? `${t.card} outline-dashed outline-1 -outline-offset-1 outline-berry/60` : t.foot
                        }`}
                      >
                        {filter === "all" ? userName(l.userId).split(" ")[0] : l.type[0].toUpperCase() + l.type.slice(1)}
                        {l.halfDay ? " ½" : ""}
                      </span>
                    );
                  })}
                  {items.length > 3 && <span className="text-[10px] font-semibold text-muted">+{items.length - 3} more</span>}
                </button>
              );
            })}
          </div>
        </div>

        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
          {[
            ["bg-[#F3C9DB]", "Casual"],
            ["bg-[#F7D9B9]", "Sick"],
            ["bg-[#D9D0F6]", "Paid"],
            ["bg-[#EAE1E5]", "Unpaid"],
            ["bg-white outline-dashed outline-1 outline-berry/60", "Waiting for approval"],
            ["bg-[#F1E3AE]", "Holiday"],
            ["bg-bg ring-1 ring-line", "Weekly off"],
          ].map(([c, l]) => (
            <li key={l} className="flex items-center gap-1.5">
              <span className={`h-3 w-3 rounded ${c}`} /> {l}
            </li>
          ))}
        </ul>
      </Section>

      {isAdmin && (
        <Section title={"Waiting for you"}>
          {waiting.length ? (
            <div className="grid gap-x-14 md:grid-cols-2">
              {waiting.map((l) => (
                <LeaveCard key={l.id} leave={l} showPerson />
              ))}
            </div>
          ) : (
            <EmptyState icon={<Palmtree size={20} />} title="No leave requests are waiting" text="New requests from the team will appear here." />
          )}
        </Section>
      )}

      <Section title="My requests">
        {mine.length ? (
          <div className="grid gap-x-14 md:grid-cols-2">
            {mine.map((l) => (
              <LeaveCard key={l.id} leave={l} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Palmtree size={20} />}
            title="You have not applied for any leave"
            text="Tap a date in the calendar, or use the button below."
            action={<Button onClick={() => setApply({ from: today, to: today })}>Apply for leave</Button>}
          />
        )}
      </Section>

      {apply && <ApplyModal key={`${apply.from}-${apply.to}`} range={apply} onClose={() => setApply(null)} />}
    </>
  );
}

function ApplyModal({ range, onClose }: { range: { from: string; to: string }; onClose: () => void }) {
  const { me, scope, run } = useApp();
  const today = todayKey();
  const [type, setType] = useState<LeaveType>(range.from < today ? "sick" : "casual");
  const [from, setFrom] = useState(range.from);
  const [to, setTo] = useState(range.to);
  const [half, setHalf] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const single = from === to;
  const halfDay = half && single;
  const valid = !!from && !!to && to >= from;
  const working = valid ? countWorkingDays(from, to, scope.settings, scope.holidays) : 0;
  const days = halfDay ? Math.min(0.5, working) : working;
  const bal = leaveBalances(me.id, Number((from || today).slice(0, 4)), scope.leaves, scope.settings).find((b) => b.type === type);
  const free = bal ? bal.remaining - bal.pending : Infinity;
  const pastBlocked = valid && from < today && type !== "sick";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await applyLeave(me.id, { type, from, to, halfDay, reason });
      await run(async () => {}, "Leave request sent for approval.");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the request.");
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Apply for leave" wide>
      <form onSubmit={submit} className="space-y-4">
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-semibold">Leave type</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {LEAVE_TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={type === t.id}
                onClick={() => setType(t.id)}
                className={`min-h-11 rounded-xl border px-3 text-sm font-semibold ${
                  type === t.id ? "border-berry bg-berry text-white" : "border-line bg-white text-ink hover:bg-blush"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <input
              className={inputCls}
              type="date"
              value={from}
              required
              onChange={(e) => {
                setFrom(e.target.value);
                if (e.target.value > to) setTo(e.target.value);
              }}
            />
          </Field>
          <Field label="To">
            <input className={inputCls} type="date" value={to} min={from} required disabled={halfDay} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-semibold">Duration</legend>
          <div className="grid grid-cols-2 gap-2">
            {[
              [false, "Full day"],
              [true, "Half day"],
            ].map(([v, label]) => (
              <button
                key={String(v)}
                type="button"
                aria-pressed={halfDay === v}
                disabled={v === true && !single}
                onClick={() => setHalf(v as boolean)}
                className={`min-h-11 rounded-xl border px-3 text-sm font-semibold disabled:opacity-50 ${
                  halfDay === v ? "border-berry bg-blush text-berry" : "border-line bg-white text-ink hover:bg-blush"
                }`}
              >
                {label as string}
              </button>
            ))}
          </div>
          {!single && <p className="mt-1 text-xs text-muted">Half day is available for a single date.</p>}
        </fieldset>
        <Field label="Reason">
          <textarea
            className={`${inputCls} h-20 resize-none py-2.5`}
            value={reason}
            maxLength={240}
            required
            placeholder="A short reason for your admin"
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <div className="text-[15px]">
          <p>
            <b>{days}</b> working day{days === 1 ? "" : "s"} will be counted
            {valid && !single ? `, from ${fmtKey(from, "d MMM")} to ${fmtKey(to, "d MMM")}` : ""}. Weekly offs and holidays are skipped.
          </p>
          {bal && (
            <p className="mt-1 text-muted">
              {bal.label} balance available: {Math.max(0, free)} day(s).
            </p>
          )}
        </div>
        {pastBlocked && <ErrorNote>Past dates are only allowed for Sick leave.</ErrorNote>}
        {!pastBlocked && valid && working === 0 && <ErrorNote>There are no working days in this range.</ErrorNote>}
        {!pastBlocked && days > free && <ErrorNote>You do not have enough {bal?.label} leave for this request.</ErrorNote>}
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} disabled={!valid || !reason.trim() || pastBlocked || working === 0 || days > free}>
            Send request
          </Button>
        </div>
      </form>
    </Modal>
  );
}
