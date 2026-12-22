"use client";

import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  LocateFixed,
  MapPin,
  MapPinOff,
  SignalLow,
  XCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Colors, Logo } from "@/components/shell";
import { Welcome, WELCOME_MS } from "@/components/welcome";
import { Button, ErrorNote, Field, inputCls, Spinner } from "@/components/ui";
import {
  beginLogin,
  cancelLoginRequest,
  dismissPendingLogin,
  fetchScope,
  finalizeApprovedLogin,
  getPendingLoginRequest,
  getSessionUserId,
  listDemoAccounts,
  requestRemoteLogin,
  submitLocation,
  subscribe,
} from "@/lib/db";
import { fmtDistance, GeoError, getPosition, type GeoErrorKind } from "@/lib/geo";
import { buildReview, type ReviewItem } from "@/lib/summary";
import { fmtDateTime } from "@/lib/time";
import { isAdminRole, ROLE_LABEL, type Coords, type PublicUser } from "@/lib/types";

type Stage =
  | { s: "boot" }
  | { s: "form" }
  | { s: "explain"; user: PublicUser }
  | { s: "locating"; user: PublicUser }
  | { s: "away"; user: PublicUser; coords: Coords; distance: number; weak: boolean }
  | { s: "geoerror"; user: PublicUser; kind: GeoErrorKind }
  | { s: "waiting" }
  | { s: "welcome"; name: string; review?: ReviewItem[] };

const msg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.");

export default function LoginPage() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>({ s: "boot" });

  useEffect(() => {
    (async () => {
      if (await getSessionUserId()) return router.replace("/overview");
      setStage((await getPendingLoginRequest()) ? { s: "waiting" } : { s: "form" });
    })();
  }, [router]);

  // Greets the person by name, then opens the app.
  const enter = useCallback(
    async (name: string) => {
      router.prefetch("/overview");
      const id = await getSessionUserId();
      const scope = id ? await fetchScope(id).catch(() => null) : null;
      // Admins see what needs their review and go in when they are ready.
      if (scope && isAdminRole(scope.me.role)) return setStage({ s: "welcome", name, review: buildReview(scope) });
      setStage({ s: "welcome", name });
      setTimeout(() => router.replace("/overview"), WELCOME_MS);
    },
    [router]
  );

  const locate = useCallback(
    async (user: PublicUser) => {
      setStage({ s: "locating", user });
      try {
        const coords = await getPosition();
        const res = await submitLocation(user.id, coords);
        if (res.step === "in") return enter(user.name);
        setStage({ s: "away", user, coords, distance: res.distance, weak: res.step === "weak" });
      } catch (e) {
        setStage({ s: "geoerror", user, kind: e instanceof GeoError ? e.kind : "unavailable" });
      }
    },
    [enter]
  );

  const back = useCallback(() => setStage({ s: "form" }), []);

  return (
    <div className="login-page relative flex min-h-dvh flex-col overflow-hidden bg-[#faf8f5]">
      <Colors className="colors-login" />
      {stage.s === "welcome" && <Welcome name={stage.name} review={stage.review} onEnter={(href) => router.replace(href)} />}
      <div className="relative mx-auto w-full max-w-[1120px] px-5 pb-12 sm:px-8">
        <div className="flex h-24 items-center lg:h-[88px]">
          <Logo className="h-[68px] lg:h-14" />
        </div>
        <div className="grid gap-9 pt-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-20 lg:pt-[12vh]">
          {/* Phone: "Welcome Crew", with Crew arriving letter by letter. */}
          <p aria-label="Welcome Crew" className="text-[60px] font-semibold leading-none tracking-[-0.055em] text-ink sm:text-7xl lg:hidden">
            <span aria-hidden className="welcome-line block text-soft">Welcome</span>
            <span aria-hidden className="-mx-[0.08em] block overflow-hidden px-[0.08em] pb-[0.12em] pt-[0.04em]">
              {["C", "r", "e", "w"].map((l, i) => (
                <span key={l} className="welcome-letter" style={{ animationDelay: `${0.25 + i * 0.08}s` }}>
                  {l}
                </span>
              ))}
            </span>
          </p>
          <p className="welcome-item -mt-7 text-xl font-medium tracking-[-0.025em] text-ink/80 [animation-delay:0.75s] lg:hidden">Let&apos;s get you checked in.</p>
          <p className="hidden animate-rise text-balance text-[76px] font-semibold leading-[1.02] tracking-[-0.05em] text-ink lg:block">
            <span className="block text-soft">Hi there,</span>
            let&apos;s get you checked in.
          </p>
          <div key={stage.s} className="animate-rise">
            {stage.s === "boot" && <Spinner label="Loading" />}
            {stage.s === "form" && (
              <LoginForm
                onStep={(r) => {
                  if (r.step === "in") enter(r.user.name);
                  else if (r.step === "waiting") setStage({ s: "waiting" });
                  else setStage({ s: "explain", user: r.user });
                }}
              />
            )}
            {stage.s === "explain" && (
              <Panel
                icon={<MapPin size={26} />}
                title={`Hi ${stage.user.name.split(" ")[0]}, one more step`}
                text="We need your location once, right now, to confirm you are at the office. It is saved with your check-in, and you and your admins can see it on the map. The same happens when you check out. It is not tracked in between."
              >
                <ul className="mb-6 space-y-2 text-[15px] text-ink">
                  <li>Within 100 m of the office: you are logged in and checked in.</li>
                  <li>Further away: you can ask an admin to approve a remote login.</li>
                </ul>
                <Button className="w-full" onClick={() => locate(stage.user)}>
                  <LocateFixed size={17} /> Share location and continue
                </Button>
                <Button variant="ghost" className="mt-2 w-full" onClick={back}>
                  Back
                </Button>
              </Panel>
            )}
            {stage.s === "locating" && (
              <Panel icon={<LocateFixed size={26} />} pulse title="Finding your location" text="This can take up to 15 seconds. If your browser asks, choose Allow.">
                <Spinner label="Getting a fresh GPS position" />
              </Panel>
            )}
            {stage.s === "away" && (
              <Away stage={stage} onRetry={() => locate(stage.user)} onBack={back} onSent={() => setStage({ s: "waiting" })} />
            )}
            {stage.s === "geoerror" && <GeoHelp kind={stage.kind} onRetry={() => locate(stage.user)} onBack={back} />}
            {stage.s === "waiting" && <Waiting onEnter={enter} onBack={back} />}
          </div>
        </div>
      </div>
      <footer className="relative mt-auto flex justify-center pb-[max(1rem,env(safe-area-inset-bottom))]">
        <a
          href="https://www.voyagerstudio.in"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Made by Voyager. Opens the Voyager website"
          className="inline-flex min-h-11 items-center gap-1.5 px-3 text-xs text-ink/75 hover:text-ink"
        >
          Made by
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/voyager.svg" alt="" width={90} height={28} className="h-7 w-auto" />
        </a>
      </footer>
    </div>
  );
}

