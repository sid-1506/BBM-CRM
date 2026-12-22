"use client";

import { Inbox } from "lucide-react";
import { useState } from "react";
import { LeaveCard, LoginRequestCard } from "@/components/requests";
import { PageHead } from "@/components/shell";
import { EmptyState, Section, Tabs } from "@/components/ui";
import { useApp } from "@/lib/app";

type Tab = "login" | "leave";

export default function RequestsPage() {
  const { scope, me, isSuper } = useApp();
  const [tab, setTab] = useState<Tab>("login");

  const logins = [...scope.loginRequests].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const leaves = [...scope.leaves].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pendingLogins = logins.filter((r) => r.status === "pending");
  const pendingLeaves = leaves.filter((l) => l.status === "pending");
  const loginCount = pendingLogins.filter((r) => r.userId !== me.id).length;
  const leaveCount = pendingLeaves.filter((l) => l.userId !== me.id || isSuper).length;

  const grid = "grid gap-x-14 md:grid-cols-2";

  return (
    <>
      <PageHead title="Requests," lead={loginCount + leaveCount ? `${loginCount + leaveCount} waiting for you.` : "nothing is waiting."} />
      <div className="px-5 pt-4 sm:px-8">
        <Tabs
          label="Request type"
          value={tab}
          onChange={setTab}
          items={[
            { id: "login", label: "Login requests", count: loginCount },
            { id: "leave", label: "Leave requests", count: leaveCount },
          ]}
        />
      </div>

      {tab === "login" ? (
        <div key="login" className="animate-fade">
          <Section title="Waiting">
            {pendingLogins.length ? (
              <div className={grid}>
                {pendingLogins.map((r) => (
                  <LoginRequestCard key={r.id} request={r} />
                ))}
              </div>
            ) : (
              <EmptyState icon={<Inbox size={20} />} title="No login requests are waiting" text="When someone tries to log in away from the office, their request appears here right away." />
            )}
          </Section>
          <Section title="History">
            {logins.some((r) => r.status !== "pending") ? (
              <div className={grid}>
                {logins
                  .filter((r) => r.status !== "pending")
                  .slice(0, 30)
                  .map((r) => (
                    <LoginRequestCard key={r.id} request={r} />
                  ))}
              </div>
            ) : (
              <p className="text-sm text-muted">No past login requests yet.</p>
            )}
          </Section>
        </div>
      ) : (
        <div key="leave" className="animate-fade">
          <Section title="Waiting">
            {pendingLeaves.length ? (
              <div className={grid}>
                {pendingLeaves.map((l) => (
                  <LeaveCard key={l.id} leave={l} showPerson />
                ))}
              </div>
            ) : (
              <EmptyState icon={<Inbox size={20} />} title="No leave requests are waiting" text="New leave requests from the team will appear here." />
            )}
          </Section>
          <Section title="History">
            {leaves.some((l) => l.status !== "pending") ? (
              <div className={grid}>
                {leaves
                  .filter((l) => l.status !== "pending")
                  .slice(0, 30)
                  .map((l) => (
                    <LeaveCard key={l.id} leave={l} showPerson />
                  ))}
              </div>
            ) : (
              <p className="text-sm text-muted">No past leave requests yet.</p>
            )}
          </Section>
        </div>
      )}
    </>
  );
}
