"use client";

import { AlertTriangle, ChevronLeft, ChevronRight, Download, History, Pencil, Search, SearchX } from "lucide-react";
import { useMemo, useState } from "react";
import { MonthPills } from "@/components/month-pills";
import { PageHead } from "@/components/shell";
import {
  AttendanceRow,
  Avatar,
  Button,
  EmptyState,
  Field,
  inputCls,
  Modal,
  ModeChip,
  Section,
  STATE_LABEL,
  StateChip,
  Tabs,
} from "@/components/ui";
import { useApp, useNow } from "@/lib/app";
import { dayInfo, summarize, type DayInfo } from "@/lib/attendance";
import { correctAttendance, type CorrectionInput } from "@/lib/db";
import { addDaysKey, fmtDateTime, fmtDuration, fmtKey, fmtTime, istHHmm, monthKeys, toKey } from "@/lib/time";
import { keepsAttendance, STATUSES, type PublicUser, type Status, type WorkMode } from "@/lib/types";

type View = "day" | "month";

function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const hours = (d: DayInfo) => (d.minutes != null ? fmtDuration(d.minutes) : "—");

export default function TeamAttendancePage() {
  const { scope, rules, userName } = useApp();
  const now = useNow(60000);
  const today = toKey(now);
  const [view, setView] = useState<View>("day");
  const [date, setDate] = useState(today);
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [mode, setMode] = useState("all");
  const [edit, setEdit] = useState<{ user: PublicUser; info: DayInfo } | null>(null);

  const people = useMemo(
    () => scope.users.filter((u) => u.active && keepsAttendance(u) && u.name.toLowerCase().includes(q.trim().toLowerCase())),
    [scope.users, q]
  );

  const dayRows = useMemo(
    () =>
      people
        .map((user) => ({ user, info: dayInfo(user.id, date, rules, user.joinedOn, now) }))
        .filter((r) => status === "all" || r.info.state === status)
        .filter((r) => mode === "all" || (!!r.info.checkIn && r.info.mode === mode)),
    [people, date, rules, now, status, mode]
  );

  const monthRows = useMemo(() => {
    const keys = monthKeys(ym.y, ym.m).filter((d) => d <= today);
    return people.map((user) => {
      const days = keys.map((d) => dayInfo(user.id, d, rules, user.joinedOn, now));
      return { user, days, sum: summarize(days) };
    });
  }, [people, ym, rules, now, today]);

  const exportCsv = () => {
    const head = ["Date", "Employee", "Status", "Mode", "Check-in (IST)", "Check-out (IST)", "Hours", "Missing check-out", "Corrected"];
    const line = (u: PublicUser, d: DayInfo) => [
      d.date,
      u.name,
      STATE_LABEL[d.state],
      d.checkIn ? (d.mode ?? "") : "",
      d.checkIn ? istHHmm(d.checkIn) : "",
      d.checkOut ? istHHmm(d.checkOut) : "",
      d.minutes != null && d.checkOut ? (d.minutes / 60).toFixed(2) : "",
      d.missingCheckout ? "Yes" : "",
      d.corrected ? "Yes" : "",
    ];
    if (view === "day") downloadCsv(`bbm-attendance-${date}.csv`, [head, ...dayRows.map((r) => line(r.user, r.info))]);
    else
      downloadCsv(`bbm-attendance-${ym.y}-${String(ym.m + 1).padStart(2, "0")}.csv`, [
        head,
        ...monthRows.flatMap((r) => r.days.filter((d) => d.state !== "None").map((d) => line(r.user, d))),
      ]);
  };

  const arrow = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-bg text-ink hover:bg-line disabled:opacity-40";
  const th = "py-2.5 pr-3 text-left text-[13px] font-normal text-muted";
  const td = "py-3.5 pr-3 text-[15px]";

  return (
    <>
      <PageHead
        title="Attendance,"
        lead="who was in, and when."
        actions={
          <Button variant="secondary" onClick={exportCsv}>
            <Download size={16} /> Export CSV
          </Button>
        }
      />

      <div className="px-5 pt-4 sm:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <Tabs
            label="Attendance view"
            value={view}
            onChange={setView}
            items={[
              { id: "day", label: "Day" },
              { id: "month", label: "Month" },
            ]}
          />
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className={`${inputCls} pl-9`} placeholder="Search employee" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search employee" />
          </div>
        </div>

        {view === "day" ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button className={arrow} onClick={() => setDate(addDaysKey(date, -1))} aria-label="Previous day">
              <ChevronLeft size={17} />
            </button>
            <input className={`${inputCls} !w-auto`} type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Date" />
            <button className={arrow} onClick={() => setDate(addDaysKey(date, 1))} disabled={date >= today} aria-label="Next day">
              <ChevronRight size={17} />
            </button>
            <Button size="sm" variant="secondary" onClick={() => setDate(today)}>
              Today
            </Button>
            <select className={`${inputCls} !w-auto`} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
              <option value="all">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              <option value="Awaiting">Not checked in</option>
            </select>
            <select className={`${inputCls} !w-auto`} value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Filter by work mode">
              <option value="all">Office and remote</option>
              <option value="office">Office only</option>
              <option value="remote">Remote only</option>
            </select>
          </div>
        ) : (
          <div className="mt-4">
            <MonthPills year={ym.y} month={ym.m} onChange={(y, m) => setYm({ y, m })} />
          </div>
        )}
      </div>

      {view === "day" ? (
        <Section key="day" title={`${fmtKey(date, "EEEE, d MMMM yyyy")} · ${dayRows.length} ${dayRows.length === 1 ? "person" : "people"}`} className="animate-fade">
          {!dayRows.length ? (
            <EmptyState icon={<SearchX size={20} />} title="No entries match" text="Try another date, or clear the search and filters." />
          ) : (
            <>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full">
                  <thead className="border-b border-line">
                    <tr>
                      <th className={th}>Employee</th>
                      <th className={th}>Status</th>
                      <th className={th}>Mode</th>
                      <th className={th}>Check-in</th>
                      <th className={th}>Check-out</th>
                      <th className={th}>Hours</th>
                      <th className={th}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {dayRows.map(({ user, info }) => (
                      <tr key={user.id} className="hover:bg-bg/60">
                        <td className={td}>
                          <div className="flex items-center gap-3">
                            <Avatar name={user.name} size={34} />
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{user.name}</p>
                              <p className="truncate text-xs text-muted">{user.title}</p>
                            </div>
                          </div>
                        </td>
                        <td className={td}>
                          <StateChip state={info.state} solid />
                        </td>
                        <td className={td}>{info.checkIn && info.mode ? <ModeChip mode={info.mode} solid /> : <span className="text-muted">—</span>}</td>
                        <td className={`${td} tabular-nums`}>{fmtTime(info.checkIn)}</td>
                        <td className={`${td} tabular-nums`}>
                          {info.missingCheckout ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#982B22]">
                              <AlertTriangle size={14} /> Missing
                            </span>
                          ) : info.working ? (
                            <span className="text-muted">Working</span>
                          ) : (
                            fmtTime(info.checkOut)
                          )}
                        </td>
                        <td className={`${td} tabular-nums`}>{hours(info)}</td>
                        <td className={`${td} text-right`}>
                          <Button size="sm" variant="ghost" onClick={() => setEdit({ user, info })} aria-label={`Correct entry for ${user.name}`}>
                            <Pencil size={14} /> Correct
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="grid gap-x-10 sm:grid-cols-2 lg:hidden">
                {dayRows.map(({ user, info }) => (
                  <div key={user.id} className="border-b border-line py-4">
                    <AttendanceRow
                    info={info}
                    title={user.name}
                    subtitle={user.title}
                    badge={<Avatar name={user.name} size={40} />}
                    action={
                      <button
                        onClick={() => setEdit({ user, info })}
                        aria-label={`Correct entry for ${user.name}`}
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-berry hover:bg-bg"
                      >
                        <Pencil size={16} />
                      </button>
                    }
                  />
                  </div>
                ))}
              </div>
            </>
          )}
        </Section>
      ) : (
        <Section key="month" title={`${fmtKey(`${ym.y}-${String(ym.m + 1).padStart(2, "0")}-01`, "MMMM yyyy")} summary`} className="animate-fade">
          {!monthRows.length || monthRows.every((r) => r.days.every((d) => d.state === "None" || d.state === "Upcoming")) ? (
            <EmptyState icon={<SearchX size={20} />} title="Nothing to show" text="There is no attendance for this month, or no employee matches your search." />
          ) : (
            <>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full">
                  <thead className="border-b border-line">
                    <tr>
                      {["Employee", "Present", "Late", "Half day", "Absent", "On leave", "Remote", "Missing check-out", "Average day"].map((h) => (
                        <th key={h} className={th}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {monthRows.map(({ user, sum }) => (
                      <tr key={user.id} className="hover:bg-bg/60">
                        <td className={td}>
                          <div className="flex items-center gap-3">
                            <Avatar name={user.name} size={34} />
                            <span className="font-semibold">{user.name}</span>
                          </div>
                        </td>
                        {[sum.present, sum.late, sum.halfDay, sum.absent, sum.onLeave, sum.remote, sum.missingCheckout].map((v, i) => (
                          <td key={i} className={`${td} tabular-nums ${v === 0 ? "text-muted" : "font-semibold"}`}>
                            {v}
                          </td>
                        ))}
                        <td className={`${td} tabular-nums`}>{sum.daysWithHours ? fmtDuration(sum.minutes / sum.daysWithHours) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="grid gap-x-10 sm:grid-cols-2 lg:hidden">
                {monthRows.map(({ user, sum }) => (
                  <div key={user.id} className="border-b border-line py-5">
                    <div className="flex items-center gap-3">
                      <Avatar name={user.name} size={38} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{user.name}</p>
                        <p className="text-xs text-muted">Average day {sum.daysWithHours ? fmtDuration(sum.minutes / sum.daysWithHours) : "—"}</p>
                      </div>
                    </div>
                    <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
                      {[
                        ["Present", sum.present],
                        ["Late", sum.late],
                        ["Half", sum.halfDay],
                        ["Absent", sum.absent],
                        ["Leave", sum.onLeave],
                        ["Remote", sum.remote],
                        ["No out", sum.missingCheckout],
                      ].map(([k, v]) => (
                        <div key={k} className="py-1">
                          <dd className="text-base font-bold tabular-nums">{v}</dd>
                          <dt className="text-[11px] text-muted">{k}</dt>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            </>
          )}
        </Section>
      )}

      <Section title="Change log">
        {scope.audit.length ? (
          <ul className="divide-y divide-line border-y border-line">
            {scope.audit.slice(0, 20).map((a) => (
              <li key={a.id} className="py-4 text-[15px]">
                <p>
                  <b>{userName(a.actorId)}</b> corrected <b>{userName(a.targetUserId)}</b> for {fmtKey(a.date, "d MMM yyyy")}
                </p>
                <p className="mt-0.5 text-ink/80">{a.change}</p>
                <p className="mt-0.5 text-xs text-muted">
                  Reason: {a.reason} · {fmtDateTime(a.at)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<History size={20} />} title="No corrections yet" text="When an admin corrects an entry, who changed what, and why, is listed here." />
        )}
      </Section>

      {edit && <CorrectModal key={`${edit.user.id}-${edit.info.date}`} user={edit.user} info={edit.info} onClose={() => setEdit(null)} />}
    </>
  );
}

function CorrectModal({ user, info, onClose }: { user: PublicUser; info: DayInfo; onClose: () => void }) {
  const { me, run } = useApp();
  const [f, setF] = useState<CorrectionInput>({
    userId: user.id,
    date: info.date,
    checkIn: info.checkIn ? istHHmm(info.checkIn) : "",
    checkOut: info.checkOut ? istHHmm(info.checkOut) : "",
    mode: info.mode ?? "",
    statusOverride: info.record?.statusOverride ?? "",
    reason: "",
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof CorrectionInput>(k: K, v: CorrectionInput[K]) => setF((p) => ({ ...p, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await run(() => correctAttendance(me.id, f), "Entry corrected and logged.");
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={`Correct entry · ${user.name}`} wide>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">
          {fmtKey(info.date, "EEEE, d MMMM yyyy")} · currently <b className="text-ink">{STATE_LABEL[info.state]}</b>. Times are in IST.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Check-in">
            <input className={inputCls} type="time" value={f.checkIn} onChange={(e) => set("checkIn", e.target.value)} />
          </Field>
          <Field label="Check-out">
            <input className={inputCls} type="time" value={f.checkOut} onChange={(e) => set("checkOut", e.target.value)} />
          </Field>
          <Field label="Work mode">
            <select className={inputCls} value={f.mode} onChange={(e) => set("mode", e.target.value as WorkMode | "")}>
              <option value="">Not set</option>
              <option value="office">Office</option>
              <option value="remote">Remote</option>
            </select>
          </Field>
          <Field label="Status">
            <select className={inputCls} value={f.statusOverride} onChange={(e) => set("statusOverride", e.target.value as Status | "")}>
              <option value="">Automatic (from times)</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Reason for the change (required)" hint="Saved in the change log with your name.">
          <textarea
            className={`${inputCls} h-20 resize-none py-2.5`}
            value={f.reason}
            required
            maxLength={200}
            placeholder="For example: forgot to check out, left at 7 pm"
            onChange={(e) => set("reason", e.target.value)}
          />
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} disabled={!f.reason.trim()}>
            Save correction
          </Button>
        </div>
      </form>
    </Modal>
  );
}
