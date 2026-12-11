"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { supabaseServer } from "@/lib/supabase/server";
import { hitRateLimit } from "@/server/http/rate-limit";
import { requestPasswordReset } from "@/server/modules/identity/service";

const confirmInput = z.object({ tokenHash: z.string().min(16).max(256), type: z.enum(["invite", "recovery"]) });

/**
 * Exchanges the one-time token of an invitation or password-reset email for a session. It runs on a button
 * press, not on page load, so mail scanners that open links cannot use the token up.
 */
export async function confirmLinkAction(formData: FormData): Promise<void> {
  const parsed = confirmInput.safeParse({ tokenHash: formData.get("token_hash"), type: formData.get("type") });
  const invalid = "/login?error=" + encodeURIComponent("This link is invalid or has expired. Ask an administrator for a new one, or use “Forgot password?”.");
  if (!parsed.success) redirect(invalid);
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.verifyOtp({ token_hash: parsed.data.tokenHash, type: parsed.data.type });
  if (error) redirect(invalid);
  const { data: profile } = await supabase.rpc("my_profile");
  const me = profile as { id?: string; isActive?: boolean } | null;
  if (!me?.isActive) {
    await supabase.auth.signOut();
    redirect("/login?error=" + encodeURIComponent("This account is deactivated. Contact an administrator."));
  }
  if (me.id) await supabase.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", me.id);
  redirect("/system/profile");
}

export interface ForgotState { done: boolean; error: string | null }

/** Always answers the same way, whether or not the address has an account. */
export async function forgotPasswordAction(_prev: ForgotState, formData: FormData): Promise<ForgotState> {
  const parsed = z.string().trim().toLowerCase().email().max(254).safeParse(formData.get("email"));
  if (!parsed.success) return { done: false, error: "Enter a valid email address." };
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const [perIp, perEmail] = await Promise.all([hitRateLimit(`forgot:ip:${ip}`, 6, 900), hitRateLimit(`forgot:email:${parsed.data}`, 3, 3600)]);
  if (perIp < 0) return { done: false, error: "Too many requests. Try again in a few minutes." };
  // The per-address limit is silent: it must not reveal anything about the address.
  if (perEmail >= 0) await requestPasswordReset(parsed.data);
  return { done: true, error: null };
}
