/**
 * THE DATA LAYER.
 *
 * Every read and write in the app goes through the async functions in this
 * file. UI code never touches localStorage or sessionStorage. To move to
 * Supabase, keep these function names and signatures and replace their bodies
 * (and store.ts / session.ts) with Supabase queries and Supabase Auth.
 *
 * Every action re-checks the actor's role here, not only in the menus.
 */
import { buildSeed, SEED_USERS } from "@/data/seed";
import { countWorkingDays, leaveBalances } from "@/lib/attendance";
import { haversineMeters } from "@/lib/geo";
import { atIST, fmtHHmm, istHHmm, todayKey, toKey } from "@/lib/time";
import {
  isAdminRole,
  keepsAttendance,
  type Coords,
  type DB,
  type LeaveRequest,
  type LeaveType,
  type LoginRequest,
  type PublicUser,
  type Role,
  type Scope,
  type Settings,
  type Status,
  type User,
  type WorkMode,
} from "@/lib/types";
import * as session from "./session";
import { readDB, subscribe, writeDB, readOpenedGifts, writeOpenedGift } from "./store";

export { subscribe };

export const WEAK_GPS_METERS = 100;

export class DbError extends Error {}

const fail = (message: string): never => {
  throw new DbError(message);
};

// Keeps every call asynchronous, as a real backend would be.
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

