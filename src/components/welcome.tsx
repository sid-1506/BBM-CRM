"use client";

import { ArrowRight, ArrowUpRight } from "lucide-react";
import { useState } from "react";
import type { ReviewItem } from "@/lib/summary";

/** How long the greeting stays up before Home opens. The page colour fills the screen just before this. */
export const WELCOME_MS = 2700;
/** .welcome-fill has covered every corner by now, so the page can open without an empty pause. */
const FILL_MS = 600;

/**
 * Full-screen greeting after login: the name arrives letter by letter over drifting brand colours.
 * With `review` (admins) it then lists what needs a look, and waits for the arrow.
 */
export function Welcome({ name, review, onEnter }: { name: string; review?: ReviewItem[]; onEnter: (href: string) => void }) {
  const [from, setFrom] = useState<{ x: number; y: number } | null>(null);
  const leaving = !!from;
  const first = name.split(" ")[0];
  const letters = Array.from(new Intl.Segmenter().segment(first), (s) => s.segment);
  const listAt = 0.9 + letters.length * 0.08;

  // The page colour grows out of whatever was pressed, then the page opens on it.
  const go = (href: string, el: HTMLElement) => {
    if (leaving) return;
    const b = el.getBoundingClientRect();
    setFrom({ x: b.right - Math.min(b.width, b.height) / 2, y: b.top + b.height / 2 });
    setTimeout(() => onEnter(href), FILL_MS);
  };

  return (
    <div className={`fixed inset-0 z-[100] animate-fade overflow-hidden bg-[#520F30] ${review ? "welcome-review" : ""}`}>
      <span aria-hidden className="blob blob-a" />
      <span aria-hidden className="blob blob-b" />
      <span aria-hidden className="blob blob-c" />
      <div className="relative h-full overflow-y-auto">
        <div
          className={`flex min-h-full flex-col px-6 sm:justify-center sm:px-[8vw] ${
            review ? `justify-center py-10 ${leaving ? "welcome-leave" : ""}` : "welcome-out justify-end pb-[16vh] sm:pb-0"
          }`}
        >
          <h1 role="status" aria-label={`Welcome ${first}`} className="font-semibold leading-none tracking-[-0.05em]">
            <span aria-hidden className="welcome-line block text-white/70" style={{ fontSize: review ? "clamp(30px, 4vw, 56px)" : "clamp(40px, 7vw, 96px)" }}>
              Welcome
            </span>
            <span
              aria-hidden
              className="-mx-[0.08em] block overflow-hidden whitespace-nowrap px-[0.08em] pb-[0.22em] pt-[0.06em] text-white"
              style={{ fontSize: `min(${Math.floor(140 / Math.max(letters.length, 5))}vw, ${review ? "18vh, 140px" : "230px"})` }}
            >
              {letters.map((l, i) => (
                <span key={i} className="welcome-letter" style={{ animationDelay: `${0.35 + i * 0.08}s` }}>
                  {l}
                </span>
              ))}
            </span>
          </h1>

          {review && (
            <div className="max-w-xl text-white">
              <p className="welcome-item mt-2 text-[17px] text-white/80" style={{ animationDelay: `${listAt}s` }}>
                {review.length ? "Here is what to review." : "Nothing to review. You are all caught up."}
              </p>
              {review.length > 0 && (
                <ul className="mt-3 border-t border-white/25">
                  {review.map((r, i) => (
                    <li key={r.href} className="welcome-item border-b border-white/25" style={{ animationDelay: `${listAt + 0.1 + i * 0.1}s` }}>
                      <button
                        type="button"
                        onClick={(e) => go(r.href, e.currentTarget)}
                        className="group flex min-h-[68px] w-full items-center justify-between gap-4 py-3 text-left focus-visible:outline-white"
                      >
                        <span className="min-w-0">
                          <span className="block text-xl font-semibold tracking-[-0.035em] sm:text-2xl">{r.title}</span>
                          <span className="block text-[15px] text-white/80">{r.detail}</span>
                        </span>
                        <ArrowUpRight aria-hidden size={20} strokeWidth={1.6} className="shrink-0 opacity-70 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                autoFocus
                onClick={(e) => go("/overview", e.currentTarget)}
                aria-label="Go to dashboard"
                className="welcome-item group mt-8 grid h-[72px] w-[72px] place-items-center rounded-full bg-[#faf8f5] text-berry hover:bg-white focus-visible:rounded-full focus-visible:outline-white"
                style={{ animationDelay: `${listAt + 0.2 + review.length * 0.1}s` }}
              >
                <ArrowRight size={30} strokeWidth={1.8} className="transition-transform duration-200 group-hover:translate-x-1" />
              </button>
            </div>
          )}
        </div>
      </div>
      {(!review || from) && (
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-0 bg-[#fdf3f8] lg:bg-[#faf8f5] ${from ? "welcome-fill" : "welcome-fill-auto"}`}
          style={from ? ({ "--x": `${from.x}px`, "--y": `${from.y}px` } as React.CSSProperties) : undefined}
        />
      )}
    </div>
  );
}