function Panel({
  icon,
  title,
  text,
  children,
  tone = "berry",
  pulse,
}: {
  icon: React.ReactNode;
  title: string;
  text?: string;
  children?: React.ReactNode;
  tone?: "berry" | "green" | "red" | "amber";
  pulse?: boolean;
}) {
  const tones = {
    berry: "text-berry",
    green: "text-[#2A5F1A]",
    red: "text-[#982B22]",
    amber: "text-[#8A4710]",
  };
  return (
    <div>
      <div className={`mb-4 inline-grid h-9 w-9 place-items-center rounded-full ${tones[tone]} ${pulse ? "pulse-ring" : ""}`}>{icon}</div>
      <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.04em]">{title}</h1>
      {text && <p className="mb-5 mt-2 text-[15px] leading-relaxed text-muted">{text}</p>}
      {children}
    </div>
  );
}

/** Just a line under the text, no box. */
const lineInput =
  "line-input h-12 w-full border-b border-ink/25 bg-transparent text-[17px] text-ink focus:border-ink focus:outline-none";

type Demo = Awaited<ReturnType<typeof listDemoAccounts>>;

function LoginForm({ onStep }: { onStep: (r: Awaited<ReturnType<typeof beginLogin>>) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [demo, setDemo] = useState<Demo | null>(null);

  useEffect(() => {
    listDemoAccounts().then(setDemo).catch(() => setDemo([]));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return setError("Enter your email and password.");
    setError("");
    setBusy(true);
    try {
      onStep(await beginLogin(email, password));
    } catch (err) {
      setError(msg(err));
      setBusy(false);
    }
  };

  return (
    <div>
      <h1 className="sr-only">Sign in</h1>
      <form onSubmit={submit} className="space-y-7 lg:pt-3" noValidate>
        <Field label="Email">
          <input
            className={lineInput}
            type="email"
            name="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </Field>
        <Field label="Password">
          <div className="relative">
            <input
              className={`${lineInput} pr-12`}
              type={show ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? "Hide password" : "Show password"}
              className="absolute -right-2.5 top-0.5 grid h-11 w-11 place-items-center rounded-full text-muted hover:text-ink"
            >
              {show ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </Field>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button type="submit" className="group w-full !bg-ink hover:!bg-berry" loading={busy}>
          Sign in <ArrowRight size={18} className="transition-transform duration-200 group-hover:translate-x-1" />
        </Button>
      </form>

      <div className="mt-6">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-h-11 w-full items-center justify-between text-[15px] font-medium text-muted hover:text-ink"
        >
          Demo accounts
          <ChevronDown size={17} className={`text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <div className="animate-fade">
            <p className="pb-1 text-[13px] text-muted">Sample logins for testing. Tap one to fill the form.</p>
            {!demo ? (
              <Spinner label="Loading" className="p-2" />
            ) : (
              <ul className="divide-y divide-line">
                {demo.map((d) => (
                  <li key={d.email}>
                    <button
                      type="button"
                      onClick={() => {
                        setEmail(d.email);
                        setPassword(d.password);
                        setError("");
                      }}
                      className={`flex min-h-12 w-full items-center justify-between gap-3 py-2.5 text-left hover:text-berry ${email === d.email ? "text-berry" : "text-ink"}`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-medium">{d.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {d.email} · {d.password}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-muted">
                        {ROLE_LABEL[d.role]}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Away({
  stage,
  onRetry,
  onBack,
  onSent,
}: {
  stage: Extract<Stage, { s: "away" }>;
  onRetry: () => void;
  onBack: () => void;
  onSent: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async () => {
    setBusy(true);
    setError("");
    try {
      await requestRemoteLogin(stage.user.id, stage.coords, reason);
      onSent();
    } catch (e) {
      setError(msg(e));
      setBusy(false);
    }
  };
  const acc = `±${Math.round(stage.coords.accuracy)} m`;
  return (
    <Panel
      tone="amber"
      icon={stage.weak ? <SignalLow size={26} /> : <MapPinOff size={26} />}
      title={stage.weak ? "Weak GPS signal" : "You are not at the office"}
      text={
        stage.weak
          ? `Your position is only accurate to ${acc}, which is not precise enough to confirm you are at the office. Move near a window or step outside, then retry.`
          : "You can only log in directly within 100 m of the office. You can ask an admin to approve a remote login for today."
      }
    >
      <dl className="mb-5 grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-[13px] text-muted">Distance from office</dt>
          <dd className="mt-0.5 text-[32px] font-semibold leading-none tracking-[-0.045em]">{fmtDistance(stage.distance)}</dd>
        </div>
        <div>
          <dt className="text-[13px] text-muted">GPS accuracy</dt>
          <dd className="mt-0.5 text-[32px] font-semibold leading-none tracking-[-0.045em]">{acc}</dd>
        </div>
      </dl>
      <Field label="Reason (optional)" hint="Your admin will see this with your request.">
        <textarea
          className={`${inputCls} h-20 resize-none py-2.5`}
          placeholder="For example: client shoot in Andheri today"
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
      <div className="mt-5 space-y-2">
        {stage.weak ? (
          <>
            <Button className="w-full" onClick={onRetry}>
              <LocateFixed size={17} /> Retry
            </Button>
            <Button variant="secondary" className="w-full" onClick={send} loading={busy}>
              Request approval instead
            </Button>
          </>
        ) : (
          <>
            <Button className="w-full" onClick={send} loading={busy}>
              Request approval
            </Button>
            <Button variant="secondary" className="w-full" onClick={onRetry}>
              <LocateFixed size={17} /> Retry location
            </Button>
          </>
        )}
        <Button variant="ghost" className="w-full" onClick={onBack}>
          Back to login
        </Button>
      </div>
    </Panel>
  );
}

const GEO_HELP: Record<GeoErrorKind, { title: string; text: string; steps: string[] }> = {
  denied: {
    title: "Location access is blocked",
    text: "We cannot log you in without your location. Allow it for this site, then retry.",
    steps: [
      "Tap the lock or settings icon next to the address bar.",
      "Open Permissions (or Site settings) and set Location to Allow.",
      "On a phone, also check that Location is turned on in your device settings and allowed for your browser.",
      "Come back here and tap Retry.",
    ],
  },
  unavailable: {
    title: "We could not find your location",
    text: "Your device did not return a position.",
    steps: [
      "Turn on Location (GPS) in your device settings.",
      "Turn on Wi-Fi, even if you are not connected. It improves accuracy.",
      "Move near a window or step outside, then tap Retry.",
    ],
  },
  timeout: {
    title: "Finding your location took too long",
    text: "No position arrived within 15 seconds.",
    steps: [
      "Check that Location (GPS) is turned on.",
      "Move near a window or step outside for a clearer signal.",
      "Tap Retry.",
    ],
  },
  unsupported: {
    title: "This browser cannot share location",
    text: "Location needs a modern browser on a secure (https) page.",
    steps: ["Open this page in Chrome or Safari.", "Make sure the address starts with https://.", "Tap Retry."],
  },
};

function GeoHelp({ kind, onRetry, onBack }: { kind: GeoErrorKind; onRetry: () => void; onBack: () => void }) {
  const h = GEO_HELP[kind];
  return (
    <Panel tone="red" icon={<MapPinOff size={26} />} title={h.title} text={h.text}>
      <ol className="mb-6 space-y-3 text-[15px] text-ink">
        {h.steps.map((s, i) => (
          <li key={s} className="flex gap-3">
            <span className="w-4 shrink-0 font-semibold text-berry">
              {i + 1}
            </span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <Button className="w-full" onClick={onRetry}>
        <LocateFixed size={17} /> Retry
      </Button>
      <Button variant="ghost" className="mt-2 w-full" onClick={onBack}>
        Back to login
      </Button>
    </Panel>
  );
}

type PendingInfo = NonNullable<Awaited<ReturnType<typeof getPendingLoginRequest>>>;

/** Updates live: the admin's decision arrives from another tab. */
function Waiting({ onEnter, onBack }: { onEnter: (name: string) => void; onBack: () => void }) {
  const [info, setInfo] = useState<PendingInfo | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    let entering = false;
    const load = async () => {
      const p = await getPendingLoginRequest();
      if (!live) return;
      if (!p || p.request.status === "cancelled") {
        await dismissPendingLogin();
        return onBack();
      }
      setInfo(p);
      if (p.request.status === "approved" && !p.expired && !entering) {
        entering = true;
        try {
          await finalizeApprovedLogin();
          setTimeout(() => onEnter(p.userName), 500);
        } catch (e) {
          setError(msg(e));
        }
      }
    };
    load();
    const off = subscribe(load);
    return () => {
      live = false;
      off();
    };
  }, [onEnter, onBack]);

  const leave = async () => {
    await dismissPendingLogin();
    onBack();
  };

  if (!info) return <Spinner label="Loading your request" />;
  const { request: r } = info;

  if (r.status === "rejected")
    return (
      <Panel tone="red" icon={<XCircle size={26} />} title="Request rejected" text={`${info.decidedByName ?? "An admin"} did not approve your remote login for today.`}>
        {r.note ? (
          <div className="mb-6 text-[17px]">
            <p className="text-xs font-semibold text-[#982B22]">Note from {info.decidedByName ?? "admin"}</p>
            <p className="mt-1 text-ink">{r.note}</p>
          </div>
        ) : (
          <p className="mb-5 text-sm text-muted">No note was added. You can speak to your admin, or log in from the office.</p>
        )}
        <Button className="w-full" onClick={leave}>
          Back to login
        </Button>
      </Panel>
    );

  if (r.status === "approved")
    return info.expired || error ? (
      <Panel tone="amber" icon={<Clock size={26} />} title="This approval has expired" text={error || "An approval is valid only for the day it was requested. Please log in again."}>
        <Button className="w-full" onClick={leave}>
          Back to login
        </Button>
      </Panel>
    ) : (
      <Panel tone="green" icon={<CheckCircle2 size={26} />} title="Approved" text={`${info.decidedByName ?? "An admin"} approved your remote login. Checking you in from ${fmtDateTime(r.createdAt)}.`}>
        <Spinner label="Opening your workspace" />
      </Panel>
    );

  return (
    <Panel icon={<Clock size={26} />} pulse title="Waiting for approval" text="Your request has been sent to the admins. Keep this page open. It updates by itself as soon as someone responds.">
      <dl className="mb-5 divide-y divide-line border-y border-line text-[15px]">
        {[
          ["Requested by", info.userName],
          ["Sent", fmtDateTime(r.createdAt)],
          ["Distance from office", fmtDistance(r.distance)],
          ["GPS accuracy", `±${Math.round(r.accuracy)} m`],
          ["Reason", r.reason || "Not given"],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2.5">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right font-semibold text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      <Button
        variant="secondary"
        className="w-full"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          await cancelLoginRequest();
          onBack();
        }}
      >
        Cancel request
      </Button>
    </Panel>
  );
}