const uid = (p: string) =>
  `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const strip = ({ password: _pw, ...rest }: User): PublicUser => rest;

function actor(db: DB, id: string, need: "any" | "admin" | "super" = "any") {
  const u = db.users.find((x) => x.id === id && x.active);
  if (!u) return fail("Your session is no longer valid. Please log in again.");
  if (need === "admin" && !isAdminRole(u.role))
    return fail("Only admins can do this.");
  if (need === "super" && u.role !== "super_admin")
    return fail("Only the super admin can do this.");
  return u;
}

/** Only the first check-in of the day counts. */
function markCheckIn(db: DB, userId: string, at: string, mode: WorkMode, where: Coords) {
  const date = toKey(at);
  const rec = db.attendance.find((a) => a.userId === userId && a.date === date);
  if (rec?.checkIn) return;
  if (rec) {
    rec.checkIn = at;
    rec.mode = mode;
    rec.checkInAt = where;
  } else {
    db.attendance.push({ id: uid("a"), userId, date, checkIn: at, mode, checkInAt: where });
  }
}

/* ------------------------------------------------------------------ */
/* Sign in                                                             */
/* ------------------------------------------------------------------ */

export async function listDemoAccounts() {
  await tick();
  // Demo only: shows the seeded passwords so testers can sign in.
  const db = readDB();
  return SEED_USERS.filter((s) =>
    db.users.some((u) => u.id === s.id && u.active)
  ).map((s) => {
    const live = db.users.find((u) => u.id === s.id)!;
    return {
      name: live.name,
      title: live.title,
      role: live.role,
      email: live.email,
      password: live.password,
    };
  });
}

export type LoginStep =
  | { step: "in"; user: PublicUser }
  | { step: "location"; user: PublicUser }
  | { step: "waiting"; user: PublicUser; request: LoginRequest };

/** Step 1: email and password. Location comes after, for non-founders. */
export async function beginLogin(
  email: string,
  password: string
): Promise<LoginStep> {
  await tick();
  const db = readDB();
  const u = db.users.find(
    (x) => x.email.toLowerCase() === email.trim().toLowerCase()
  );
  if (!u || u.password !== password)
    return fail("Incorrect email or password.");
  if (!u.active)
    return fail("This account is deactivated. Please contact the founder.");
  const user = strip(u);
  const today = todayKey();

  if (u.role === "super_admin") {
    // The founder can log in from anywhere, and does not check in or out.
    session.setSessionUser(u.id);
    return { step: "in", user };
  }

  // An approval is valid for that person and that day only.
  const approvedToday = db.loginRequests.some(
    (r) => r.userId === u.id && r.date === today && r.status === "approved"
  );
  if (approvedToday) {
    session.setSessionUser(u.id);
    return { step: "in", user };
  }

  const pending = db.loginRequests.find(
    (r) => r.userId === u.id && r.status === "pending"
  );
  if (pending && pending.date === today) {
    session.setPendingLogin(pending.id);
    return { step: "waiting", user, request: pending };
  }
  if (pending) {
    pending.status = "cancelled";
    pending.note = "Expired at the end of the day.";
    writeDB(db);
  }
  return { step: "location", user };
}

export type LocationResult =
  | { step: "in" }
  | { step: "outside" | "weak"; distance: number; accuracy: number };

/** Step 2: the measured position. Inside the radius logs in and checks in. */
export async function submitLocation(
  userId: string,
  coords: Coords
): Promise<LocationResult> {
  await tick();
  const db = readDB();
  const u = actor(db, userId);
  const { officeLat, officeLng, radiusM } = db.settings;
  const distance = haversineMeters(coords.lat, coords.lng, officeLat, officeLng);
  if (coords.accuracy > WEAK_GPS_METERS)
    return { step: "weak", distance, accuracy: coords.accuracy };
  if (distance > radiusM)
    return { step: "outside", distance, accuracy: coords.accuracy };
  markCheckIn(db, u.id, new Date().toISOString(), "office", coords);
  writeDB(db);
  session.setSessionUser(u.id);
  return { step: "in" };
}

export async function requestRemoteLogin(
  userId: string,
  coords: Coords,
  reason: string
): Promise<LoginRequest> {
  await tick();
  const db = readDB();
  const u = actor(db, userId);
  // One pending request per person.
  const existing = db.loginRequests.find(
    (r) => r.userId === u.id && r.status === "pending"
  );
  if (existing) {
    session.setPendingLogin(existing.id);
    return existing;
  }
  const now = new Date().toISOString();
  const req: LoginRequest = {
    id: uid("lr"),
    userId: u.id,
    date: toKey(now),
    createdAt: now,
    lat: coords.lat,
    lng: coords.lng,
    accuracy: coords.accuracy,
    distance: haversineMeters(
      coords.lat,
      coords.lng,
      db.settings.officeLat,
      db.settings.officeLng
    ),
    reason: reason.trim(),
    status: "pending",
  };
  db.loginRequests.push(req);
  writeDB(db);
  session.setPendingLogin(req.id);
  return req;
}

/** The waiting screen reads its own request (kept across a page reload). */
export async function getPendingLoginRequest() {
  await tick();
  const id = session.getPendingLogin();
  if (!id) return null;
  const db = readDB();
  const request = db.loginRequests.find((r) => r.id === id);
  if (!request) {
    session.clearPendingLogin();
    return null;
  }
  const user = db.users.find((u) => u.id === request.userId);
  const admin = db.users.find((u) => u.id === request.decidedBy);
  return {
    request,
    userName: user?.name ?? "",
    decidedByName: admin?.name,
    expired: request.date !== todayKey(),
  };
}

export async function cancelLoginRequest() {
  await tick();
  const id = session.getPendingLogin();
  const db = readDB();
  const req = db.loginRequests.find((r) => r.id === id);
  if (req && req.status === "pending") {
    req.status = "cancelled";
    req.decidedAt = new Date().toISOString();
    writeDB(db);
  }
  session.clearPendingLogin();
}

export async function dismissPendingLogin() {
  await tick();
  session.clearPendingLogin();
}

/** Called by the waiting screen once an admin has approved. */
export async function finalizeApprovedLogin() {
  await tick();
  const id = session.getPendingLogin();
  const db = readDB();
  const req = db.loginRequests.find((r) => r.id === id);
  if (!req || req.status !== "approved")
    return fail("This request has not been approved.");
  if (req.date !== todayKey())
    return fail("That approval was for another day. Please log in again.");
  actor(db, req.userId);
  session.setSessionUser(req.userId);
  session.clearPendingLogin();
}

export async function getSessionUserId() {
  await tick();
  return session.getSessionUser();
}

/** Logging out does not check the user out. */
export async function signOut() {
  await tick();
  session.clearSessionUser();
}

/* ------------------------------------------------------------------ */
/* Reading                                                             */
/* ------------------------------------------------------------------ */

/** Everything the actor may see. Employees only ever get their own rows. */
export async function fetchScope(actorId: string): Promise<Scope | null> {
  await tick();
  const db = readDB();
  const me = db.users.find((u) => u.id === actorId && u.active);
  if (!me) return null;
  const admin = isAdminRole(me.role);
  const own = <T extends { userId: string }>(rows: T[]) =>
    admin ? rows : rows.filter((r) => r.userId === me.id);
  return {
    me: strip(me),
    // Corrections can be made on older days, so they do not move the start back.
    trackedFrom: db.attendance.reduce((min, r) => (!r.corrected && r.date < min ? r.date : min), db.seededOn),
    users: (admin ? db.users : [me]).map(strip),
    attendance: own(db.attendance),
    loginRequests: own(db.loginRequests),
    leaves: own(db.leaves),
    holidays: [...db.holidays].sort((a, b) => a.date.localeCompare(b.date)),
    settings: db.settings,
    audit: admin ? db.audit : [],
  };
}

/* ------------------------------------------------------------------ */
/* Attendance                                                          */
/* ------------------------------------------------------------------ */

/** The location is saved when there is one, but a missing one never blocks a check-out. */
export async function checkOut(actorId: string, coords?: Coords) {
  await tick();
  const db = readDB();
  const u = actor(db, actorId);
  if (!keepsAttendance(u)) return fail("Attendance is not kept for the founder.");
  const today = todayKey();
  const rec = db.attendance.find((a) => a.userId === u.id && a.date === today);
  if (!rec?.checkIn) return fail("You have not checked in today.");
  if (rec.checkOut) return fail("You have already checked out today.");
  rec.checkOut = new Date().toISOString();
  rec.checkOutAt = coords;
  writeDB(db);
}

/**
 * Reopens today after a check-out. The first check-in time stays. Office staff
 * must be at the office again; people approved as remote today need no location. The removed check-out is kept in the change log.
 */
export async function checkInAgain(actorId: string, coords?: Coords) {
  await tick();
  const db = readDB();
  const u = actor(db, actorId);
  if (!keepsAttendance(u)) return fail("Attendance is not kept for the founder.");
  const today = todayKey();
  const rec = db.attendance.find((a) => a.userId === u.id && a.date === today);
  if (!rec?.checkIn || !rec.checkOut) return fail("You are not checked out today.");
  if (rec.mode !== "remote") {
    if (!coords) return fail("Your location is needed to check in again.");
    const { officeLat, officeLng, radiusM } = db.settings;
    if (coords.accuracy > WEAK_GPS_METERS)
      return fail("Weak GPS signal. Move near a window and try again.");
    if (haversineMeters(coords.lat, coords.lng, officeLat, officeLng) > radiusM)
      return fail("You are not at the office. Ask an admin to correct your check-out.");
  }
  db.audit.unshift({
    id: uid("au"),
    at: new Date().toISOString(),
    actorId: u.id,
    targetUserId: u.id,
    date: today,
    change: `Check-out: ${fmtHHmm(istHHmm(rec.checkOut))} → none`,
    reason: "Checked in again",
  });
  db.audit = db.audit.slice(0, 200);
  rec.checkOut = undefined;
  rec.checkOutAt = undefined;
  writeDB(db);
}

export async function decideLoginRequest(
  actorId: string,
  requestId: string,
  decision: "approved" | "rejected",
  note = ""
) {
  await tick();
  const db = readDB();
  const a = actor(db, actorId, "admin");
  const req = db.loginRequests.find((r) => r.id === requestId);
  if (!req) return fail("This request no longer exists.");
  if (req.userId === a.id) return fail("You cannot decide your own request.");
  if (req.status !== "pending")
    return fail(`This request was already ${req.status}.`);
  req.status = decision;
  req.decidedBy = a.id;
  req.decidedAt = new Date().toISOString();
  req.note = note.trim() || undefined;
  // Remote check-in uses the time the person first asked, not the approval time.
  if (decision === "approved")
    markCheckIn(db, req.userId, req.createdAt, "remote", { lat: req.lat, lng: req.lng, accuracy: req.accuracy });
  writeDB(db);
}

export interface CorrectionInput {
  userId: string;
  date: string;
  checkIn: string; // HH:mm or ""
  checkOut: string; // HH:mm or ""
  mode: WorkMode | "";
  statusOverride: Status | "";
  reason: string;
}

export async function correctAttendance(actorId: string, input: CorrectionInput) {
  await tick();
  const db = readDB();
  const a = actor(db, actorId, "admin");
  if (!input.reason.trim()) return fail("A reason is required.");
  if (input.date > todayKey()) return fail("You cannot edit a future date.");
  if (!db.users.some((u) => u.id === input.userId))
    return fail("Employee not found.");
  if (input.checkOut && !input.checkIn)
    return fail("Add a check-in time before a check-out time.");
  if (input.checkIn && input.checkOut && input.checkOut <= input.checkIn)
    return fail("Check-out must be after check-in.");

  let rec = db.attendance.find(
    (r) => r.userId === input.userId && r.date === input.date
  );
  const show = (iso?: string) => (iso ? fmtHHmm(istHHmm(iso)) : "none");
  const before = {
    in: show(rec?.checkIn),
    out: show(rec?.checkOut),
    mode: rec?.mode ?? "none",
    status: rec?.statusOverride ?? "auto",
  };
  if (!rec) {
    rec = { id: uid("a"), userId: input.userId, date: input.date };
    db.attendance.push(rec);
  }
  const keep = (iso: string | undefined, hhmm: string) =>
    !hhmm ? undefined : iso && istHHmm(iso) === hhmm ? iso : atIST(input.date, hhmm);
  // A location only belongs to the moment it was measured, so a new time drops it.
  const [oldIn, oldOut] = [rec.checkIn, rec.checkOut];
  rec.checkIn = keep(oldIn, input.checkIn);
  rec.checkOut = keep(oldOut, input.checkOut);
  if (rec.checkIn !== oldIn) rec.checkInAt = undefined;
  if (rec.checkOut !== oldOut) rec.checkOutAt = undefined;
  rec.mode = input.checkIn ? input.mode || rec.mode || "office" : undefined;
  rec.statusOverride = input.statusOverride || undefined;
  rec.corrected = true;
  const after = {
    in: show(rec.checkIn),
    out: show(rec.checkOut),
    mode: rec.mode ?? "none",
    status: rec.statusOverride ?? "auto",
  };
  const parts = (
    [
      ["Check-in", before.in, after.in],
      ["Check-out", before.out, after.out],
      ["Mode", before.mode, after.mode],
      ["Status", before.status, after.status],
    ] as const
  )
    .filter(([, b, c]) => b !== c)
    .map(([label, b, c]) => `${label}: ${b} → ${c}`);
  if (!parts.length) return fail("Nothing was changed.");
  db.audit.unshift({
    id: uid("au"),
    at: new Date().toISOString(),
    actorId: a.id,
    targetUserId: input.userId,
    date: input.date,
    change: parts.join("; "),
    reason: input.reason.trim(),
  });
  db.audit = db.audit.slice(0, 200);
  writeDB(db);
}

/* ------------------------------------------------------------------ */
/* Leaves                                                              */
/* ------------------------------------------------------------------ */

function checkBalance(db: DB, leave: Pick<LeaveRequest, "userId" | "type" | "from" | "days">, includePending: boolean) {
  if (leave.type === "unpaid") return;
  const bal = leaveBalances(
    leave.userId,
    Number(leave.from.slice(0, 4)),
    db.leaves,
    db.settings
  ).find((b) => b.type === leave.type)!;
  const free = bal.remaining - (includePending ? bal.pending : 0);
  if (leave.days > free)
    fail(
      `Not enough ${bal.label} leave: ${Math.max(0, free)} day(s) available, ${leave.days} needed.`
    );
}

export interface LeaveInput {
  type: LeaveType;
  from: string;
  to: string;
  halfDay: boolean;
  reason: string;
}

export async function applyLeave(actorId: string, input: LeaveInput) {
  await tick();
  const db = readDB();
  const u = actor(db, actorId);
  const { type, from, halfDay } = input;
  const to = halfDay ? from : input.to;
  if (!from || !to || to < from) return fail("Choose a valid date range.");
  if (!input.reason.trim()) return fail("Please add a reason.");
  if (from < todayKey() && type !== "sick")
    return fail("Past dates are only allowed for Sick leave.");
  const clash = db.leaves.find(
    (l) =>
      l.userId === u.id &&
      (l.status === "pending" || l.status === "approved") &&
      l.from <= to &&
      l.to >= from
  );
  if (clash)
    return fail("These dates overlap a leave you have already requested.");
  const working = countWorkingDays(from, to, db.settings, db.holidays);
  if (working === 0)
    return fail("There are no working days in this range.");
  const days = halfDay ? 0.5 : working;
  checkBalance(db, { userId: u.id, type, from, days }, true);
  db.leaves.push({
    id: uid("l"),
    userId: u.id,
    type,
    from,
    to,
    halfDay,
    days,
    reason: input.reason.trim(),
    status: "pending",
    createdAt: new Date().toISOString(),
  });
  writeDB(db);
}

export async function cancelLeave(actorId: string, leaveId: string) {
  await tick();
  const db = readDB();
  const a = actor(db, actorId);
  const l = db.leaves.find((x) => x.id === leaveId);
  if (!l) return fail("Leave request not found.");
  if (l.userId !== a.id && a.role !== "super_admin")
    return fail("You can only cancel your own leave.");
  if (l.status !== "pending" && l.status !== "approved")
    return fail(`This leave is already ${l.status}.`);
  l.status = "cancelled"; // the balance is derived, so it is restored
  l.decidedAt = new Date().toISOString();
  writeDB(db);
}

export async function decideLeave(
  actorId: string,
  leaveId: string,
  decision: "approved" | "rejected",
  note = ""
) {
  await tick();
  const db = readDB();
  const a = actor(db, actorId, "admin");
  const l = db.leaves.find((x) => x.id === leaveId);
  if (!l) return fail("Leave request not found.");
  if (l.userId === a.id && a.role !== "super_admin")
    return fail("You cannot decide your own leave.");
  if (l.status !== "pending")
    return fail(`This leave was already ${l.status}.`);
  if (decision === "approved") checkBalance(db, l, false);
  l.status = decision;
  l.decidedBy = a.id;
  l.decidedAt = new Date().toISOString();
  l.note = note.trim() || undefined;
  writeDB(db);
}

/* ------------------------------------------------------------------ */
/* Employees (super admin)                                             */
/* ------------------------------------------------------------------ */

export interface UserInput {
  id?: string;
  name: string;
  email: string;
  title: string;
  role: Role;
  active: boolean;
  password?: string;
}

export async function saveUser(actorId: string, input: UserInput) {
  await tick();
  const db = readDB();
  const a = actor(db, actorId, "super");
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name) return fail("Name is required.");
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Enter a valid email.");
  if (db.users.some((u) => u.email.toLowerCase() === email && u.id !== input.id))
    return fail("Another employee already uses this email.");
  if (input.password && input.password.length < 6)
    return fail("Password needs at least 6 characters.");

  if (input.id) {
    const u = db.users.find((x) => x.id === input.id);
    if (!u) return fail("Employee not found.");
    if (u.id === a.id && (input.role !== u.role || !input.active))
      return fail("You cannot change your own role or deactivate yourself.");
    if (u.id !== a.id && input.role === "super_admin")
      return fail("There can be only one super admin.");
    Object.assign(u, { name, email, title: input.title.trim(), role: input.role, active: input.active });
    if (input.password) u.password = input.password;
  } else {
    if (!input.password) return fail("Set a password for the new employee.");
    if (input.role === "super_admin")
      return fail("There can be only one super admin.");
    db.users.push({
      id: uid("u"),
      name,
      email,
      title: input.title.trim(),
      role: input.role,
      active: input.active,
      password: input.password,
      joinedOn: todayKey(),
    });
  }
  writeDB(db);
}

export async function changePassword(actorId: string, current: string, next: string) {
  await tick();
  const db = readDB();
  const u = actor(db, actorId);
  if (u.password !== current) return fail("Current password is incorrect.");
  if (next.length < 6) return fail("New password needs at least 6 characters.");
  u.password = next;
  writeDB(db);
}

/* ------------------------------------------------------------------ */
/* Settings (super admin)                                              */
/* ------------------------------------------------------------------ */

export async function saveSettings(actorId: string, s: Settings) {
  await tick();
  const db = readDB();
  actor(db, actorId, "super");
  const num = (n: number) => typeof n === "number" && Number.isFinite(n);
  if (!num(s.officeLat) || Math.abs(s.officeLat) > 90) return fail("Latitude must be between -90 and 90.");
  if (!num(s.officeLng) || Math.abs(s.officeLng) > 180) return fail("Longitude must be between -180 and 180.");
  if (!num(s.radiusM) || s.radiusM < 10) return fail("Radius must be at least 10 metres.");
  if (!(s.workStart < s.workEnd)) return fail("Office end time must be after the start time.");
  if (s.lateAfter < s.workStart || s.lateAfter >= s.workEnd) return fail("Late time must fall within office hours.");
  if (!num(s.halfDayHours) || s.halfDayHours <= 0) return fail("Half-day hours must be more than 0.");
  for (const k of ["casual", "sick", "paid"] as const)
    if (!num(s.leaveAllowance[k]) || s.leaveAllowance[k] < 0)
      return fail("Leave balances cannot be negative.");
  if (s.weeklyOff.length > 6) return fail("At least one working day is needed.");
  db.settings = s;
  writeDB(db);
}

export async function addHoliday(actorId: string, date: string, name: string) {
  await tick();
  const db = readDB();
  actor(db, actorId, "super");
  if (!date || !name.trim()) return fail("Add a date and a name.");
  if (db.holidays.some((h) => h.date === date))
    return fail("There is already a holiday on this date.");
  db.holidays.push({ id: uid("h"), date, name: name.trim() });
  writeDB(db);
}

export async function deleteHoliday(actorId: string, holidayId: string) {
  await tick();
  const db = readDB();
  actor(db, actorId, "super");
  db.holidays = db.holidays.filter((h) => h.id !== holidayId);
  writeDB(db);
}

export async function resetDemoData(actorId: string) {
  await tick();
  actor(readDB(), actorId, "super");
  writeDB(buildSeed());
}

/* ------------------------------------------------------------------ */
/* Gift from Voyager Studio                                            */
/* ------------------------------------------------------------------ */

const GIFT_FOR = ["u-junaid", "u-meet"];

/** True until the person opens their gift. It never comes back after that. */
export async function hasGiftWaiting(actorId: string) {
  await tick();
  return GIFT_FOR.includes(actorId) && !readOpenedGifts().includes(actorId);
}

export async function markGiftOpened(actorId: string) {
  await tick();
  writeOpenedGift(actorId);
}
