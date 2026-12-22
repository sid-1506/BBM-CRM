export type Role = "super_admin" | "admin" | "employee";

export interface User {
  id: string;
  name: string;
  email: string;
  password: string;
  title: string;
  role: Role;
  active: boolean;
  joinedOn: string; // yyyy-MM-dd
}

/** A user as the UI sees it: never carries the password. */
export type PublicUser = Omit<User, "password">;

export type Status =
  | "Present"
  | "Late"
  | "Half Day"
  | "Absent"
  | "On Leave"
  | "Holiday"
  | "Weekly Off";

export const STATUSES: Status[] = [
  "Present",
  "Late",
  "Half Day",
  "Absent",
  "On Leave",
  "Holiday",
  "Weekly Off",
];

export type WorkMode = "office" | "remote";

export interface AttendanceRecord {
  id: string;
  userId: string;
  date: string; // yyyy-MM-dd in Asia/Kolkata
  checkIn?: string; // ISO timestamp
  checkOut?: string; // ISO timestamp
  checkInAt?: Coords; // where they were, when known
  checkOutAt?: Coords;
  mode?: WorkMode;
  statusOverride?: Status;
  corrected?: boolean;
  demo?: boolean;
}

export type RequestStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface LoginRequest {
  id: string;
  userId: string;
  date: string; // IST day the request belongs to
  createdAt: string;
  lat: number;
  lng: number;
  accuracy: number;
  distance: number;
  reason: string;
  status: RequestStatus;
  decidedBy?: string;
  decidedAt?: string;
  note?: string;
}

export type LeaveType = "casual" | "sick" | "paid" | "unpaid";

export const LEAVE_TYPES: { id: LeaveType; label: string }[] = [
  { id: "casual", label: "Casual" },
  { id: "sick", label: "Sick" },
  { id: "paid", label: "Paid" },
  { id: "unpaid", label: "Unpaid" },
];

export interface LeaveRequest {
  id: string;
  userId: string;
  type: LeaveType;
  from: string;
  to: string;
  halfDay: boolean;
  days: number; // working days only
  reason: string;
  status: RequestStatus;
  createdAt: string;
  decidedBy?: string;
  decidedAt?: string;
  note?: string;
  demo?: boolean;
}

export interface Holiday {
  id: string;
  date: string;
  name: string;
}

export interface Settings {
  officeLat: number;
  officeLng: number;
  radiusM: number;
  workStart: string; // HH:mm
  workEnd: string;
  lateAfter: string;
  halfDayHours: number;
  weeklyOff: number[]; // 0 = Sunday
  leaveAllowance: { casual: number; sick: number; paid: number };
}

export interface AuditEntry {
  id: string;
  at: string;
  actorId: string;
  targetUserId: string;
  date: string;
  change: string;
  reason: string;
}

export interface DB {
  version: number;
  seededOn: string;
  users: User[];
  attendance: AttendanceRecord[];
  loginRequests: LoginRequest[];
  leaves: LeaveRequest[];
  holidays: Holiday[];
  settings: Settings;
  audit: AuditEntry[];
}

/** What one signed-in person is allowed to read. Built by the data layer. */
export interface Scope {
  me: PublicUser;
  /** First day attendance was recorded. Nobody is absent before it. */
  trackedFrom: string;
  users: PublicUser[];
  attendance: AttendanceRecord[];
  loginRequests: LoginRequest[];
  leaves: LeaveRequest[];
  holidays: Holiday[];
  settings: Settings;
  audit: AuditEntry[];
}

export interface Coords {
  lat: number;
  lng: number;
  accuracy: number;
}

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  employee: "Employee",
};

/** The founder runs the app but does not check in, so no attendance is kept for them. */
export const keepsAttendance = (u: { role: Role }) => u.role !== "super_admin";

export const isAdminRole = (r: Role) => r === "admin" || r === "super_admin";
