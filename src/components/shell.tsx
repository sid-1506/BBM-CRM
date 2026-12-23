"use client";

import {
  ArrowUpRight,
  Bell,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  Home,
  Inbox,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu,
  Newspaper,
  Plus,
  Settings as SettingsIcon,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppProvider, useApp, useNow } from "@/lib/app";
import { fetchScope, getSessionUserId, signOut, subscribe } from "@/lib/db";
import { fmtDistance } from "@/lib/geo";
import { fmtKey, toKey } from "@/lib/time";
import { keepsAttendance, type Role, type Scope } from "@/lib/types";
import { Gift } from "./gift";
import { useToast } from "./toast";
import { Button, Spinner } from "./ui";

interface Route {
  href: string;
  label: string;
  icon: LucideIcon;
  group: "Main menu" | "Team" | "Administration";
  min: Role;
}

export const ROUTES: Route[] = [
  { href: "/overview", label: "Home", icon: Home, group: "Main menu", min: "employee" },
  { href: "/attendance", label: "My Attendance", icon: CalendarCheck, group: "Main menu", min: "employee" },
  { href: "/leaves", label: "Leaves", icon: CalendarDays, group: "Main menu", min: "employee" },
  { href: "/map", label: "Map", icon: MapPin, group: "Main menu", min: "employee" },
  { href: "/profile", label: "Profile", icon: UserRound, group: "Main menu", min: "employee" },
  { href: "/summary", label: "Daily Summary", icon: Newspaper, group: "Team", min: "admin" },
  { href: "/team", label: "Team Today", icon: LayoutGrid, group: "Team", min: "admin" },
  { href: "/team-attendance", label: "Team Attendance", icon: ClipboardList, group: "Team", min: "admin" },
  { href: "/requests", label: "Requests", icon: Inbox, group: "Team", min: "admin" },
  { href: "/employees", label: "Employees", icon: Users, group: "Team", min: "admin" },
  { href: "/settings", label: "Settings", icon: SettingsIcon, group: "Administration", min: "super_admin" },
];

const RANK: Record<Role, number> = { employee: 0, admin: 1, super_admin: 2 };
const allowed = (role: Role, min: Role) => RANK[role] >= RANK[min];

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [scope, setScope] = useState<Scope | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      const id = await getSessionUserId();
      const next = id ? await fetchScope(id) : null;
      if (!next) {
        if (id) await signOut(); // deactivated or removed
        router.replace("/login");
        return;
      }
      setScope(next);
      setError(false);
    } catch {
      setError(true);
    }
  }, [router]);

  useEffect(() => {
    load();
    return subscribe(load);
  }, [load]);

  if (error)
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <p className="font-semibold">We could not load your data.</p>
          <p className="mt-1 text-sm text-muted">Check that browser storage is allowed, then try again.</p>
          <Button className="mt-4" onClick={load}>
            Try again
          </Button>
        </div>
      </div>
    );
  if (!scope)
    return (
      <div className="grid min-h-dvh place-items-center bg-[#fdf3f8] lg:bg-[#faf8f5]">
        <Spinner label="Loading your workspace" className="late-in" />
      </div>
    );
  return (
    <AppProvider scope={scope}>
      <Frame>{children}</Frame>
    </AppProvider>
  );
}

export function usePendingCount() {
  const { scope, me, isAdmin } = useApp();
  if (!isAdmin) return 0;
  return (
    scope.loginRequests.filter((r) => r.status === "pending" && r.userId !== me.id).length +
    scope.leaves.filter((l) => l.status === "pending" && (l.userId !== me.id || me.role === "super_admin")).length
  );
}

/** Live toast for admins when a new request arrives from any tab. */
function useRequestAlerts() {
  const { scope, me, isAdmin, userName } = useApp();
  const toast = useToast();
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!isAdmin) return;
    const logins = scope.loginRequests.filter((r) => r.status === "pending" && r.userId !== me.id);
    const leaves = scope.leaves.filter((l) => l.status === "pending" && l.userId !== me.id);
    const ids = [...logins, ...leaves].map((x) => x.id);
    if (!seen.current) {
      seen.current = new Set(ids);
      return;
    }
    for (const r of logins)
      if (!seen.current.has(r.id))
        toast.info(`${userName(r.userId)} is asking to log in from ${fmtDistance(r.distance)} away.`, {
          href: "/requests",
          label: "Review request",
        });
    for (const l of leaves)
      if (!seen.current.has(l.id))
        toast.info(`${userName(l.userId)} applied for leave.`, { href: "/leaves", label: "Review leave" });
    ids.forEach((id) => seen.current!.add(id));
  }, [scope, me.id, isAdmin, userName, toast]);
}

export function Logo({ className = "h-12" }: { className?: string }) {
  return <Image src="/logo.png" alt="Berry Blast Media" width={300} height={252} priority className={`w-auto ${className}`} />;
}

