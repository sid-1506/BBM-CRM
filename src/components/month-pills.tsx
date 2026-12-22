"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef } from "react";

const MONTHS = ["Jan", "Feb", "March", "April", "May", "June", "July", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Year arrows and month pills, with a dark selected pill. */
export function MonthPills({
  year,
  month,
  onChange,
}: {
  year: number;
  month: number;
  onChange: (year: number, month: number) => void;
}) {
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [year, month]);
  const arrow = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-bg text-ink hover:bg-line sm:h-10 sm:w-10";
  return (
    <div className="flex items-center gap-2">
      <button className={arrow} onClick={() => onChange(year - 1, month)} aria-label={`Previous year, ${year - 1}`}>
        <ChevronLeft size={17} />
      </button>
      <span className="shrink-0 px-1 text-sm font-bold tabular-nums">{year}</span>
      <div className="no-scrollbar flex flex-1 gap-2 overflow-x-auto py-1" role="tablist" aria-label="Month">
        {MONTHS.map((m, i) => {
          const on = i === month;
          return (
            <button
              key={m}
              ref={on ? active : undefined}
              role="tab"
              aria-selected={on}
              onClick={() => onChange(year, i)}
              className={`min-h-11 min-w-[76px] shrink-0 rounded-full px-4 text-[13px] font-medium sm:min-h-10 ${
                on ? "bg-berry text-white" : "bg-bg text-muted hover:bg-line hover:text-ink"
              }`}
            >
              {m}
            </button>
          );
        })}
      </div>
      <button className={arrow} onClick={() => onChange(year + 1, month)} aria-label={`Next year, ${year + 1}`}>
        <ChevronRight size={17} />
      </button>
    </div>
  );
}
