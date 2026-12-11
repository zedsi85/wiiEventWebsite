"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button, Input, Label } from "@wiievent/ui";
import { signInAction, type SignInState } from "./actions";

export function LoginForm({ next, initialError }: { next?: string; initialError?: string }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signInAction, { error: initialError ?? null });
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={next ?? "/"} />
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@wiievent.com" />
      </div>
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between">
          <Label htmlFor="password">Password</Label>
          <Link href="/auth/forgot-password" className="text-xs text-muted underline">Forgot password?</Link>
        </div>
        <Input id="password" name="password" type="password" autoComplete="current-password" required minLength={8} />
      </div>
      {state.error ? (
        <p role="alert" className="text-sm text-danger-500 bg-danger-050 border border-danger-500/20 rounded-md px-3 py-2">{state.error}</p>
      ) : null}
      <Button type="submit" variant="accent" size="lg" className="w-full" loading={pending}>
        Sign in
      </Button>
      <p className="text-xs text-muted text-center">Accounts are created by an administrator. No self-registration.</p>
    </form>
  );
}
