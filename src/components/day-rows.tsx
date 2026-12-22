"use client";

import type { DayInfo } from "@/lib/attendance";
import { AttendanceRow, DateRow, QuietNote } from "./ui";

/** One flat line per day. */
export function DayRows({ days, today }: { days: DayInfo[]; today: string }) {
  return (
    <div>
      {days.map((d) => (
        <DateRow key={d.date} date={d.date} isToday={d.date === today}>
          {d.state === "Weekly Off" && !d.checkIn ? (
            <QuietNote>Weekly off</QuietNote>
          ) : d.state === "Holiday" && !d.checkIn ? (
            <QuietNote>Holiday · {d.holiday?.name}</QuietNote>
          ) : d.state === "Awaiting" ? (
            <QuietNote>Not checked in yet</QuietNote>
          ) : d.state === "Upcoming" ? (
            <QuietNote>Upcoming</QuietNote>
          ) : (
            <AttendanceRow info={d} />
          )}
        </DateRow>
      ))}
    </div>
  );
}
