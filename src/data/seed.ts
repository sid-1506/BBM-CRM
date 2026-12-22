import type {
  AttendanceRecord,
  DB,
  Holiday,
  LeaveRequest,
  LeaveType,
  RequestStatus,
  Settings,
  User,
} from "@/lib/types";
import { countWorkingDays, isWorkingDay } from "@/lib/attendance";
import { addDaysKey, atIST, todayKey } from "@/lib/time";

/**
 * DEMO DATA. Everything here is sample data for the test version.
 * Attendance and leaves are generated relative to today's date.
 */

export const DB_VERSION = 1;

export const DEFAULT_SETTINGS: Settings = {
  officeLat: 19.456389096351103,
  officeLng: 72.81701723298922,
  radiusM: 100,
  workStart: "10:00",
  workEnd: "19:00",
  lateAfter: "10:15",
  halfDayHours: 4.5,
  weeklyOff: [0],
  leaveAllowance: { casual: 12, sick: 12, paid: 12 },
};

export const SEED_USERS: User[] = [
  { id: "u-junaid", name: "Junaid S. Khan", title: "Founder", email: "junaid@berryblast.demo", password: "founder123", role: "super_admin", active: true, joinedOn: "2021-04-01" },
  { id: "u-vikas", name: "Vikas T. Gupta", title: "Co-Founder", email: "vikas@berryblast.demo", password: "demo123", role: "employee", active: true, joinedOn: "2021-04-01" },
  { id: "u-meet", name: "Meet A. Buddhadev", title: "Brand Director", email: "meet@berryblast.demo", password: "demo123", role: "employee", active: true, joinedOn: "2022-01-10" },
  { id: "u-manan", name: "Manan Dave", title: "Growth Partner", email: "manan@berryblast.demo", password: "demo123", role: "employee", active: true, joinedOn: "2022-06-01" },
  { id: "u-riddhi", name: "Riddhi Bose", title: "Creative & Operation Head", email: "riddhi@berryblast.demo", password: "demo123", role: "employee", active: true, joinedOn: "2022-09-15" },
  { id: "u-shubham", name: "Shubham Gupta", title: "Meta Expert", email: "shubham@berryblast.demo", password: "demo123", role: "employee", active: true, joinedOn: "2023-03-01" },
  { id: "u-zeeshan", name: "Zeeshan Shaikh", title: "Senior Social Media Expert", email: "zeeshan@berryblast.demo", password: "demo123", role: "employee", active: true, joinedOn: "2023-07-17" },
];

const FIXED_HOLIDAYS: [string, string][] = [
  ["01-01", "New Year's Day"],
  ["01-26", "Republic Day"],
  ["05-01", "Maharashtra Day"],
  ["08-15", "Independence Day"],
  ["10-02", "Gandhi Jayanti"],
  ["12-25", "Christmas"],
];

// Small deterministic random generator, so every tab seeds identical data.
function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(
    Math.floor(minutes % 60)
  ).padStart(2, "0")}`;

export function buildSeed(today: string = todayKey()): DB {
  const settings: Settings = structuredClone(DEFAULT_SETTINGS);
  const year = Number(today.slice(0, 4));

  const holidays: Holiday[] = [year, year + 1].flatMap((y) =>
    FIXED_HOLIDAYS.map(([md, name]) => ({
      id: `h-${y}-${md}`,
      date: `${y}-${md}`,
      name,
    }))
  );

  const working = (key: string, step: 1 | -1) => {
    let k = key;
    while (!isWorkingDay(k, settings, holidays)) k = addDaysKey(k, step);
    return k;
  };

  const leave = (
    n: number,
    userId: string,
    type: LeaveType,
    fromOffset: number,
    length: number,
    status: RequestStatus,
    reason: string,
    extra: Partial<LeaveRequest> = {}
  ): LeaveRequest => {
    const from = working(addDaysKey(today, fromOffset), fromOffset < 0 ? -1 : 1);
    const to = working(addDaysKey(from, length - 1), 1);
    const halfDay = !!extra.halfDay;
    const days = halfDay ? 0.5 : countWorkingDays(from, to, settings, holidays);
    const decided = status === "approved" || status === "rejected";
    return {
      id: `l-seed-${n}`,
      userId,
      type,
      from,
      to: halfDay ? from : to,
      halfDay,
      days,
      reason,
      status,
      createdAt: atIST(addDaysKey(from, -4), "11:20"),
      decidedBy: decided ? "u-junaid" : undefined,
      decidedAt: decided ? atIST(addDaysKey(from, -3), "16:05") : undefined,
      demo: true,
      ...extra,
    };
  };

  const leaves: LeaveRequest[] = [
    leave(1, "u-riddhi", "casual", -12, 2, "approved", "Family function in Pune"),
    leave(2, "u-shubham", "sick", -6, 1, "approved", "Fever and cold"),
    leave(3, "u-meet", "sick", -18, 1, "approved", "Dentist appointment", { halfDay: true }),
    leave(4, "u-vikas", "casual", -21, 1, "rejected", "Personal work", { note: "Client pitch that day, please pick another date." }),
    leave(5, "u-zeeshan", "paid", 6, 3, "pending", "Trip to Goa with family"),
    leave(6, "u-manan", "casual", 10, 1, "approved", "Sister's engagement"),
  ];

  const attendance: AttendanceRecord[] = [];
  for (const u of SEED_USERS) {
    for (let back = 30; back >= 1; back--) {
      const date = addDaysKey(today, -back);
      if (!isWorkingDay(date, settings, holidays)) continue;
      const onLeave = leaves.find(
        (l) =>
          l.userId === u.id &&
          l.status === "approved" &&
          !l.halfDay &&
          l.from <= date &&
          l.to >= date
      );
      if (onLeave) continue;
      const r = rng(`${u.id}:${date}`);
      const roll = r();
      if (roll < 0.035) continue; // absent
      const inMin = 9 * 60 + 38 + r() * 46; // 9:38 to 10:24
      const halfDay =
        roll > 0.95 ||
        leaves.some((l) => l.userId === u.id && l.halfDay && l.from === date);
      const outMin = halfDay ? 13 * 60 + 20 + r() * 50 : 18 * 60 + 50 + r() * 55;
      const missingOut = roll > 0.035 && roll < 0.06;
      attendance.push({
        id: `a-${u.id}-${date}`,
        userId: u.id,
        date,
        checkIn: atIST(date, hhmm(inMin)),
        checkOut: missingOut ? undefined : atIST(date, hhmm(outMin)),
        mode: r() < 0.12 ? "remote" : "office",
        demo: true,
      });
    }
  }

  return {
    version: DB_VERSION,
    seededOn: today,
    users: structuredClone(SEED_USERS),
    attendance,
    loginRequests: [],
    leaves,
    holidays,
    settings,
    audit: [],
  };
}
