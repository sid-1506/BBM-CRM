import { dayInfo, holidayOn, isWeeklyOff, type DayInfo, type Rules } from "./attendance";
import { fmtTime, istHHmm } from "./time";
import { keepsAttendance, type LoginRequest, type PublicUser, type Scope } from "./types";

/** One day, told as a short story for admins. Pure: no storage access. */

export interface Row {
  user: PublicUser;
  info: DayInfo;
}

export interface RemoteRow extends Row {
  request?: LoginRequest;
}

export interface DaySummary {
  date: string;
  kind: "working" | "weekly-off" | "holiday";
  holidayName?: string;
  total: number;
  present: Row[];
  late: Row[];
  leftEarly: Row[];
  remote: RemoteRow[];
  onLeave: Row[];
  absent: Row[];
  missingCheckout: Row[];
  rejected: { user: PublicUser; request: LoginRequest }[];
  headline: string[];
}

const EARLY_GRACE_MIN = 15;
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const first = (u: PublicUser) => u.name.split(" ")[0];

const list = (names: string[]) =>
  names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

export function buildDaySummary(date: string, scope: Scope, rules: Rules, now = Date.now()): DaySummary {
  const users = scope.users.filter((u) => u.active && keepsAttendance(u) && u.joinedOn <= date);
  const rows: Row[] = users.map((user) => ({ user, info: dayInfo(user.id, date, rules, user.joinedOn, now) }));
  const holiday = holidayOn(date, scope.holidays);
  const endMin = toMin(scope.settings.workEnd) - EARLY_GRACE_MIN;

  const present = rows.filter((r) => !!r.info.checkIn);
  const s: DaySummary = {
    date,
    kind: holiday ? "holiday" : isWeeklyOff(date, scope.settings) ? "weekly-off" : "working",
    holidayName: holiday?.name,
    total: rows.length,
    present,
    late: present.filter((r) => r.info.late),
    leftEarly: present.filter((r) => r.info.checkOut && toMin(istHHmm(r.info.checkOut)) < endMin),
    remote: present
      .filter((r) => r.info.mode === "remote")
      .map((r) => ({
        ...r,
        request: scope.loginRequests.find((q) => q.userId === r.user.id && q.date === date && q.status === "approved"),
      })),
    onLeave: rows.filter((r) => r.info.state === "On Leave" || (r.info.leave?.halfDay && !!r.info.checkIn)),
    absent: rows.filter((r) => r.info.state === "Absent"),
    missingCheckout: rows.filter((r) => r.info.missingCheckout),
    rejected: scope.loginRequests
      .filter((q) => q.date === date && q.status === "rejected")
      .flatMap((request) => {
        const user = users.find((u) => u.id === request.userId);
        return user ? [{ user, request }] : [];
      }),
    headline: [],
  };

  const h = s.headline;
  if (date < rules.trackedFrom && !present.length) {
    h.push("no attendance was recorded.");
    return s;
  }
  if (s.kind !== "working" && !present.length) {
    h.push(s.kind === "holiday" ? `It was a holiday (${s.holidayName}). Nobody checked in.` : "It was the weekly off. Nobody checked in.");
    return s;
  }
  h.push(`${present.length} of ${s.total} people checked in.`);
  if (s.onLeave.length)
    h.push(`${list(s.onLeave.map((r) => first(r.user)))} ${s.onLeave.length === 1 ? "was" : "were"} on leave.`);
  for (const r of s.remote)
    h.push(
      `${first(r.user)} worked away from the office${r.request?.reason ? ` (${r.request.reason})` : ""}${
        r.request?.decidedBy ? `, approved by ${first(scope.users.find((u) => u.id === r.request!.decidedBy) ?? r.user)}` : ""
      }.`
    );
  if (s.leftEarly.length)
    h.push(
      `${list(s.leftEarly.map((r) => `${first(r.user)} (${fmtTime(r.info.checkOut)})`))} left early.`
    );
  if (s.late.length) h.push(`${list(s.late.map((r) => first(r.user)))} came in late.`);
  if (s.absent.length) h.push(`${list(s.absent.map((r) => first(r.user)))} ${s.absent.length === 1 ? "was" : "were"} absent without leave.`);
  if (s.missingCheckout.length) h.push(`${list(s.missingCheckout.map((r) => first(r.user)))} did not check out.`);
  if (!s.onLeave.length && !s.remote.length && !s.leftEarly.length && !s.late.length && !s.absent.length)
    h.push("Everyone was in the office on time and stayed the full day.");
  return s;
}
