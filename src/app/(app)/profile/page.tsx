"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageHead } from "@/components/shell";
import { Button, Field, inputCls, Section, Stat } from "@/components/ui";
import { useApp } from "@/lib/app";
import { leaveBalances } from "@/lib/attendance";
import { changePassword, signOut } from "@/lib/db";
import { fmtKey, todayKey } from "@/lib/time";
import { ROLE_LABEL } from "@/lib/types";

export default function ProfilePage() {
  const { me, scope, run } = useApp();
  const router = useRouter();
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const balances = leaveBalances(me.id, Number(todayKey().slice(0, 4)), scope.leaves, scope.settings);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    if (await run(() => changePassword(me.id, cur, next), "Password updated.")) {
      setCur("");
      setNext("");
    }
    setBusy(false);
  };

  return (
    <>
      <PageHead
        title={`${me.name},`}
        lead={me.title}
        actions={
          <Button
            variant="secondary"
            onClick={async () => {
              await signOut();
              router.replace("/login");
            }}
          >
            <LogOut size={16} /> Log out
          </Button>
        }
      />
      <div className="xl:grid xl:grid-cols-2">
      <Section title="About you" className="xl:row-span-2">
        <dl className="divide-y divide-line border-y border-line text-[15px]">
          {[
            ["Email", me.email],
            ["Role", ROLE_LABEL[me.role]],
            ["Joined", fmtKey(me.joinedOn)],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-3.5">
              <dt className="text-muted">{k}</dt>
              <dd className="min-w-0 break-words text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted">To change your name, email or designation, ask the founder.</p>
      </Section>

      <Section title={`Leave balance · ${todayKey().slice(0, 4)}`}>
        <div className="grid grid-cols-3 gap-4">
          {balances.map((b) => (
            <Stat key={b.type} label={`${b.label}, of ${b.allowance}`} value={b.remaining} />
          ))}
        </div>
      </Section>

      <Section title="Change password">
        <form onSubmit={save} className="grid max-w-xl gap-4 sm:grid-cols-2">
          <Field label="Current password">
            <input className={inputCls} type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} required />
          </Field>
          <Field label="New password" hint="At least 6 characters.">
            <input className={inputCls} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={6} />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" loading={busy} disabled={!cur || !next}>
              Update password
            </Button>
          </div>
        </form>
      </Section>
      </div>
    </>
  );
}
