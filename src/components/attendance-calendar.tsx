"use client";

import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { leaveDays, leaveLabel, leaveRange } from "@/components/requests";
import { Button, Chip, Modal, ModeChip, RequestChip, STATE_LABEL, STATE_TONE, StateChip, TONES } from "@/components/ui";
import { useApp } from "@/lib/app";
import type { DayInfo } from "@/lib/attendance";
import { fmtDistance, mapsLink } from "@/lib/geo";
import { atIST, dayOfWeek, fmtDateTime, fmtDuration, fmtHHmm, fmtKey, fmtTime } from "@/lib/time";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** One person's month as a calendar. Clicking a date opens everything known about that day. */
export function AttendanceCalendar({
  days,
  today,
  onMove,
  onToday,
}: {
  days: DayInfo[];
  today: string;
  onMove: (months: number) => void;
  onToday: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const lead = (dayOfWeek(days[0].date) + 6) % 7;
  const selected = days.find((d) => d.date === open);
  const navBtn = "grid h-11 w-11 place-items-center rounded-full bg-bg text-ink hover:bg-line";

  return (
    <>
      <div className="mb-4 flex items-center gap-2">
        <button className={navBtn} onClick={() => onMove(-1)} aria-label="Previous month">
          <ChevronLeft size={17} />
        </button>
        <button className={navBtn} onClick={() => onMove(1)} aria-label="Next month">
          <ChevronRight size={17} />
        </button>
        <h2 className="whitespace-nowrap px-1 text-[19px] font-semibold tracking-[-0.035em] sm:text-[26px]" aria-live="polite">
          {fmtKey(days[0].date, "MMMM yyyy")}
        </h2>
        <Button size="sm" variant="secondary" className="ml-auto" onClick={onToday}>
          Today
        </Button>
      </div>

      <div className="border-t border-line">
        <div className="grid grid-cols-7 border-b border-line text-[13px] text-muted">
          {WEEK.map((w) => (
            <div key={w} className="py-2 text-center sm:px-2 sm:text-left">
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: lead }, (_, i) => (
            <div key={`b${i}`} className="border-b border-line" />
          ))}
          {days.map((d) => {
            const quiet = d.state === "None" || d.state === "Upcoming" || d.state === "Awaiting";
            const off = d.state === "Weekly Off";
            const tone = TONES[STATE_TONE[d.state]];
            return (
              <button
                key={d.date}
                type="button"
                onClick={() => setOpen(d.date)}
                aria-label={`${fmtKey(d.date, "EEEE, d MMMM")}, ${STATE_LABEL[d.state]}. See details`}
                className={`flex min-h-[62px] min-w-0 flex-col items-center gap-1.5 border-b border-line p-1.5 sm:min-h-[104px] sm:items-start sm:p-2 ${
                  off ? "bg-bg/70 hover:bg-bg" : "hover:bg-bg"
                }`}
              >
                <span
                  className={`grid h-8 min-w-8 place-items-center rounded-full text-[15px] font-medium tabular-nums sm:text-[17px] ${
                    d.date === today ? "bg-berry text-white" : `sm:min-w-0 ${quiet || off ? "text-muted" : "text-ink"}`
                  }`}
                >
                  {Number(d.date.slice(8))}
                </span>
                {!quiet && !off && <span className={`h-2 w-2 rounded-full sm:hidden ${tone.dot}`} />}
                <span className="hidden min-w-0 max-w-full flex-col text-left sm:flex">
                  {off ? (
                    <span className="truncate text-[12px] text-muted">Weekly off</span>
                  ) : (
                    !quiet && (
                      <span className={`flex items-center gap-1.5 text-[13px] font-medium ${tone.text}`}>
                        <span className={`h-2 w-2 shrink-0 rounded-full ${tone.dot}`} />
                        <span className="truncate">{d.state === "Holiday" ? d.holiday?.name : STATE_LABEL[d.state]}</span>
                      </span>
                    )
                  )}
                  {d.checkIn && (
                    <span className="mt-0.5 hidden truncate text-[12px] tabular-nums text-muted lg:block">
                      {fmtTime(d.checkIn)} – {d.checkOut ? fmtTime(d.checkOut) : d.working ? "now" : "?"}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {selected && <DayDetail info={selected} today={today} onClose={close} />}
    </>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-6 border-t border-line py-3 text-[15px]">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium">{children}</dd>
    </div>
  );
}

function DayDetail({ info, today, onClose }: { info: DayInfo; today: string; onClose: () => void }) {
  const { me, scope, userName } = useApp();
  const { date } = info;
  const { settings } = scope;

  const { requests, leaves, changes } = useMemo(
    () => ({
      requests: scope.loginRequests.filter((r) => r.userId === me.id && r.date === date),
      leaves: scope.leaves.filter(
        (l) => l.userId === me.id && l.from <= date && l.to >= date && (l.status === "approved" || l.status === "pending")
      ),
      changes: scope.audit.filter((a) => a.targetUserId === me.id && a.date === date),
    }),
    [scope, me.id, date]
  );

  const lateBy = info.checkIn && info.late ? (Date.parse(info.checkIn) - Date.parse(atIST(date, settings.workStart))) / 60000 : 0;
  const note =
    info.state === "None"
      ? date < me.joinedOn
        ? "This was before you joined."
        : "Attendance was not being recorded yet on this day."
      : info.state === "Absent"
        ? "You did not check in, and there is no approved leave for this day."
        : info.state === "Awaiting"
          ? "You have not checked in yet today."
          : info.state === "Upcoming"
            ? "This day has not come yet."
            : info.state === "Weekly Off" && !info.checkIn
              ? "Weekly off. No attendance needed."
              : "";

  return (
    <Modal open onClose={onClose} title={fmtKey(date, "d MMMM yyyy")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pb-4">
        <span className="text-[15px] text-muted">{date === today ? "Today" : fmtKey(date, "EEEE")}</span>
        <StateChip state={info.state} />
        <ModeChip mode={info.checkIn ? info.mode : undefined} />
      </div>
      {note && <p className="pb-4 text-[15px]">{note}</p>}

      <dl className="border-b border-line">
        {info.checkIn && (
          <>
            <Line label="Check-in">{fmtTime(info.checkIn)}</Line>
            <Line label="Check-out">
              {info.checkOut ? fmtTime(info.checkOut) : info.working ? "Still working" : <span className="text-[#982B22]">Missing. Ask an admin to correct it.</span>}
            </Line>
            <Line label={info.working ? "Hours so far" : "Hours"}>{info.minutes != null ? fmtDuration(info.minutes) : "—"}</Line>
            {info.late && <Line label="Late by">{fmtDuration(lateBy)}</Line>}
          </>
        )}
        {info.holiday && <Line label="Holiday">{info.holiday.name}</Line>}
        {!info.holiday && info.state !== "Weekly Off" && info.state !== "None" && (
          <Line label="Office hours">
            {fmtHHmm(settings.workStart)} – {fmtHHmm(settings.workEnd)}
          </Line>
        )}
        {info.corrected && !changes.length && <Line label="Corrected">By an admin</Line>}
      </dl>

      {leaves.map((l) => (
        <section key={l.id} className="pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <h3 className="text-[17px] font-semibold tracking-[-0.02em]">{leaveLabel(l.type)}</h3>
            <RequestChip status={l.status} />
          </div>
          <dl className="border-b border-line">
            <Line label="Dates">{leaveRange(l)}</Line>
            <Line label="Length">{leaveDays(l)}</Line>
            {l.reason && <Line label="Reason">{l.reason}</Line>}
            {l.status === "approved" && <Line label="Approved by">{userName(l.decidedBy)}</Line>}
            {l.note && <Line label="Note">{l.note}</Line>}
          </dl>
        </section>
      ))}

      {requests.map((r) => (
        <section key={r.id} className="pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <h3 className="text-[17px] font-semibold tracking-[-0.02em]">Remote login request</h3>
            <RequestChip status={r.status} />
          </div>
          <dl className="border-b border-line">
            <Line label="Asked at">{fmtTime(r.createdAt)}</Line>
            <Line label="Distance from office">{fmtDistance(r.distance)}</Line>
            {r.reason && <Line label="Reason">{r.reason}</Line>}
            {(r.status === "approved" || r.status === "rejected") && (
              <Line label={r.status === "approved" ? "Approved by" : "Rejected by"}>{userName(r.decidedBy)}</Line>
            )}
            {r.note && <Line label="Note">{r.note}</Line>}
          </dl>
          <a
            href={mapsLink(r.lat, r.lng)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-medium text-berry hover:underline"
          >
            See location on Google Maps <ExternalLink size={14} />
          </a>
        </section>
      ))}

      {changes.map((a) => (
        <section key={a.id} className="pt-5 text-[15px]">
          <Chip>Corrected by {userName(a.actorId)}</Chip>
          <p className="mt-1">{a.change}</p>
          <p className="text-[13px] text-muted">
            Reason: {a.reason} · {fmtDateTime(a.at)}
          </p>
        </section>
      ))}
    </Modal>
  );
}
