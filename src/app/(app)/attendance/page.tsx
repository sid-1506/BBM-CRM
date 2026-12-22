"use client";

import { useMemo, useState } from "react";
import { AttendanceCalendar } from "@/components/attendance-calendar";
import { PageHead } from "@/components/shell";
import { Chip } from "@/components/ui";
import { useApp, useNow } from "@/lib/app";
import { dayInfo, summarize } from "@/lib/attendance";
import { fmtDuration, monthKeys, toKey } from "@/lib/time";

export default function MyAttendancePage() {
  const { me, rules } = useApp();
  const now = useNow(60000);
  const today = toKey(now);
  const thisMonth = () => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 });
  const [ym, setYm] = useState(thisMonth);

  const days = useMemo(
    () => monthKeys(ym.y, ym.m).map((d) => dayInfo(me.id, d, rules, me.joinedOn, now)),
    [ym, me.id, me.joinedOn, rules, now]
  );
  // Leave booked for later is on the calendar, but not counted as taken yet.
  const s = summarize(days.filter((d) => d.date <= today));

  const move = (n: number) => {
    const d = new Date(ym.y, ym.m + n, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  };

  return (
    <>
      <PageHead title="My attendance," lead="day by day." text="Tap a date to see the full details." />
      <section className="px-5 py-7 sm:px-8 sm:py-9">
        <AttendanceCalendar days={days} today={today} onMove={move} onToday={() => setYm(thisMonth())} />
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
          <Chip tone="green">{s.present} present</Chip>
          <Chip tone="peach">{s.late} late</Chip>
          <Chip tone="lavender">{s.halfDay} half day</Chip>
          <Chip tone="rose">{s.absent} absent</Chip>
          <Chip tone="pink">{s.onLeave} on leave</Chip>
          <Chip tone="sand">{days.filter((d) => d.state === "Holiday").length} holiday</Chip>
          {s.remote > 0 && <span className="text-[13px] font-medium text-muted">{s.remote} remote</span>}
          {s.daysWithHours > 0 && (
            <span className="text-[13px] font-medium text-muted">Average day {fmtDuration(s.minutes / s.daysWithHours)}</span>
          )}
        </div>
      </section>
    </>
  );
}
