import Link from "next/link";
import { Button } from "@wiievent/ui";
import { AuthCard } from "../auth-card";
import { confirmLinkAction } from "../actions";

export const metadata = { title: "Confirm your access" };
export const dynamic = "force-dynamic";

export default async function ConfirmPage({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string }> }) {
  const sp = await searchParams;
  const type = sp.type === "invite" ? "invite" : sp.type === "recovery" ? "recovery" : null;
  if (!sp.token_hash || !type) {
    return (
      <AuthCard title="Link not valid" description="This link is incomplete. Open it again from the email, or ask an administrator for a new one.">
        <Link href="/login" className="text-sm font-semibold text-voltage-600 underline">Back to sign in</Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard
      title={type === "invite" ? "Welcome to Wii Event" : "Reset your password"}
      description={type === "invite" ? "Continue to open your account. You will then choose your password." : "Continue to sign in. You will then choose a new password."}
    >
      <form action={confirmLinkAction} className="space-y-4">
        <input type="hidden" name="token_hash" value={sp.token_hash} />
        <input type="hidden" name="type" value={type} />
        <Button type="submit" variant="accent" size="lg" className="w-full">Continue</Button>
        <p className="text-xs text-muted text-center">The link works once. If it has expired, ask an administrator for a new one.</p>
      </form>
    </AuthCard>
  );
}
