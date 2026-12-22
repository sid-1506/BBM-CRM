"use client";

import { Pencil, Search, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { PageHead } from "@/components/shell";
import { Avatar, Button, Chip, EmptyState, Field, inputCls, Modal, Section } from "@/components/ui";
import { useApp } from "@/lib/app";
import { saveUser, type UserInput } from "@/lib/db";
import { fmtKey } from "@/lib/time";
import { ROLE_LABEL, type PublicUser, type Role } from "@/lib/types";

export default function EmployeesPage() {
  const { scope, isSuper } = useApp();
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<PublicUser | "new" | null>(null);

  const list = scope.users.filter((u) => `${u.name} ${u.email} ${u.title}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <>
      <PageHead
        title="Employees,"
        lead={`${scope.users.length} people on the team.`}
        actions={
          isSuper && (
            <Button onClick={() => setEdit("new")}>
              <UserPlus size={16} /> Add employee
            </Button>
          )
        }
      />
      <Section
        title="Everyone"
        right={
          <div className="relative w-full sm:w-64">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input className={`${inputCls} pl-9`} placeholder="Search by name, email or role" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search employees" />
          </div>
        }
      >
        {list.length ? (
          <ul className="grid gap-x-14 md:grid-cols-2">
            {list.map((u) => (
              <li key={u.id} className={`border-b border-line py-4 ${u.active ? "" : "opacity-60"}`}>
                <div className="flex items-start gap-3">
                  <Avatar name={u.name} size={44} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17px] font-medium tracking-[-0.02em]">{u.name}</p>
                    <p className="truncate text-[13px] text-ink/70">{u.title}</p>
                    <p className="truncate text-xs text-muted">{u.email}</p>
                  </div>
                  {isSuper && (
                    <button
                      onClick={() => setEdit(u)}
                      aria-label={`Edit ${u.name}`}
                      className="-m-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-full text-berry hover:bg-blush"
                    >
                      <Pencil size={16} />
                    </button>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 pl-14">
                  <Chip tone={u.role === "employee" ? "gray" : "pink"} solid>
                    {ROLE_LABEL[u.role]}
                  </Chip>
                  <Chip tone={u.active ? "green" : "rose"} solid>
                    {u.active ? "Active" : "Deactivated"}
                  </Chip>
                  <span className="ml-auto text-xs text-muted">Joined {fmtKey(u.joinedOn, "MMM yyyy")}</span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<Users size={20} />} title="No one matches your search" text="Try a different name or email." />
        )}
      </Section>
      {edit && <UserModal key={edit === "new" ? "new" : edit.id} user={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function UserModal({ user, onClose }: { user: PublicUser | null; onClose: () => void }) {
  const { me, run } = useApp();
  const self = user?.id === me.id;
  const [f, setF] = useState<UserInput>({
    id: user?.id,
    name: user?.name ?? "",
    email: user?.email ?? "",
    title: user?.title ?? "",
    role: user?.role ?? "employee",
    active: user?.active ?? true,
    password: "",
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof UserInput>(k: K, v: UserInput[K]) => setF((p) => ({ ...p, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await run(() => saveUser(me.id, { ...f, password: f.password || undefined }), user ? "Employee updated." : "Employee added.");
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Modal open onClose={onClose} title={user ? `Edit ${user.name}` : "Add employee"} wide>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name">
          <input className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} required />
        </Field>
        <Field label="Designation">
          <input className={inputCls} value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="For example: Designer" />
        </Field>
        <Field label="Email">
          <input className={inputCls} type="email" value={f.email} onChange={(e) => set("email", e.target.value)} required />
        </Field>
        <Field label={user ? "New password" : "Password"} hint={user ? "Leave empty to keep the current one." : "At least 6 characters."}>
          <input className={inputCls} type="text" value={f.password} onChange={(e) => set("password", e.target.value)} required={!user} minLength={6} autoComplete="off" />
        </Field>
        <Field label="Role" hint={self ? "You cannot change your own role." : "Admins approve requests and see all attendance."}>
          <select className={inputCls} value={f.role} disabled={self} onChange={(e) => set("role", e.target.value as Role)}>
            {self && <option value="super_admin">Super Admin</option>}
            <option value="employee">Employee</option>
            <option value="admin">Admin</option>
          </select>
        </Field>
        <Field label="Status" hint={self ? "You cannot deactivate yourself." : "Deactivated people cannot log in."}>
          <select className={inputCls} value={f.active ? "1" : "0"} disabled={self} onChange={(e) => set("active", e.target.value === "1")}>
            <option value="1">Active</option>
            <option value="0">Deactivated</option>
          </select>
        </Field>
        <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {user ? "Save changes" : "Add employee"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
