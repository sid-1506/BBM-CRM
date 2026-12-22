"use client";

import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Loader2,
  Wifi,
  X,
} from "lucide-react";
import { useEffect, useId, useRef } from "react";
import type { DayInfo, DayState } from "@/lib/attendance";
import { fmtDuration, fmtKey, fmtTime } from "@/lib/time";
import type { RequestStatus, WorkMode } from "@/lib/types";

/* ---------- tones ---------- */

export type Tone = "green" | "peach" | "lavender" | "pink" | "rose" | "sand" | "gray";

export const TONES: Record<Tone, { card: string; foot: string; text: string; dot: string }> = {
  green: { card: "bg-[#E4F3DD]", foot: "bg-[#CFE8C4]", text: "text-[#2A5F1A]", dot: "bg-[#5FAE45]" },
  peach: { card: "bg-[#FDEBD7]", foot: "bg-[#F7D9B9]", text: "text-[#8A4710]", dot: "bg-[#E8923A]" },
  lavender: { card: "bg-[#EAE5FB]", foot: "bg-[#D9D0F6]", text: "text-[#4A3A99]", dot: "bg-[#7C68D8]" },
  pink: { card: "bg-[#FBE2EC]", foot: "bg-[#F3C9DB]", text: "text-[#7A1F4B]", dot: "bg-[#D594B4]" },
  rose: { card: "bg-[#FDE3E1]", foot: "bg-[#F7CBC7]", text: "text-[#982B22]", dot: "bg-[#D9534A]" },
  sand: { card: "bg-[#FAF1D2]", foot: "bg-[#F1E3AE]", text: "text-[#6E540A]", dot: "bg-[#C9A21B]" },
  gray: { card: "bg-[#F5F0F2]", foot: "bg-[#EAE1E5]", text: "text-[#5F5258]", dot: "bg-[#A8989F]" },
};

export const STATE_TONE: Record<DayState, Tone> = {
  Present: "green",
  Late: "peach",
  "Half Day": "lavender",
  Absent: "rose",
  "On Leave": "pink",
  Holiday: "sand",
  "Weekly Off": "gray",
  Awaiting: "gray",
  Upcoming: "gray",
  None: "gray",
};

export const STATE_LABEL: Record<DayState, string> = {
  Present: "Present",
  Late: "Late",
  "Half Day": "Half Day",
  Absent: "Absent",
  "On Leave": "On Leave",
  Holiday: "Holiday",
  "Weekly Off": "Weekly Off",
  Awaiting: "Not checked in",
  Upcoming: "Upcoming",
  None: "No record",
};

/* ---------- basics ---------- */

export const inputCls =
  "h-12 w-full rounded-xl border border-transparent bg-bg px-3.5 text-base text-ink placeholder:text-muted focus:border-berry focus:bg-white focus:outline-none disabled:opacity-60 sm:text-[15px]";

export function Spinner({ label, className = "" }: { label?: string; className?: string }) {
  return (
    <span role="status" className={`inline-flex items-center gap-2 text-sm text-muted ${className}`}>
      <Loader2 size={18} className="animate-spin text-berry" />
      {label && <span>{label}…</span>}
    </span>
  );
}

type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "success";

const BTN: Record<BtnVariant, string> = {
  primary: "bg-berry text-white hover:bg-berry-hover",
  secondary: "bg-bg text-ink hover:bg-line",
  ghost: "text-berry hover:bg-bg",
  danger: "bg-[#A32A20] text-white hover:bg-[#8A2219]",
  success: "bg-[#2F6B1E] text-white hover:bg-[#27591A]",
};

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className = "",
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant;
  size?: "sm" | "md";
  loading?: boolean;
}) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-medium tracking-[-0.01em] disabled:cursor-not-allowed disabled:opacity-55 ${
        size === "sm" ? "min-h-11 px-4 text-[13px] sm:min-h-9" : "min-h-12 px-6 text-[15px]"
      } ${BTN[variant]} ${className}`}
    >
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Chip({
  tone = "gray",
  icon,
  children,
}: {
  tone?: Tone;
  icon?: React.ReactNode;
  children: React.ReactNode;
  solid?: boolean;
}) {
  const t = TONES[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium ${tone === "gray" ? "text-muted" : t.text}`}>
      {icon ?? <span className={`h-2 w-2 rounded-full ${t.dot}`} />}
      {children}
    </span>
  );
}

export function StateChip({ state, solid }: { state: DayState; solid?: boolean }) {
  return (
    <Chip tone={STATE_TONE[state]} solid={solid}>
      {STATE_LABEL[state]}
    </Chip>
  );
}

export function ModeChip({ mode, solid }: { mode?: WorkMode; solid?: boolean }) {
  if (!mode) return null;
  return mode === "remote" ? (
    <Chip tone="lavender" solid={solid} icon={<Wifi size={12} />}>
      Remote
    </Chip>
  ) : (
    <Chip tone="pink" solid={solid} icon={<Building2 size={12} />}>
      Office
    </Chip>
  );
}

const REQ_TONE: Record<RequestStatus, Tone> = {
  pending: "peach",
  approved: "green",
  rejected: "rose",
  cancelled: "gray",
};

