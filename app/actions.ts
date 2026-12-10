"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { saveSpot, unsaveSpot, upsertProfile } from "@/lib/data";
import { supabaseConfig } from "@/lib/supabase/env";
import { createClient, requireUser } from "@/lib/supabase/server";
import { credentialsSchema, profileFormSchema, spotIdSchema } from "@/lib/validation";

export type FormState = { error?: string; notice?: string };

const NOT_CONFIGURED = { error: "Sign-in is not configured on this server yet." };

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  if (!supabaseConfig()) return NOT_CONFIGURED;
  const parsed = credentialsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: error.message };
  redirect("/dashboard");
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  if (!supabaseConfig()) return NOT_CONFIGURED;
  const parsed = credentialsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const h = await headers();
  const origin = h.get("origin") ?? `https://${h.get("host")}`;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    // Must be listed under Supabase Auth -> URL Configuration -> Redirect URLs.
    options: { emailRedirectTo: `${origin}/auth/confirm` },
  });
  if (error) return { error: error.message };
  // A session is returned only when email confirmation is disabled.
  if (data.session) redirect("/profile");
  return { notice: "Check your email for a confirmation link, then sign in." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const parsed = profileFormSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await upsertProfile(supabase, user.id, parsed.data);
  if (error) {
    console.error("Profile save failed:", error.message);
    return { error: "Could not save your profile. Please try again." };
  }
  redirect("/dashboard");
}

export async function toggleSavedSpot(spotId: string, save: boolean): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const id = spotIdSchema.safeParse(spotId);
  if (!id.success) return { error: "Unknown spot." };
  const { error } = await (save ? saveSpot : unsaveSpot)(supabase, user.id, id.data);
  if (error) {
    console.error("Saved spot update failed:", error.message);
    return { error: "Could not update saved spots." };
  }
  // refresh(), not revalidatePath(): that would also expire the shared forecast cache for everyone.
  refresh();
  return {};
}
