"use client";

import { Check, ExternalLink, MapPin, X } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/lib/app";
import { cancelLeave, decideLeave, decideLoginRequest } from "@/lib/db";
import { fmtDistance, mapsLink } from "@/lib/geo";
import { fmtDateTime, fmtKey } from "@/lib/time";
import type { LeaveRequest, LeaveType, LoginRequest } from "@/lib/types";
import { Avatar, Button, Chip, ConfirmDialog, Field, inputCls, Modal, RequestChip, type Tone } from "./ui";

export const LEAVE_TONE: Record<LeaveType, Tone> = {
  casual: "pink",
  sick: "peach",
  paid: "lavender",
  unpaid: "gray",
};

export const leaveLabel = (t: LeaveType) => `${t[0].toUpperCase()}${t.slice(1)} leave`;

export const leaveRange = (l: Pick<LeaveRequest, "from" | "to">) =>
  l.from === l.to ? fmtKey(l.from, "EEE, d MMM yyyy") : `${fmtKey(l.from, "d MMM")} to ${fmtKey(l.to, "d MMM yyyy")}`;

export const leaveDays = (l: Pick<LeaveRequest, "days" | "halfDay">) =>
  l.halfDay ? "Half day" : `${l.days} working day${l.days === 1 ? "" : "s"}`;

function DecideModal({
  decision,
  subject,
  onClose,
  onConfirm,
}: {
  decision: "approved" | "rejected" | null;
  subject: string;
  onClose: () => void;
  onConfirm: (note: string) => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const approve = decision === "approved";
  return (
    <Modal
      open={!!decision}
      onClose={onClose}
      title={approve ? `Approve ${subject}?` : `Reject ${subject}?`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={approve ? "success" : "danger"}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await onConfirm(note);
              setBusy(false);
              setNote("");
            }}
          >
            {approve ? "Approve" : "Reject"}
          </Button>
        </>
      }
    >
      <Field label="Note (optional)" hint="The employee will see this note.">
        <textarea
          className={`${inputCls} h-24 resize-none py-2.5`}
          value={note}
          maxLength={200}
          onChange={(e) => setNote(e.target.value)}
          placeholder={approve ? "Add a note if you like" : "Let them know why"}
        />
      </Field>
    </Modal>
  );
}

function DecisionLine({ by, at, note }: { by?: string; at?: string; note?: string }) {
  const { userName } = useApp();
  if (!by && !note) return null;
  return (
    <div className="mt-2 text-[15px]">
      {by && (
        <p className="text-xs text-muted">
          Decided by {userName(by)}
          {at ? ` · ${fmtDateTime(at)}` : ""}
        </p>
      )}
      {note && <p className="mt-0.5">“{note}”</p>}
    </div>
  );
}