export function RequestChip({ status, solid = true }: { status: RequestStatus; solid?: boolean }) {
  return (
    <Chip tone={REQ_TONE[status]} solid={solid}>
      {status[0].toUpperCase() + status.slice(1)}
    </Chip>
  );
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name
    .split(" ")
    .filter((p) => /^[A-Za-z]/.test(p) && !p.endsWith("."))
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      className="grid shrink-0 place-items-center rounded-full bg-bg font-medium text-ink"
    >
      {initials}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-4">
      {icon && <div className="mb-3 text-soft">{icon}</div>}
      <p className="text-lg font-medium tracking-[-0.02em] text-ink">{title}</p>
      {text && <p className="mt-1 max-w-md text-[15px] text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-2 text-sm font-medium text-[#982B22]">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { id: T; label: string; count?: number }[];
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="no-scrollbar flex gap-2 overflow-x-auto">
      {items.map((t) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.id)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-5 text-[15px] font-medium ${
              on ? "bg-berry text-white" : "bg-bg text-muted hover:bg-line hover:text-ink"
            }`}
          >
            {t.label}
            {!!t.count && (
              <span className={`grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] ${on ? "bg-white text-berry" : "bg-berry text-white"}`}>
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- modal ---------- */

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 animate-fade bg-ink/45" onClick={onClose} aria-hidden />
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className={`relative flex max-h-[92dvh] w-full animate-pop flex-col rounded-t-3xl bg-white outline-none sm:rounded-3xl ${
          wide ? "sm:max-w-xl" : "sm:max-w-md"
        }`}
      >
        <div className="flex items-center justify-between gap-3 px-6 pb-1 pt-5">
          <h2 id={id} className="text-2xl font-semibold tracking-[-0.035em] text-ink">
            {title}
          </h2>
          <button onClick={onClose} aria-label="Close" className="-mr-2 grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-blush">
            <X size={18} />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 px-6 pb-6 pt-2">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  text,
  confirmLabel,
  danger,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  text: string;
  confirmLabel: string;
  danger?: boolean;
  loading?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-muted">{text}</p>
    </Modal>
  );
}

/* ---------- flat rows ---------- */

/** One person-day on a plain line: who or what on the left, times on the right. */
export function AttendanceRow({
  info,
  title,
  subtitle,
  badge,
  action,
}: {
  info: DayInfo;
  title?: string;
  subtitle?: string;
  badge?: React.ReactNode;
  action?: React.ReactNode;
}) {
  const leave = info.leave && `${info.leave.type[0].toUpperCase()}${info.leave.type.slice(1)} leave`;
  return (
    <div className="flex items-center gap-3 sm:gap-4">
      {badge}
      <div className="min-w-0 flex-1">
        {title && <p className="truncate text-[17px] font-medium tracking-[-0.02em] text-ink">{title}</p>}
        {subtitle && <p className="truncate text-[13px] text-muted">{subtitle}</p>}
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 ${title ? "mt-1" : ""}`}>
          <StateChip state={info.state} />
          {leave && !info.checkIn && <span className="text-[13px] text-muted">{leave}</span>}
          <ModeChip mode={info.checkIn ? info.mode : undefined} />
          {info.missingCheckout && (
            <Chip tone="rose" icon={<AlertTriangle size={13} />}>
              Missing check-out
            </Chip>
          )}
          {info.corrected && (
            <Chip tone="gray" icon={<CheckCircle2 size={13} />}>
              Corrected
            </Chip>
          )}
        </div>
      </div>
      {info.checkIn && (
        <div className="shrink-0 text-right tabular-nums">
          <p className="text-[17px] font-medium tracking-[-0.02em] text-ink">{info.minutes != null ? fmtDuration(info.minutes) : "—"}</p>
          <p className="text-[12.5px] text-muted">
            {fmtTime(info.checkIn)} – {info.checkOut ? fmtTime(info.checkOut) : info.working ? "now" : "?"}
          </p>
        </div>
      )}
      {action}
    </div>
  );
}

/** A date on the left, one plain line on the right. */
export function DateRow({
  date,
  isToday,
  children,
}: {
  date: string;
  isToday?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 border-b border-line py-4 last:border-b-0 sm:gap-8">
      <div className="w-11 shrink-0">
        <p className={`text-[26px] font-semibold leading-none tracking-[-0.04em] tabular-nums ${isToday ? "text-berry" : "text-ink"}`}>
          {Number(date.slice(8))}
        </p>
        <p className="mt-1 text-xs text-muted">{isToday ? "Today" : fmtKey(date, "EEE")}</p>
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function QuietNote({ children }: { children: React.ReactNode }) {
  return <p className="text-[15px] text-muted">{children}</p>;
}

export function Section({
  title,
  right,
  children,
  className = "",
}: {
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`px-5 py-7 sm:px-8 sm:py-9 ${className}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[22px] font-semibold tracking-[-0.035em] text-ink sm:text-[26px]">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

/** A plain number with a word under it. */
export function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: Tone }) {
  return (
    <div>
      <p className="text-[40px] font-semibold leading-none tracking-[-0.05em] tabular-nums text-ink sm:text-[52px]">{value}</p>
      <p className="mt-2 flex items-center gap-1.5 text-[13px] text-muted sm:text-sm">
        {tone && <span className={`h-2 w-2 rounded-full ${TONES[tone].dot}`} />}
        {label}
      </p>
    </div>
  );
}