/** The logo's pink, leaf green and berry, always drifting. */
export function Colors({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 ${className}`}>
      <span className="menu-blob menu-blob-pink" />
      <span className="menu-blob menu-blob-leaf" />
      <span className="menu-blob menu-blob-berry" />
    </div>
  );
}

function Count({ n }: { n: number }) {
  if (!n) return null;
  return <span className="grid h-5 min-w-5 place-items-center rounded-full bg-berry px-1.5 text-[11px] font-semibold text-white">{n}</span>;
}

function Frame({ children }: { children: React.ReactNode }) {
  const { me, isAdmin } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const badge = usePendingCount();
  const [sheet, setSheet] = useState(false);
  const [closing, setClosing] = useState(false);
  useRequestAlerts();

  useEffect(() => setSheet(false), [pathname]);
  useEffect(() => {
    if (!sheet) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setClosing(true);
    document.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = "";
    };
  }, [sheet]);

  const route = ROUTES.find((r) => pathname === r.href || pathname.startsWith(r.href + "/"));
  const denied = route && !allowed(me.role, route.min);
  const noAttendance = !keepsAttendance(me);
  const mine = ROUTES.filter((r) => allowed(me.role, r.min) && !(noAttendance && r.href === "/attendance"));
  const skip = noAttendance && pathname === "/attendance";
  useEffect(() => {
    if (skip) router.replace("/overview");
  }, [skip, router]);
  const main = mine.filter((r) => r.group === "Main menu" && r.href !== "/profile" && r.href !== "/map");
  const dock = [...main, ...mine.filter((r) => (isAdmin ? r.href === "/requests" : r.href === "/profile"))];

  const logout = async () => {
    await signOut();
    router.replace("/login");
  };

  return (
    <div className="app-page isolate min-h-dvh bg-[#fdf3f8] lg:pl-[272px]">
      {pathname === "/overview" && <Gift key={me.id} />}
      {/* Phone and tablet: the logo colours drift behind every page. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden lg:hidden">
        <Colors className="colors-page" />
      </div>

      {/* Desktop: every place in the app, always on the left. */}
      <aside className="panel-in fixed inset-y-0 left-0 z-40 hidden w-[272px] overflow-hidden bg-[#fdf3f8] lg:block">
        <Colors className="colors-panel" />
        <div className="relative flex h-full flex-col overflow-y-auto px-6 pb-5 pt-6">
          <Link href="/overview" aria-label="Home" className="self-start">
            <Logo className="h-[72px]" />
          </Link>
          <nav aria-label="Main" className="mt-5 flex-1">
            {mine.map((r) => {
              const on = pathname === r.href;
              return (
                <Link
                  key={r.href}
                  href={r.href}
                  aria-current={on ? "page" : undefined}
                  className={`group flex min-h-12 items-center gap-3 border-b border-berry/25 text-[17px] tracking-[-0.025em] ${on ? "font-semibold text-berry" : "font-medium text-ink hover:text-berry"}`}
                >
                  <r.icon size={19} strokeWidth={on ? 2 : 1.6} className="shrink-0" />
                  {r.label}
                  {r.href === "/requests" && <Count n={badge} />}
                  {on ? (
                    <span aria-hidden className="ml-auto h-2.5 w-2.5 rounded-full bg-berry" />
                  ) : (
                    <ArrowUpRight aria-hidden size={16} strokeWidth={1.7} className="ml-auto -translate-x-1 opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
                  )}
                </Link>
              );
            })}
          </nav>
          <div className="mt-5">
            <p className="truncate text-[15px] font-semibold tracking-[-0.02em]">{me.name}</p>
            <p className="truncate text-[13px] text-ink/80">{me.title}</p>
            <Button onClick={logout} className="mt-3 w-full">
              <LogOut size={17} /> Log out
            </Button>
            {!noAttendance && <p className="mt-2 text-center text-xs text-ink/80">Logging out does not check you out.</p>}
          </div>
        </div>
      </aside>

      <header className="animate-fade sticky top-0 z-40 bg-[#fdf3f8]/75 backdrop-blur-lg lg:hidden">
        <div className="flex h-[72px] items-center gap-2 px-5 sm:px-8">
          <Link href="/overview" aria-label="Home">
            <Logo />
          </Link>
          <div className="ml-auto flex items-center gap-1">
            {isAdmin && (
              <Link href="/requests" aria-label={`Requests, ${badge} pending`} className="relative grid h-11 w-11 place-items-center rounded-full text-ink hover:bg-bg">
                <Bell size={23} strokeWidth={1.6} />
                {badge > 0 && (
                  <span className="absolute left-1 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-berry px-1 text-[10.5px] font-semibold text-white">{badge}</span>
                )}
              </Link>
            )}
            <button
              onClick={() => {
                setClosing(false);
                setSheet(true);
              }}
              aria-label="Open menu"
              aria-expanded={sheet}
              className="-mr-2.5 grid h-11 w-11 place-items-center rounded-full text-ink"
            >
              <Menu size={25} strokeWidth={1.6} />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile menu: opens as a circle from the menu button, over drifting logo colours. */}
      {sheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          onAnimationEnd={(e) => {
            if (closing && e.target === e.currentTarget) setSheet(false);
          }}
          className={`fixed inset-0 z-50 overflow-hidden bg-[#fdf3f8] lg:hidden ${closing ? "menu-close" : "menu-open"}`}
        >
          <Colors className="colors-menu" />
          <div className="relative flex h-full flex-col overflow-y-auto px-5 pb-6">
            <div className="flex h-[72px] shrink-0 items-center justify-between">
              <Logo />
              <button onClick={() => setClosing(true)} aria-label="Close menu" className="menu-x -mr-2.5 grid h-11 w-11 place-items-center rounded-full text-ink">
                <X size={26} strokeWidth={1.6} />
              </button>
            </div>
            <nav aria-label="Menu" className="mt-2 flex-1">
              {mine.map((r, i) => {
                const on = pathname === r.href;
                return (
                  <Link
                    key={r.href}
                    href={r.href}
                    onClick={() => (on ? setClosing(true) : setSheet(false))}
                    aria-current={on ? "page" : undefined}
                    style={{ "--i": i } as React.CSSProperties}
                    className={`menu-row group relative flex min-h-[54px] items-center overflow-hidden text-[28px] font-semibold tracking-[-0.045em] ${on ? "text-berry" : "text-ink"}`}
                  >
                    <span className="menu-word flex flex-1 items-center gap-3">
                      {on && <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-berry" />}
                      {r.label}
                      {r.href === "/requests" && <Count n={badge} />}
                      <ArrowUpRight aria-hidden size={20} strokeWidth={1.6} className="ml-auto opacity-60 transition-transform duration-200 group-active:-translate-y-0.5 group-active:translate-x-0.5" />
                    </span>
                  </Link>
                );
              })}
            </nav>
            <div className="menu-foot mt-5">
              <Button onClick={logout} className="w-full">
                <LogOut size={17} /> Log out
              </Button>
              <p className="mt-2 text-[13px] text-ink/80">{noAttendance ? "" : "Logging out does not check you out. "}This is demo data.</p>
            </div>
          </div>
        </div>
      )}

      <main key={pathname} className="stagger mx-auto max-w-[1120px] pb-32 lg:max-w-[1680px] lg:px-4 lg:pb-16">
        {denied ? <Denied /> : skip ? null : children}
      </main>

      {/* Mobile dock: the few places people need every day. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-center justify-between px-5 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden">
        <nav aria-label="Quick" className="pointer-events-auto flex gap-1 rounded-full bg-white/40 p-1.5 shadow-[0_4px_24px_rgb(82_15_48/0.16)] ring-1 ring-white/60 backdrop-blur-xl">
          {dock.map((r) => {
            const on = pathname === r.href;
            return (
              <Link
                key={r.href}
                href={r.href}
                aria-label={r.label}
                aria-current={on ? "page" : undefined}
                className={`relative grid h-12 w-12 place-items-center rounded-full ${on ? "bg-berry text-white" : "text-ink"}`}
              >
                <r.icon size={21} strokeWidth={1.7} />
                {r.href === "/requests" && badge > 0 && <span className={`absolute right-2.5 top-2.5 h-2 w-2 rounded-full ${on ? "bg-white" : "bg-berry"}`} />}
              </Link>
            );
          })}
        </nav>
        {pathname !== "/leaves" && (
          <Link href="/leaves?apply=1" aria-label="Apply for leave" className="pointer-events-auto grid h-[60px] w-[60px] place-items-center rounded-full bg-berry text-white">
            <Plus size={25} strokeWidth={1.7} />
          </Link>
        )}
      </div>
    </div>
  );
}

function Denied() {
  return (
    <>
      <PageHead title="Sorry," lead="this page is for admins only." text="You do not have access to this page. If you think you should see it, ask the founder to update your role." />
      <div className="px-5 sm:px-8">
        <Link href="/overview" className="inline-flex min-h-12 items-center rounded-full bg-berry px-6 text-[15px] font-medium text-white hover:bg-berry-hover">
          Go to Home
        </Link>
      </div>
    </>
  );
}

/** Two-tone headline. On desktop the right side holds `aside`, the actions, or today's date. */
export function PageHead({
  title,
  lead,
  text,
  actions,
  aside,
}: {
  title: string;
  lead: string;
  text?: string;
  actions?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  const today = toKey(useNow(60000));
  return (
    <div className="px-5 pb-4 pt-8 sm:px-8 lg:flex lg:items-end lg:justify-between lg:gap-10 lg:pt-14">
      <div className="min-w-0">
        <h1 className="max-w-4xl text-balance text-[42px] font-semibold leading-[1.02] tracking-[-0.05em] text-ink sm:text-6xl xl:text-[76px]">
          <span className="block text-soft">{title}</span>
          {lead}
        </h1>
        {text && <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted sm:text-[17px]">{text}</p>}
      </div>
      {actions && <div className="mt-6 flex flex-wrap items-center gap-2 lg:mt-0 lg:shrink-0 lg:justify-end">{actions}</div>}
      {!actions && (
        <div className="hidden shrink-0 text-right lg:block">
          {aside ?? (
            <>
              <p className="text-[52px] font-semibold leading-none tracking-[-0.05em] tabular-nums">{fmtKey(today, "d MMM")}</p>
              <p className="mt-2 text-[17px] text-muted">{fmtKey(today, "EEEE")}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
