"use client";

import { ChevronLeft, ChevronRight, ExternalLink, MapPinOff } from "lucide-react";
import { useMemo, useState } from "react";
import { MapView, type MapPoint } from "@/components/map-view";
import { PageHead } from "@/components/shell";
import { Button, Chip, EmptyState, inputCls, ModeChip, Tabs } from "@/components/ui";
import { useApp, useNow } from "@/lib/app";
import { fmtDistance, haversineMeters, mapsLink } from "@/lib/geo";
import { addDaysKey, fmtKey, fmtTime, toKey } from "@/lib/time";
import { keepsAttendance, type AttendanceRecord } from "@/lib/types";

type Range = "day" | "week";

/** Where people checked in and out. Employees only ever receive their own entries. */
export default function MapPage() {
  const { me, scope, isAdmin, userName } = useApp();
  const today = toKey(useNow(60000));
  const [range, setRange] = useState<Range>(isAdmin ? "day" : "week");
  const [date, setDate] = useState(today);
  const [who, setWho] = useState("all");
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);

  const { officeLat, officeLng, radiusM } = scope.settings;
  const office = useMemo(() => ({ lat: officeLat, lng: officeLng, radius: radiusM }), [officeLat, officeLng, radiusM]);
  const people = scope.users.filter((u) => keepsAttendance(u));
  const from = range === "day" ? date : addDaysKey(date, -6);

  const rows = useMemo(() => {
    const ids = new Set(scope.users.filter((u) => keepsAttendance(u)).map((u) => u.id));
    return scope.attendance
      .filter((a) => a.checkIn && ids.has(a.userId) && a.date >= from && a.date <= date && (who === "all" || a.userId === who))
      .sort((a, b) => b.date.localeCompare(a.date) || a.checkIn!.localeCompare(b.checkIn!));
  }, [scope.users, scope.attendance, from, date, who]);

  const points = useMemo<MapPoint[]>(
    () =>
      rows.flatMap((a) => {
        const base = { name: userName(a.userId), date: a.date };
        return [
          ...(a.checkInAt ? [{ ...base, id: `${a.id}-in`, kind: "in" as const, at: a.checkIn!, lat: a.checkInAt.lat, lng: a.checkInAt.lng }] : []),
          ...(a.checkOut && a.checkOutAt ? [{ ...base, id: `${a.id}-out`, kind: "out" as const, at: a.checkOut, lat: a.checkOutAt.lat, lng: a.checkOutAt.lng }] : []),
        ];
      }),
    [rows, userName]
  );

  const step = range === "day" ? 1 : 7;
  const next = addDaysKey(date, step);
  const arrow = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-bg text-ink hover:bg-line disabled:opacity-40";

  const line = (a: AttendanceRecord, kind: "in" | "out") => {
    const time = kind === "in" ? a.checkIn : a.checkOut;
    const at = kind === "in" ? a.checkInAt : a.checkOutAt;
    const word = kind === "in" ? "In" : "Out";
    if (!time)
      return <p className="flex min-h-11 items-center text-[15px] text-muted">{a.date === today ? "Not checked out yet" : "No check-out"}</p>;
    const d = at && haversineMeters(at.lat, at.lng, office.lat, office.lng);
    return (
      <div className="flex min-h-11 items-center gap-2 text-[15px]">
        <button
          type="button"
          disabled={!at}
          onClick={() => setFocus((f) => ({ id: `${a.id}-${kind}`, n: (f?.n ?? 0) + 1 }))}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left enabled:hover:text-berry"
        >
          <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${kind === "in" ? "bg-leaf-dark" : "bg-berry"}`} />
          <span className="font-medium tabular-nums">
            {word} {fmtTime(time)}
          </span>
          <span className="truncate text-muted">
            {d === undefined ? "Location not saved" : d <= office.radius ? "At the office" : `${fmtDistance(d)} from office`}
          </span>
        </button>
        {at && (
          <a
            href={mapsLink(at.lat, at.lng)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${word.toLowerCase()} location of ${userName(a.userId)} in Google Maps`}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-berry hover:bg-bg"
          >
            <ExternalLink size={16} />
          </a>
        )}
      </div>
    );
  };

  return (
    <>
      <PageHead
        title="Map,"
        lead={isAdmin ? "who was where." : "where you checked in."}
        text={isAdmin ? "Where everyone checked in and checked out." : "Where you checked in and checked out. You and your admins can see this."}
      />
      <div className="flex flex-wrap items-center gap-2 px-5 pt-4 sm:px-8">
        <Tabs
          label="Range"
          value={range}
          onChange={setRange}
          items={[
            { id: "day", label: "One day" },
            { id: "week", label: "7 days" },
          ]}
        />
        <div className="flex w-full items-center gap-2 sm:w-auto">
        <button className={arrow} onClick={() => setDate(addDaysKey(date, -step))} aria-label={range === "day" ? "Previous day" : "Previous 7 days"}>
          <ChevronLeft size={17} />
        </button>
        <span className="min-w-32 whitespace-nowrap text-center text-[15px] font-medium" aria-live="polite">
          {range === "day" ? fmtKey(date, "EEE, d MMM yyyy") : `${fmtKey(from, "d MMM")} – ${fmtKey(date, "d MMM yyyy")}`}
        </span>
        <button className={arrow} onClick={() => setDate(next > today ? today : next)} disabled={date >= today} aria-label={range === "day" ? "Next day" : "Next 7 days"}>
          <ChevronRight size={17} />
        </button>
        {date !== today && (
          <Button size="sm" variant="secondary" onClick={() => setDate(today)}>
            Today
          </Button>
        )}
        </div>
        {isAdmin && (
          <select className={`${inputCls} !w-auto lg:ml-auto`} value={who} onChange={(e) => setWho(e.target.value)} aria-label="Employee">
            <option value="all">Everyone</option>
            {people.map((u) => (
              <option key={u.id} value={u.id}>
                {u.id === me.id ? "Me" : u.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <section className="grid gap-x-10 gap-y-6 px-5 py-6 sm:px-8 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div>
          <MapView points={points} office={office} focus={focus} />
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
            <Chip icon={<span className="h-2.5 w-2.5 rounded-full bg-leaf-dark" />}>Check-in</Chip>
            <Chip icon={<span className="h-2.5 w-2.5 rounded-full bg-berry" />}>Check-out</Chip>
            <Chip icon={<span className="h-2.5 w-2.5 rounded-full bg-ink" />}>Several in one place</Chip>
            <Chip icon={<span className="h-2.5 w-2.5 rounded-full border border-berry bg-pink/40" />}>Office</Chip>
          </div>
        </div>
        <div className="xl:max-h-[600px] xl:overflow-y-auto">
          {rows.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {rows.map((a) => (
                <li key={a.id} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 truncate text-[17px] font-semibold tracking-[-0.025em]">
                      {isAdmin ? userName(a.userId) : fmtKey(a.date, "EEEE, d MMM")}
                    </p>
                    <span className="flex shrink-0 items-center gap-3">
                      {isAdmin && range === "week" && <span className="text-[13px] text-muted">{fmtKey(a.date, "EEE, d MMM")}</span>}
                      <ModeChip mode={a.mode} />
                    </span>
                  </div>
                  {line(a, "in")}
                  {line(a, "out")}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<MapPinOff size={20} />} title="No check-ins here" text={`${isAdmin ? "Nobody checked in" : "You did not check in"} during this time. Pick another day with the arrows.`} />
          )}
        </div>
      </section>
    </>
  );
}
