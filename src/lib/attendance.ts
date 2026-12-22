import type {
  AttendanceRecord,
  Holiday,
  LeaveRequest,
  LeaveType,
  Scope,
  Settings,
  Status,
  WorkMode,
} from "./types";
import { atIST, dayOfWeek, daysBetween, istHHmm, toKey } from "./time";

/** Pure attendance rules. No storage access here. */

export type DayState = Status | "Awaiting" | "Upcoming" | "None";

export interface DayInfo {
  date: string;
  state: DayState;
  record?: AttendanceRecord;
  checkIn?: string;
  checkOut?: string;
  mode?: WorkMode;
  minutes: number | null;
  working: boolean; // checked in today and not yet out
  missingCheckout: boolean;
  late: boolean;
  corrected: boolean;
  leave?: LeaveRequest;
  holiday?: Holiday;
}

export interface Rules {
  index: Map<string, AttendanceRecord>;
  leaves: LeaveRequest[];
  holidays: Holiday[];
  settings: Settings;
  trackedFrom: string;
}

export const attKey = (userId: string, date: string) => `${userId}|${date}`;

export const indexAttendance = (records: AttendanceRecord[]) => {
  const m = new Map<string, AttendanceRecord>();
  for (const r of records) m.set(attKey(r.userId, r.date), r);
  return m;
};

export const rulesFrom = (scope: Scope): Rules => ({
  index: indexAttendance(scope.attendance),
  leaves: scope.leaves,
  holidays: scope.holidays,
  settings: scope.settings,
  trackedFrom: scope.trackedFrom,
});

export const isWeeklyOff = (date: string, s: Settings) =>
  s.weeklyOff.includes(dayOfWeek(date));

export const holidayOn = (date: string, holidays: Holiday[]) =>
  holidays.find((h) => h.date === date);

export const isWorkingDay = (date: string, s: Settings, holidays: Holiday[]) =>
  !isWeeklyOff(date, s) && !holidayOn(date, holidays);

export const countWorkingDays = (
  from: string,
  to: string,
  s: Settings,
  holidays: Holiday[]
) => daysBetween(from, to).filter((d) => isWorkingDay(d, s, holidays)).length;

export const approvedLeaveOn = (
  userId: string,
  date: string,
  leaves: LeaveRequest[]
) =>
  leaves.find(
    (l) =>
      l.userId === userId &&
      l.status === "approved" &&
      l.from <= date &&
      l.to >= date
  );

export function dayInfo(
  userId: string,
  date: string,
  rules: Rules,
  joinedOn?: string,
  now: number = Date.now()
): DayInfo {
  const { settings, holidays, leaves, index } = rules;
  const today = toKey(now);
  const record = index.get(attKey(userId, date));
  const holiday = holidayOn(date, holidays);
  const off = isWeeklyOff(date, settings);
  const leave =
    !holiday && !off ? approvedLeaveOn(userId, date, leaves) : undefined;

  const info: DayInfo = {
    date,
    state: "None",
    record,
    checkIn: record?.checkIn,
    checkOut: record?.checkOut,
    mode: record?.mode,
    minutes: null,
    working: false,
    missingCheckout: false,
    late: false,
    corrected: !!record?.corrected,
    leave,
    holiday,
  };

  if (joinedOn && date < joinedOn) return info;
  // No attendance was kept yet, so a day without an entry is unknown, not absent.
  if (date < rules.trackedFrom && !record && !leave) return info;

  if (record?.checkIn) {
    const start = new Date(record.checkIn).getTime();
    info.late = istHHmm(record.checkIn) > settings.lateAfter;
    if (record.checkOut) {
      info.minutes = Math.max(
        0,
        (new Date(record.checkOut).getTime() - start) / 60000
      );
    } else if (date === today) {
      info.working = true;
      info.minutes = Math.max(0, (now - start) / 60000);
    } else {
      info.missingCheckout = true;
    }
  }

  if (record?.statusOverride) {
    info.state = record.statusOverride;
  } else if (record?.checkIn) {
    const short =
      !!record.checkOut && (info.minutes ?? 0) / 60 < settings.halfDayHours;
    info.state =
      short || leave?.halfDay ? "Half Day" : info.late ? "Late" : "Present";
  } else if (leave) {
    info.state = "On Leave";
  } else if (holiday) {
    info.state = "Holiday";
  } else if (off) {
    info.state = "Weekly Off";
  } else if (date > today) {
    info.state = "Upcoming";
  } else if (date === today) {
    // Never mark today absent before office hours end.
    info.state =
      now > new Date(atIST(today, settings.workEnd)).getTime()
        ? "Absent"
        : "Awaiting";
  } else {
    info.state = "Absent";
  }
  return info;
}

export interface Summary {
  present: number;
  late: number;
  halfDay: number;
  absent: number;
  onLeave: number;
  remote: number;
  missingCheckout: number;
  minutes: number;
  daysWithHours: number;
}

export function summarize(days: DayInfo[]): Summary {
  const s: Summary = {
    present: 0,
    late: 0,
    halfDay: 0,
    absent: 0,
    onLeave: 0,
    remote: 0,
    missingCheckout: 0,
    minutes: 0,
    daysWithHours: 0,
  };
  for (const d of days) {
    if (d.state === "Present") s.present++;
    else if (d.state === "Late") s.late++;
    else if (d.state === "Half Day") s.halfDay++;
    else if (d.state === "Absent") s.absent++;
    else if (d.state === "On Leave") s.onLeave++;
    if (d.checkIn && d.mode === "remote") s.remote++;
    if (d.missingCheckout) s.missingCheckout++;
    if (d.checkIn && d.checkOut && d.minutes != null) {
      s.minutes += d.minutes;
      s.daysWithHours++;
    }
  }
  return s;
}

export interface Balance {
  type: Exclude<LeaveType, "unpaid">;
  label: string;
  allowance: number;
  used: number;
  pending: number;
  remaining: number;
}

/** Balances are derived: approving a leave lowers one, cancelling restores it. */
export function leaveBalances(
  userId: string,
  year: number,
  leaves: LeaveRequest[],
  settings: Settings
): Balance[] {
  const mine = leaves.filter(
    (l) => l.userId === userId && Number(l.from.slice(0, 4)) === year
  );
  const sum = (type: LeaveType, status: string) =>
    mine
      .filter((l) => l.type === type && l.status === status)
      .reduce((n, l) => n + l.days, 0);
  return (
    [
      ["casual", "Casual"],
      ["sick", "Sick"],
      ["paid", "Paid"],
    ] as const
  ).map(([type, label]) => {
    const allowance = settings.leaveAllowance[type];
    const used = sum(type, "approved");
    return {
      type,
      label,
      allowance,
      used,
      pending: sum(type, "pending"),
      remaining: allowance - used,
    };
  });
}
