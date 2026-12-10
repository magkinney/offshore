import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { supabaseConfig } from "@/lib/supabase/env";
import { timed } from "@/lib/timing";

/**
 * Per-request client that acts as the signed-in user (publishable key + session
 * cookie), so row-level security applies to every query. No service-role key.
 */
export async function createClient() {
  const config = supabaseConfig();
  if (!config) throw new Error("Supabase is not configured");
  const store = await cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Server Components cannot write cookies; proxy.ts refreshes them.
        }
      },
    },
  });
}

/** The verified user, or null. getUser() checks the token with Supabase Auth. */
export async function getUser() {
  // Auth-dependent pages must never be prerendered, even if env vars are absent at build time.
  await connection();
  if (!supabaseConfig()) return null;
  const supabase = await createClient();
  const { data } = await timed("auth.verify", () => supabase.auth.getUser());
  return data.user ? { supabase, user: data.user } : null;
}

/** For protected pages and actions. */
export async function requireUser() {
  const session = await getUser();
  if (!session) redirect("/login");
  return session;
}
