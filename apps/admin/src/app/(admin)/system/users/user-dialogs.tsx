"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Mail, Plus, Pencil } from "lucide-react";
import { Button, Checkbox, Dialog, DialogContent, DialogTrigger, Field, Input } from "@wiievent/ui";
import { api, errorMessage } from "@/lib/api-client";
import type { RoleRow, UserRow } from "@/server/modules/identity/service";

function RolePicker({ roles, value, onChange }: { roles: RoleRow[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-2 rounded-[14px] border border-line p-3 max-h-56 overflow-y-auto">
      {roles.map((r) => (
        <Checkbox key={r.id} checked={value.includes(r.id)} onChange={(e) => onChange(e.target.checked ? [...value, r.id] : value.filter((x) => x !== r.id))} label={<span><span className="font-medium">{r.name}</span>{r.description ? <span className="block text-xs text-muted">{r.description}</span> : null}</span>} />
      ))}
    </div>
  );
}

export function CreateUserButton({ roles }: { roles: RoleRow[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [mode, setMode] = useState<"invite" | "password">("invite");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      const created = await api.post<{ data: { linkEmail?: "SENT" | "NO_PROVIDER" | "FAILED" } }>("/api/v1/users", {
        email: fd.get("email"), fullName: fd.get("fullName"), phone: fd.get("phone") || undefined, jobTitle: fd.get("jobTitle") || undefined, roleIds,
        password: mode === "password" ? fd.get("password") : undefined,
      });
      if (mode === "password") toast.success("User created");
      else if (created.data.linkEmail === "SENT") toast.success("Invitation sent");
      else toast.warning("User created, but the invitation email could not be sent. Open the user and choose “Email a sign-in link” to try again.", { duration: 12000 });
      setOpen(false); setRoleIds([]); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New user</Button></DialogTrigger>
      <DialogContent title="New user" description="Invite a colleague by email or create the account with a password." size="lg">
        <form onSubmit={submit} className="space-y-4" id="create-user">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required htmlFor="fullName"><Input id="fullName" name="fullName" required maxLength={120} /></Field>
            <Field label="Email" required htmlFor="email"><Input id="email" name="email" type="email" required /></Field>
            <Field label="Phone" htmlFor="phone"><Input id="phone" name="phone" /></Field>
            <Field label="Job title" htmlFor="jobTitle"><Input id="jobTitle" name="jobTitle" /></Field>
          </div>
          <Field label="Roles" required hint="At least one role is required.">
            <RolePicker roles={roles} value={roleIds} onChange={setRoleIds} />
          </Field>
          <div className="flex items-center gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="radio" name="mode" checked={mode === "invite"} onChange={() => setMode("invite")} /> Send invitation email</label>
            <label className="flex items-center gap-2"><input type="radio" name="mode" checked={mode === "password"} onChange={() => setMode("password")} /> Set a password now</label>
          </div>
          {mode === "password" ? <Field label="Temporary password" required htmlFor="password" hint="At least 10 characters."><Input id="password" name="password" type="password" minLength={10} required /></Field> : null}
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="accent" loading={busy} disabled={roleIds.length === 0}>{mode === "invite" ? "Send invitation" : "Create user"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditUserButton({ user, roles, isSelf }: { user: UserRow; roles: RoleRow[]; isSelf: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [roleIds, setRoleIds] = useState<string[]>(user.roles.map((r) => r.id));
  const [active, setActive] = useState(user.isActive);
  const [error, setError] = useState<string | null>(null);

  const [sending, setSending] = useState(false);
  const sendLink = async () => {
    setSending(true); setError(null);
    try {
      const res = (await api.post<{ data: { kind: "invite" | "recovery"; linkEmail: "SENT" | "NO_PROVIDER" | "FAILED" } }>(`/api/v1/users/${user.id}/access-link`, {})).data;
      if (res.linkEmail === "SENT") toast.success(res.kind === "invite" ? `Invitation sent to ${user.email}` : `Password-reset link sent to ${user.email}`);
      else setError(res.linkEmail === "NO_PROVIDER" ? "The email could not be sent: no email provider is configured." : "The email provider refused the message. Try again in a moment.");
    } catch (err) { setError(errorMessage(err)); } finally { setSending(false); }
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      await api.patch(`/api/v1/users/${user.id}`, { fullName: fd.get("fullName"), phone: fd.get("phone") || null, jobTitle: fd.get("jobTitle") || null, isActive: active, roleIds });
      toast.success("User updated");
      setOpen(false); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="ghost" size="sm" leftIcon={<Pencil className="h-3.5 w-3.5" />} onClick={(e) => e.stopPropagation()}>Edit</Button></DialogTrigger>
      <DialogContent title={user.fullName} description={user.email} size="lg">
        <form onSubmit={submit} className="space-y-4" onClick={(e) => e.stopPropagation()}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" required htmlFor={`fn-${user.id}`}><Input id={`fn-${user.id}`} name="fullName" defaultValue={user.fullName} required /></Field>
            <Field label="Phone" htmlFor={`ph-${user.id}`}><Input id={`ph-${user.id}`} name="phone" defaultValue={user.phone ?? ""} /></Field>
            <Field label="Job title" htmlFor={`jt-${user.id}`}><Input id={`jt-${user.id}`} name="jobTitle" defaultValue={user.jobTitle ?? ""} /></Field>
          </div>
          <Field label="Roles"><RolePicker roles={roles} value={roleIds} onChange={setRoleIds} /></Field>
          <Checkbox checked={active} disabled={isSelf} onChange={(e) => setActive(e.target.checked)} label={isSelf ? "Active (you cannot deactivate yourself)" : "Account is active"} />
          {isSelf || !user.isActive ? null : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line p-3">
              <p className="text-xs text-muted max-w-sm">Forgotten password or invitation never opened? Email this person a one-time link to choose a password.</p>
              <Button variant="secondary" size="sm" leftIcon={<Mail className="h-3.5 w-3.5" />} loading={sending} onClick={sendLink}>Email a sign-in link</Button>
            </div>
          )}
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busy}>Save changes</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
