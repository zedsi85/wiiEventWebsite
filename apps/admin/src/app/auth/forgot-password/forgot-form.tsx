"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button, Input, Label } from "@wiievent/ui";
import { forgotPasswordAction, type ForgotState } from "../actions";

export function ForgotForm() {
  const [state, action, pending] = useActionState<ForgotState, FormData>(forgotPasswordAction, { done: false, error: null });
  if (state.done) {
    return (
      <div className="space-y-4">
        <p role="status" className="text-sm text-strong bg-sunken border border-line rounded-md px-3 py-2">If this address has an active account, a reset link is on its way. It works once and expires after one hour.</p>
        <Link href="/login" className="text-sm font-semibold text-voltage-600 underline">Back to sign in</Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@wiievent.com" />
      </div>
      {state.error ? <p role="alert" className="text-sm text-danger-500 bg-danger-050 border border-danger-500/20 rounded-md px-3 py-2">{state.error}</p> : null}
      <Button type="submit" variant="accent" size="lg" className="w-full" loading={pending}>Send reset link</Button>
      <p className="text-center"><Link href="/login" className="text-xs text-muted underline">Back to sign in</Link></p>
    </form>
  );
}
