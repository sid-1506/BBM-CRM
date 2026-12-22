"use client";

import { AlertTriangle, ArrowRight, CalendarCheck, CalendarDays, Inbox, LogIn, LogOut, Newspaper, UserRound, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DayRows } from "@/components/day-rows";
import { PageHead, usePendingCount } from "@/components/shell";
import { AttendanceRow, Avatar, Button, ConfirmDialog, ModeChip, Section, Stat, StateChip } from "@/components/ui";
import { useApp, useNow } from "@/lib/app";
import { dayInfo, leaveBalances, summarize, type DayInfo } from "@/lib/attendance";
import { checkInAgain, checkOut, signOut } from "@/lib/db";
import { getPosition } from "@/lib/geo";
import { buildDaySummary } from "@/lib/summary";
import { addDaysKey, daysBetween, fmtDuration, fmtHHmm, fmtKey, fmtTime, toKey } from "@/lib/time";
import { keepsAttendance } from "@/lib/types";

const words = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = Math.floor(minutes % 60);
  return [h && `${h}h`, (m || !h) && `${m}m`].filter(Boolean).join(" ");
};

/** Today, said as one sentence. */
function sentence(info: DayInfo) {
  const min = info.minutes ?? 0;
  if (info.working) return min < 1 ? "you are checked in." : `you have worked ${words(min)} today.`;
  if (info.checkOut) return "you are done for today.";
  if (info.state === "On Leave") return "enjoy your day off.";
  if (info.state === "Holiday" || info.state === "Weekly Off") return "it is a day off today.";
  return "you have not checked in yet.";
}

function Tile({ href, icon: Icon, title, text }: { href: string; icon: LucideIcon; title: string; text: string }) {
  return (
    <Link href={href} className="group border-b border-line py-6 pr-3 odd:border-r even:pl-5 lg:border-r lg:pl-6 lg:first:pl-0 lg:last:border-r-0">
      <Icon size={27} strokeWidth={1.4} className="text-soft transition-colors group-hover:text-berry" />
      <p className="mt-5 text-xl font-semibold tracking-[-0.035em] text-ink">{title}</p>
      <p className="mt-0.5 text-sm text-muted">{text}</p>
    </Link>
  );
}

