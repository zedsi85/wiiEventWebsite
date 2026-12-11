"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Field, Input } from "@wiievent/ui";
import { api, errorMessage } from "@/lib/api-client";

export function ProfileForm({ actor }: { actor: { fullName: string; phone: string | null; jobTitle: string | null } }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    try { await api.patch("/api/v1/users/me", { fullName: fd.get("fullName"), phone: fd.get("phone") || null, jobTitle: fd.get("jobTitle") || null }); toast.success("Profile saved"); router.refresh(); }
    catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-4 max-w-md">
      <Field label="Full name" required htmlFor="p-name"><Input id="p-name" name="fullName" defaultValue={actor.fullName} required /></Field>
      <Field label="Phone" htmlFor="p-phone"><Input id="p-phone" name="phone" defaultValue={actor.phone ?? ""} /></Field>
      <Field label="Job title" htmlFor="p-title"><Input id="p-title" name="jobTitle" defaultValue={actor.jobTitle ?? ""} /></Field>
      <Button type="submit" variant="primary" loading={busy}>Save</Button>
    </form>
  );
}

export function PasswordForm({ first }: { first: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const newPassword = String(fd.get("newPassword") ?? "");
    if (newPassword !== String(fd.get("confirmPassword") ?? "")) { setError("The two new passwords do not match"); return; }
    setBusy(true); setError(null);
    try {
      await api.post("/api/v1/users/me/password", { currentPassword: first ? undefined : String(fd.get("currentPassword") ?? ""), newPassword });
      toast.success("Password changed");
      form.reset(); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    // method="post": if the button is pressed before the page is interactive, the browser must not put the passwords in the address bar.
    <form method="post" onSubmit={submit} className="space-y-4 max-w-md">
      {first ? null : <Field label="Current password" required htmlFor="pw-current"><Input id="pw-current" name="currentPassword" type="password" autoComplete="current-password" required /></Field>}
      <Field label="New password" required htmlFor="pw-new" hint="At least 10 characters."><Input id="pw-new" name="newPassword" type="password" autoComplete="new-password" minLength={10} required /></Field>
      <Field label="Repeat the new password" required htmlFor="pw-confirm"><Input id="pw-confirm" name="confirmPassword" type="password" autoComplete="new-password" minLength={10} required /></Field>
      {error ? <p className="text-sm text-danger-500">{error}</p> : null}
      <Button type="submit" variant="primary" loading={busy}>{first ? "Set password" : "Change password"}</Button>
    </form>
  );
}
