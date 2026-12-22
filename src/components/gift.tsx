"use client";

import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useApp } from "@/lib/app";
import { hasGiftWaiting, markGiftOpened } from "@/lib/db";

/** The dashboard finishes sliding in before the gift drops. */
const WAIT_MS = 1300;
const CLOSE_MS = 600;
const TALK_URL = "https://wa.me/919359834320";

/** A one-time gift on the dashboard. Opening it shows a note from Voyager Studio. */
export function Gift() {
  const { me } = useApp();
  const [show, setShow] = useState(false);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const note = useRef<HTMLHeadingElement>(null);
  const first = me.name.split(" ")[0];
  const letters = Array.from(new Intl.Segmenter().segment(first), (s) => s.segment);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    hasGiftWaiting(me.id).then((yes) => {
      if (live && yes) timer = setTimeout(() => setShow(true), WAIT_MS);
    });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [me.id]);

  useEffect(() => {
    if (!show) return;
    dialog.current?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [show]);

  useEffect(() => {
    if (open) note.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!closing) return;
    const t = setTimeout(() => setShow(false), CLOSE_MS);
    return () => clearTimeout(t);
  }, [closing]);

  if (!show) return null;

  const unwrap = () => {
    setOpen(true);
    void markGiftOpened(me.id);
  };

  return (
    <dialog
      ref={dialog}
      aria-label={open ? "A note from Voyager Studio" : "A gift for you"}
      onCancel={(e) => {
        e.preventDefault();
        setClosing(true);
      }}
      onClose={() => setShow(false)}
      className={`gift-dialog fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent p-0 text-white ${closing ? "gift-closing" : ""}`}
    >
      <div aria-hidden className="gift-dim absolute inset-0 bg-[#0f0b0d]/70" />

      <div inert={open} className="absolute inset-0 grid place-items-center px-6">
        <button type="button" onClick={unwrap} className={`gift flex flex-col items-center rounded-3xl p-4 text-center focus-visible:outline-white ${open ? "gift-open" : ""}`}>
          <span className="gift-drop block">
            <GiftBox />
          </span>
          <span className="gift-words mt-6 block">
            <span className="block text-2xl font-semibold tracking-[-0.035em]">A little gift for you, {first}</span>
            <span className="mt-1 block text-[17px] text-white/85">Tap the gift to open it</span>
          </span>
        </button>
      </div>

      {open && (
        <div className="gift-note absolute inset-0 overflow-hidden bg-[#520F30]">
          <span aria-hidden className="blob blob-a" />
          <span aria-hidden className="blob blob-b" />
          <span aria-hidden className="blob blob-c" />
          <div className="relative h-full overflow-y-auto">
            <div className="flex min-h-full flex-col justify-center px-6 py-10 sm:px-[8vw]">
              <h2 ref={note} tabIndex={-1} aria-label={`Hey ${first}`} className="font-semibold leading-none tracking-[-0.05em] outline-none">
                <span aria-hidden className="gift-item block text-white/75" style={{ fontSize: "clamp(30px, 4vw, 56px)", animationDelay: "1.3s" }}>
                  Hey
                </span>
                <span
                  aria-hidden
                  className="-mx-[0.08em] block overflow-hidden whitespace-nowrap px-[0.08em] pb-[0.22em] pt-[0.06em]"
                  style={{ fontSize: `min(${Math.floor(140 / Math.max(letters.length, 5))}vw, 18vh, 140px)` }}
                >
                  {letters.map((l, i) => (
                    <span key={i} className="welcome-letter" style={{ animationDelay: `${1.45 + i * 0.08}s` }}>
                      {l}
                    </span>
                  ))}
                </span>
              </h2>
              <p className="gift-item mt-2 max-w-2xl text-balance text-2xl font-semibold leading-[1.25] tracking-[-0.035em] sm:text-[34px]" style={{ animationDelay: "2s" }}>
                We are Voyager Studio. This is a demo for you, made by us. Hope you liked it.
              </p>
              <p className="gift-item mt-4 text-[17px] text-white/85" style={{ animationDelay: "2.3s" }}>
                If you did, please let us know.
              </p>
              <div className="gift-item mt-9 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4" style={{ animationDelay: "2.6s" }}>
                <a
                  href={TALK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Talk to Voyager on WhatsApp"
                  className="group inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-[#faf8f5] px-8 text-[17px] font-semibold tracking-[-0.02em] text-berry hover:bg-white focus-visible:rounded-full focus-visible:outline-white"
                >
                  Talk to Voyager
                  <ArrowUpRight aria-hidden size={20} strokeWidth={1.9} className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </a>
                <button type="button" onClick={() => setClosing(true)} className="min-h-12 rounded-full px-5 text-[15px] font-medium text-white/85 hover:text-white focus-visible:rounded-full focus-visible:outline-white">
                  Continue to dashboard
                </button>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/voyager.svg" alt="Voyager" width={116} height={36} className="gift-item gift-logo mt-12 h-9 w-auto self-start" style={{ animationDelay: "2.9s" }} />
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}

/** Pink box, berry ribbon and a leaf: the BBM logo colours. */
function GiftBox() {
  return (
    <svg viewBox="0 0 160 160" width={168} height={168} aria-hidden className="overflow-visible">
      <g>
        {[
          ["#d594b4", -74, -88],
          ["#5fae45", -44, -112],
          ["#faf8f5", -12, -124],
          ["#d594b4", 22, -118],
          ["#5fae45", 54, -104],
          ["#faf8f5", 80, -78],
        ].map(([fill, x, y], i) => (
          <circle key={i} cx={80} cy={76} r={i % 2 ? 5 : 7} fill={fill as string} className="gift-spark" style={{ "--dx": `${x}px`, "--dy": `${y}px` } as React.CSSProperties} />
        ))}
      </g>
      <rect x={22} y={74} width={116} height={78} rx={8} fill="#d594b4" />
      <rect x={22} y={74} width={116} height={10} fill="#b87496" />
      <rect x={69} y={74} width={22} height={78} fill="#520f30" />
      <g className="gift-lid">
        <path d="M80 48C70 20 34 14 34 32c0 14 26 18 46 16Z" fill="#520f30" />
        <path d="M80 48c10-28 46-34 46-16 0 14-26 18-46 16Z" fill="#6f1a43" />
        <path d="M82 44c2-20 14-32 32-34 0 18-12 32-32 34Z" fill="#5fae45" />
        <rect x={14} y={48} width={132} height={28} rx={8} fill="#e6b3cb" />
        <rect x={69} y={48} width={22} height={28} fill="#520f30" />
        <circle cx={80} cy={47} r={9} fill="#520f30" />
      </g>
    </svg>
  );
}
