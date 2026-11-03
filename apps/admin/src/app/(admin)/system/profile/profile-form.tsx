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