export default function OverviewPage() {
  const { me, scope, rules, run, isAdmin, isSuper } = useApp();
  const router = useRouter();
  const now = useNow(15000);
  const today = toKey(now);
  const pending = usePendingCount();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const info = dayInfo(me.id, today, rules, me.joinedOn, now);

  const { month, recent, yesterday, team } = useMemo(() => {
    const at = (d: string) => dayInfo(me.id, d, rules, me.joinedOn, now);
    const active = scope.users.filter((u) => u.active && keepsAttendance(u));
    return {
      month: summarize(daysBetween(today.slice(0, 8) + "01", today).map(at)),
      recent: daysBetween(addDaysKey(today, -6), addDaysKey(today, -1))
        .map(at)
        .filter((d) => d.state !== "None")
        .reverse(),
      yesterday: isAdmin ? buildDaySummary(addDaysKey(today, -1), scope, rules, now) : null,
      team: active
        .map((user) => ({ user, info: dayInfo(user.id, today, rules, user.joinedOn, now) }))
        .sort((a, b) => Number(!!b.info.checkIn) - Number(!!a.info.checkIn) || a.user.name.localeCompare(b.user.name)),
    };
  }, [me.id, me.joinedOn, rules, scope, today, now, isAdmin]);

  const inToday = team.filter((t) => t.info.checkIn).length;
  const people = team.length;

  const balances = leaveBalances(me.id, Number(today.slice(0, 4)), scope.leaves, scope.settings);
  const left = balances.reduce((n, b) => n + b.remaining, 0);

  const doCheckOut = async () => {
    setBusy(true);
    const coords = await getPosition().catch(() => undefined);
    await run(
      () => checkOut(me.id, coords),
      coords ? "You are checked out. See you tomorrow!" : "You are checked out, but your location could not be saved."
    );
    setBusy(false);
    setConfirm(false);
  };

  const doCheckInAgain = async () => {
    setBusy(true);
    await run(async () => {
      const coords =
        info.mode === "remote"
          ? undefined
          : await getPosition().catch(() => {
              throw new Error("We could not get your location. Allow location for this site and try again.");
            });
      await checkInAgain(me.id, coords);
    }, "You are checked in again.");
    setBusy(false);
  };

  return (
    <>
      <PageHead title={`Hi ${me.name.split(" ")[0]},`} lead={isSuper ? `${inToday} of ${people} are in today.` : sentence(info)}
        aside={
          <>
            <p className="text-[64px] font-semibold leading-none tracking-[-0.055em] tabular-nums xl:text-[84px]">{fmtTime(now)}</p>
            <p className="mt-3 text-[17px] text-muted">{fmtKey(today, "EEEE, d MMMM")}</p>
            <p className="mt-1 text-[15px] text-muted">
              Office hours {fmtHHmm(scope.settings.workStart)} – {fmtHHmm(scope.settings.workEnd)}
            </p>
          </>
        }
      />

      {!isSuper && <div className="px-5 sm:px-8">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-muted">
          <StateChip state={info.state} />
          <ModeChip mode={info.checkIn ? info.mode : undefined} />
          {info.checkIn && <span>In {fmtTime(info.checkIn)}</span>}
          {info.checkOut && (
            <span>
              Out {fmtTime(info.checkOut)} · {fmtDuration(info.minutes ?? 0)}
            </span>
          )}
        </div>
        {info.working && (
          <Button className="mt-6 w-full sm:w-auto sm:min-w-48" onClick={() => setConfirm(true)}>
            <LogOut size={17} /> Check out
          </Button>
        )}
        {info.checkOut && (
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Button className="sm:min-w-48" onClick={doCheckInAgain} loading={busy}>
              {!busy && <LogIn size={17} />} Check in again
            </Button>
            <Button
              variant="secondary"
              onClick={async () => {
                await signOut();
                router.replace("/login");
              }}
            >
              Log out
            </Button>
          </div>
        )}
      </div>}

      <div className="px-5 pt-8 sm:px-8">
        <nav aria-label="Shortcuts" className="grid grid-cols-2 border-t border-line lg:grid-cols-4">
          {isAdmin ? (
            <>
              <Tile href="/summary" icon={Newspaper} title="Yesterday" text="What happened" />
              <Tile href="/requests" icon={Inbox} title="Requests" text={pending ? `${pending} waiting for you` : "Nothing waiting"} />
              <Tile href="/team" icon={Users} title="Team" text={`${inToday} of ${people} are in`} />
              <Tile href="/leaves" icon={CalendarDays} title="Leaves" text="Team calendar" />
            </>
          ) : (
            <>
              <Tile href="/leaves?apply=1" icon={CalendarDays} title="Apply leave" text={`${left} days left`} />
              <Tile href="/attendance" icon={CalendarCheck} title="Attendance" text="Day by day" />
              <Tile href="/leaves" icon={Inbox} title="My requests" text="Status of your leaves" />
              <Tile href="/profile" icon={UserRound} title="Profile" text="Details, password" />
            </>
          )}
        </nav>
      </div>

      <div className="xl:grid xl:grid-cols-2">
        <div>
      {yesterday && (
        <Section
          title="Yesterday"
          right={
            <Link href="/summary" className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-medium text-berry hover:underline">
              See all <ArrowRight size={16} />
            </Link>
          }
        >
          <ul className="max-w-3xl space-y-1 text-xl font-medium leading-snug tracking-[-0.03em] text-soft sm:text-[28px]">
            {yesterday.headline.map((l, i) => (
              <li key={l} className={i === 0 ? "text-ink" : ""}>
                {l}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {!isSuper && <Section title={fmtKey(today, "MMMM")}>
        <div className="grid grid-cols-3 gap-x-4 gap-y-7 pt-1 sm:grid-cols-5">
          <Stat label="Present" value={month.present} tone="green" />
          <Stat label="Late" value={month.late} tone="peach" />
          <Stat label="Half day" value={month.halfDay} tone="lavender" />
          <Stat label="Absent" value={month.absent} tone="rose" />
          <Stat label="On leave" value={month.onLeave} tone="pink" />
        </div>
        {month.missingCheckout > 0 && (
          <p className="mt-6 flex items-start gap-2 text-sm text-[#982B22]">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {month.missingCheckout} day(s) have a missing check-out. Ask an admin to correct them.
          </p>
        )}
      </Section>}

      {!isAdmin && (
        <Section title="Leave left" className="hidden xl:block">
          <div className="grid grid-cols-3 gap-4 pt-1">
            {balances.map((b) => (
              <Stat key={b.type} label={`${b.label}, of ${b.allowance}`} value={b.remaining} />
            ))}
          </div>
        </Section>
      )}
        </div>
        <Section title={isSuper ? "Team today" : "Last few days"} className="xl:my-9 xl:border-l xl:border-line xl:!py-0">
          {isSuper ? (
            team.map(({ user, info: i }) => (
              <div key={user.id} className="border-b border-line py-3.5 last:border-b-0">
                <AttendanceRow info={i} title={user.name} badge={<Avatar name={user.name} size={40} />} />
              </div>
            ))
          ) : (
            <DayRows days={recent} today={today} />
          )}
        </Section>
      </div>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={doCheckOut}
        loading={busy}
        title="Check out for today?"
        text={`You have worked ${fmtDuration(info.minutes ?? 0)} today. Your location is saved with your check-out. Checked out by mistake? You can check in again from Home.`}
        confirmLabel="Yes, check out"
      />
    </>
  );
}