export function LeaveCard({ leave, showPerson }: { leave: LeaveRequest; showPerson?: boolean }) {
  const { me, isAdmin, isSuper, userName, run } = useApp();
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);
  const [cancel, setCancel] = useState(false);
  const [busy, setBusy] = useState(false);

  const own = leave.userId === me.id;
  // Nobody approves their own leave, except the super admin.
  const canDecide = isAdmin && leave.status === "pending" && (!own || isSuper);
  const canCancel = (own || isSuper) && (leave.status === "pending" || leave.status === "approved");

  return (
    <div className="border-b border-line py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {showPerson && <Avatar name={userName(leave.userId)} size={38} />}
          <div className="min-w-0">
            {showPerson && <p className="truncate text-xl font-semibold tracking-[-0.035em]">{userName(leave.userId)}</p>}
            <p className={`text-sm ${showPerson ? "text-muted" : "!text-xl font-semibold tracking-[-0.035em]"}`}>{leaveRange(leave)}</p>
          </div>
        </div>
        <RequestChip status={leave.status} />
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <Chip tone={LEAVE_TONE[leave.type]} solid>
          {leaveLabel(leave.type)}
        </Chip>
        <Chip tone="gray" solid>
          {leaveDays(leave)}
        </Chip>
        {leave.demo && (
          <Chip tone="gray" solid>
            Demo
          </Chip>
        )}
      </div>
      <p className="mt-2 text-[15px] text-ink">{leave.reason}</p>
      <DecisionLine by={leave.decidedBy} at={leave.decidedAt} note={leave.note} />
      {(canDecide || canCancel) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {canDecide && (
            <>
              <Button size="sm" variant="success" onClick={() => setDecision("approved")}>
                <Check size={15} /> Approve
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setDecision("rejected")}>
                <X size={15} /> Reject
              </Button>
            </>
          )}
          {canCancel && (
            <Button size="sm" variant="ghost" onClick={() => setCancel(true)}>
              Cancel leave
            </Button>
          )}
        </div>
      )}
      {own && isAdmin && !isSuper && leave.status === "pending" && (
        <p className="mt-3 text-xs text-muted">Another admin needs to decide your own leave.</p>
      )}
      <DecideModal
        decision={decision}
        subject="this leave"
        onClose={() => setDecision(null)}
        onConfirm={async (note) => {
          await run(() => decideLeave(me.id, leave.id, decision!, note), decision === "approved" ? "Leave approved." : "Leave rejected.");
          setDecision(null);
        }}
      />
      <ConfirmDialog
        open={cancel}
        onClose={() => setCancel(false)}
        loading={busy}
        danger
        title="Cancel this leave?"
        text={
          leave.status === "approved"
            ? "This leave is already approved. Cancelling it restores the leave balance and removes it from attendance."
            : "The request will be withdrawn."
        }
        confirmLabel="Cancel leave"
        onConfirm={async () => {
          setBusy(true);
          await run(() => cancelLeave(me.id, leave.id), "Leave cancelled.");
          setBusy(false);
          setCancel(false);
        }}
      />
    </div>
  );
}

export function LoginRequestCard({ request: r }: { request: LoginRequest }) {
  const { me, userName, run } = useApp();
  const [decision, setDecision] = useState<"approved" | "rejected" | null>(null);
  const own = r.userId === me.id;
  return (
    <div className="border-b border-line py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={userName(r.userId)} size={38} />
          <div className="min-w-0">
            <p className="truncate text-xl font-semibold tracking-[-0.035em]">{userName(r.userId)}</p>
            <p className="text-[13px] text-muted">Asked {fmtDateTime(r.createdAt)}</p>
          </div>
        </div>
        <RequestChip status={r.status} />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-[13px] text-muted">Distance from office</dt>
          <dd className="text-2xl font-semibold tracking-[-0.04em]">{fmtDistance(r.distance)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">GPS accuracy</dt>
          <dd className="text-2xl font-semibold tracking-[-0.04em]">±{Math.round(r.accuracy)} m</dd>
        </div>
      </dl>
      <p className="mt-2 text-[15px] text-ink">
        <span className="text-muted">Reason: </span>
        {r.reason || "Not given"}
      </p>
      <a
        href={mapsLink(r.lat, r.lng)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-[13px] font-semibold text-berry underline-offset-2 hover:underline"
      >
        <MapPin size={15} /> Open in Google Maps <ExternalLink size={13} />
      </a>
      <DecisionLine by={r.decidedBy} at={r.decidedAt} note={r.note} />
      {r.status === "pending" &&
        (own ? (
          <p className="mt-2 text-xs text-muted">You cannot decide your own request.</p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="success" onClick={() => setDecision("approved")}>
              <Check size={15} /> Approve
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setDecision("rejected")}>
              <X size={15} /> Reject
            </Button>
          </div>
        ))}
      <DecideModal
        decision={decision}
        subject="remote login"
        onClose={() => setDecision(null)}
        onConfirm={async (note) => {
          await run(
            () => decideLoginRequest(me.id, r.id, decision!, note),
            decision === "approved" ? "Approved. They are being logged in." : "Request rejected."
          );
          setDecision(null);
        }}
      />
    </div>
  );
}
