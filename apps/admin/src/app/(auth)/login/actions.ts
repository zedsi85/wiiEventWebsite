"use server";

import { redirect } from "next/navigation";
import { identity } from "@wiievent/validation";
import { supabaseServer } from "@/lib/supabase/server";
import { hitRateLimit } from "@/server/http/rate-limit";
import { headers } from "next/headers";

export interface SignInState { error: string | null }

export async function signInAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const parsed = identity.login.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: "Enter a valid email and a password of at least 8 characters." };
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const remaining = await hitRateLimit(`login:${ip}:${parsed.data.email.toLowerCase()}`, 8, 900);
  if (remaining < 0) return { error: "Too many attempts. Try again in a few minutes." };

  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Invalid email or password." };

  const { data: profile } = await supabase.rpc("my_profile");
  if (!profile || !(profile as { isActive?: boolean }).isActive) {
    await supabase.auth.signOut();
    return { error: "This account is deactivated. Contact an administrator." };
  }
  // "Last seen" in System › Users: the time of the last sign-in.
  const userId = (profile as { id?: string }).id;
  if (userId) await supabase.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", userId);
  const next = String(formData.get("next") || "/");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function signOutAction() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  redirect("/login");
}
