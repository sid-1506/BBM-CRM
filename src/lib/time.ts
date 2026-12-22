import { addDays, format } from "date-fns";

/**
 * All dates and times are Asia/Kolkata (UTC+05:30, no daylight saving),
 * whatever the browser's own time zone is.
 * A "key" is a calendar day in IST written as yyyy-MM-dd.
 */
const IST_OFFSET_MS = 330 * 60 * 1000;

const shifted = (t: string | number | Date) =>
  new Date(new Date(t).getTime() + IST_OFFSET_MS);

export const toKey = (t: string | number | Date) =>
  shifted(t).toISOString().slice(0, 10);

export const todayKey = () => toKey(Date.now());

/** HH:mm (24h) in IST for a timestamp. */
export const istHHmm = (t: string | number | Date) =>
  shifted(t).toISOString().slice(11, 16);

/** ISO timestamp for a wall-clock time on an IST day. */
export const atIST = (key: string, hhmm: string) =>
  new Date(`${key}T${hhmm}:00+05:30`).toISOString();

export const fmtHHmm = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  const ap = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ap}`;
};

/** "10:05 am" in IST. */
export const fmtTime = (t?: string | number | Date) =>
  t ? fmtHHmm(istHHmm(t)) : "—";

/** A local Date standing for an IST calendar day, for date-fns maths. */
export const keyToDate = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const dateToKey = (d: Date) => format(d, "yyyy-MM-dd");

export const addDaysKey = (key: string, n: number) =>
  dateToKey(addDays(keyToDate(key), n));

export const dayOfWeek = (key: string) => keyToDate(key).getDay();

export const fmtKey = (key: string, pattern = "d MMM yyyy") =>
  format(keyToDate(key), pattern);

export const fmtDateTime = (t: string | number | Date) =>
  `${fmtKey(toKey(t), "d MMM")}, ${fmtTime(t)}`;

export const fmtDuration = (minutes: number) => {
  const m = Math.max(0, Math.round(minutes));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};

export const daysBetween = (from: string, to: string) => {
  const out: string[] = [];
  for (let k = from; k <= to; k = addDaysKey(k, 1)) out.push(k);
  return out;
};

export const monthKeys = (year: number, month: number) => {
  const first = dateToKey(new Date(year, month, 1));
  const last = dateToKey(new Date(year, month + 1, 0));
  return daysBetween(first, last);
};
