"use client";

import { AlertCircle, Bell, CheckCircle2, X } from "lucide-react";
import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

type Kind = "success" | "error" | "info";
interface Toast {
  id: number;
  kind: Kind;
  text: string;
  href?: string;
  linkLabel?: string;
}

interface ToastApi {
  success: (text: string) => void;
  error: (text: string) => void;
  info: (text: string, link?: { href: string; label: string }) => void;
}

const Ctx = createContext<ToastApi | null>(null);

export function useToast() {
  const c = useContext(Ctx);
  if (!c) throw new Error("ToastProvider missing");
  return c;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const seq = useRef(0);

  const remove = useCallback(
    (id: number) => setItems((l) => l.filter((t) => t.id !== id)),
    []
  );
  const push = useCallback(
    (t: Omit<Toast, "id">) => {
      const id = ++seq.current;
      setItems((l) => [...l.slice(-3), { ...t, id }]);
      setTimeout(() => remove(id), t.href ? 8000 : 4500);
    },
    [remove]
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (text) => push({ kind: "success", text }),
      error: (text) => push({ kind: "error", text }),
      info: (text, link) =>
        push({ kind: "info", text, href: link?.href, linkLabel: link?.label }),
    }),
    [push]
  );

  return (
    <Ctx.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[80] flex flex-col items-center gap-2 p-4 pb-24 sm:items-end sm:p-6"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role={t.kind === "error" ? "alert" : "status"}
            className="pointer-events-auto flex w-full max-w-sm animate-toast items-start gap-3 rounded-2xl bg-ink p-3.5"
          >
            <span
              className={`mt-0.5 shrink-0 ${
                t.kind === "success"
                  ? "text-leaf"
                  : t.kind === "error"
                    ? "text-[#FF9C93]"
                    : "text-pink"
              }`}
            >
              {t.kind === "success" ? (
                <CheckCircle2 size={18} />
              ) : t.kind === "error" ? (
                <AlertCircle size={18} />
              ) : (
                <Bell size={18} />
              )}
            </span>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium text-white">{t.text}</p>
              {t.href && (
                <Link
                  href={t.href}
                  onClick={() => remove(t.id)}
                  className="mt-1 inline-block font-semibold text-pink underline underline-offset-2"
                >
                  {t.linkLabel}
                </Link>
              )}
            </div>
            <button
              onClick={() => remove(t.id)}
              aria-label="Dismiss"
              className="-m-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/70 hover:bg-white/10"
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
