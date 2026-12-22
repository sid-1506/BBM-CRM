"use client";

import Link from "next/link";
import { useMemo } from "react";
import { PageHead } from "@/components/shell";
import { AttendanceRow, Avatar, Section, Stat } from "@/components/ui";
import { useApp, useNow } from "@/lib/app";
import { dayInfo } from "@/lib/attendance";
import { fmtKey, toKey } from "@/lib/time";
import { keepsAttendance } from "@/lib/types";

export default function TeamOverviewPage() {
  const { scope, rules, me } = useApp();
  const now = useNow(30000);
  const today = toKey(now);

  const rows = useMemo(
    () =>
      scope.users
        .filter((u) => u.active && keepsAttendance(u))
        .map((u) => ({ user: u, info: dayInfo(u.id, today, rules, u.joinedOn, now) })),
    [scope.users, rules, today, now]
  );
  const count = (fn: (r: (typeof rows)[number]) => boolean) => rows.filter(fn).length;
  const pending =
    scope.loginRequests.filter((r) => r.status === "pending" && r.userId !== me.id).length +
    scope.leaves.filter((l) => l.status === "pending").length;
  const order = ["Present", "Late", "Half Day", "Awaiting", "On Leave", "Absent", "Holiday", "Weekly Off"];
  const sorted = [...rows].sort((a, b) => order.indexOf(a.info.state) - order.indexOf(b.info.state) || a.user.name.localeCompare(b.user.name));

  return (
    <>
      <PageHead title="Team today," lead={`${count((r) => !!r.info.checkIn)} of ${rows.length} are in.`} />
      <Section title={fmtKey(today, "EEEE, d MMMM")}>
        <div className="grid grid-cols-3 gap-x-4 gap-y-7 pt-1 sm:grid-cols-6">
          <Stat tone="green" label="Present" value={count((r) => !!r.info.checkIn)} />
          <Stat tone="peach" label="Late" value={count((r) => !!r.info.checkIn && r.info.late)} />
          <Stat tone="lavender" label="Remote" value={count((r) => !!r.info.checkIn && r.info.mode === "remote")} />
          <Stat tone="pink" label="On leave" value={count((r) => r.info.state === "On Leave")} />
          <Stat tone="rose" label="Absent" value={count((r) => r.info.state === "Absent")} />
          <Link href="/requests" className="hover:opacity-70">
            <Stat tone="sand" label="Requests" value={pending} />
          </Link>
        </div>
        <p className="mt-6 text-[13px] text-muted">
          Present counts everyone who has checked in today, including late and remote. Nobody is marked absent before office hours end.
        </p>
      </Section>
      <Section title="Everyone">
        <div className="grid gap-x-14 md:grid-cols-2">
          {sorted.map(({ user, info }) => (
            <div key={user.id} className="border-b border-line py-4">
              <AttendanceRow
              info={info}
              title={user.name}
              subtitle={user.title}
              badge={<Avatar name={user.name} size={40} />}
            />
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
