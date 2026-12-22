"use client";

import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { useMemo, useState } from "react";
import { leaveLabel } from "@/components/requests";
import { PageHead } from "@/components/shell";
import { Button, TONES, type Tone } from "@/components/ui";
import { useApp, useNow } from "@/lib/app";
import { fmtDistance, mapsLink } from "@/lib/geo";
import { buildDaySummary } from "@/lib/summary";
import { addDaysKey, fmtDuration, fmtKey, fmtTime, toKey } from "@/lib/time";

function Group({ tone, title, count, children }: { tone: Tone; title: string; count: number; children: React.ReactNode }) {
  if (!count) return null;
  return (
    <section className="border-t border-line pt-5">
      <h2 className="mb-1 flex items-center gap-2 text-[15px] font-medium text-muted">
        <span className={`h-2 w-2 rounded-full ${TONES[tone].dot}`} />
        {title}
      </h2>
      <ul>{children}</ul>
    </section>
  );
}

function Person({ name, line, extra }: { name: string; line: string; extra?: React.ReactNode }) {
  return (
    <li className="py-3">
      <div>
        <p className="text-xl font-semibold tracking-[-0.035em]">{name}</p>
        <p className="text-[15px] text-ink">{line}</p>
        {extra}
      </div>
    </li>
  );
}

export default function SummaryPage() {
  const { scope, rules, userName } = useApp();
  const now = useNow(60000);
  const today = toKey(now);
  const yesterday = addDaysKey(today, -1);
  const [date, setDate] = useState(yesterday);

  const s = useMemo(() => buildDaySummary(date, scope, rules, now), [date, scope, rules, now]);
  const label = date === yesterday ? "Yesterday" : date === today ? "Today so far" : fmtKey(date, "EEEE");
  const arrow = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-bg text-ink hover:bg-line disabled:opacity-40";

  return (
    <>
      <PageHead
        title={`${label},`}
        lead={s.headline[0]}
        actions={
          <>
            <button className={arrow} onClick={() => setDate(addDaysKey(date, -1))} aria-label="Previous day">
              <ChevronLeft size={19} />
            </button>
            <span className="min-w-36 px-1 text-center text-[15px] font-medium">{fmtKey(date, "EEE, d MMM yyyy")}</span>
            <button className={arrow} onClick={() => setDate(addDaysKey(date, 1))} disabled={date >= today} aria-label="Next day">
              <ChevronRight size={19} />
            </button>
            {date !== yesterday && (
              <Button variant="ghost" onClick={() => setDate(yesterday)}>
                Back to yesterday
              </Button>
            )}
          </>
        }
      />

      {s.headline.length > 1 && (
        <ul key={date} className="max-w-4xl animate-fade lg:max-w-none space-y-1 px-5 py-4 text-xl font-medium leading-snug tracking-[-0.03em] sm:px-8 sm:text-[28px]">
          {s.headline.slice(1).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}

      <div key={`l-${date}`} className="stagger grid gap-x-14 gap-y-5 px-5 pt-6 sm:px-8 lg:grid-cols-2 2xl:grid-cols-3">
        <Group tone="pink" title="On leave" count={s.onLeave.length}>
          {s.onLeave.map(({ user, info }) => (
            <Person
              key={user.id}
              name={user.name}
              line={`${info.leave ? leaveLabel(info.leave.type) : "Leave"}${info.leave?.halfDay ? " · half day" : ""}`}
              extra={
                info.leave && (
                  <p className="mt-1 text-[13px] text-muted">
                    “{info.leave.reason}”{info.leave.decidedBy ? ` · approved by ${userName(info.leave.decidedBy)}` : ""}
                  </p>
                )
              }
            />
          ))}
        </Group>

        <Group
          tone="lavender"
          title="Away from the office (approved)"
          count={s.remote.length}
        >
          {s.remote.map(({ user, info, request }) => (
            <Person
              key={user.id}
              name={user.name}
              line={request?.reason || "No reason was given"}
              extra={
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
                  <span>In {fmtTime(info.checkIn)}</span>
                  {request && (
                    <>
                      <span>· {fmtDistance(request.distance)} from office</span>
                      {request.decidedBy && <span>· approved by {userName(request.decidedBy)}</span>}
                      <a
                        href={mapsLink(request.lat, request.lng)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-8 items-center gap-1 font-medium text-berry hover:underline"
                      >
                        Map <ExternalLink size={12} />
                      </a>
                    </>
                  )}
                </p>
              }
            />
          ))}
        </Group>

        <Group tone="peach" title="Left early" count={s.leftEarly.length}>
          {s.leftEarly.map(({ user, info }) => (
            <Person
              key={user.id}
              name={user.name}
              line={`Checked out at ${fmtTime(info.checkOut)} · worked ${info.minutes != null ? fmtDuration(info.minutes) : "—"}`}
            />
          ))}
        </Group>

        <Group tone="sand" title="Came in late" count={s.late.length}>
          {s.late.map(({ user, info }) => (
            <Person key={user.id} name={user.name} line={`Checked in at ${fmtTime(info.checkIn)}`} />
          ))}
        </Group>

        <Group tone="rose" title="Absent without leave" count={s.absent.length}>
          {s.absent.map(({ user }) => (
            <Person key={user.id} name={user.name} line="No check-in and no approved leave" />
          ))}
        </Group>

        <Group
          tone="gray"
          title="Did not check out"
          count={s.missingCheckout.length}
        >
          {s.missingCheckout.map(({ user, info }) => (
            <Person key={user.id} name={user.name} line={`Checked in at ${fmtTime(info.checkIn)}, no check-out recorded`} />
          ))}
        </Group>

        {s.rejected.length > 0 && (
          <Group tone="rose" title="Remote login rejected" count={s.rejected.length}>
            {s.rejected.map(({ user, request }) => (
              <Person
                key={request.id}
                name={user.name}
                line={request.reason || "No reason was given"}
                extra={
                  <p className="mt-1 text-[13px] text-muted">
                    Rejected by {userName(request.decidedBy)}
                    {request.note ? ` · “${request.note}”` : ""}
                  </p>
                }
              />
            ))}
          </Group>
        )}
      </div>
    </>
  );
}
