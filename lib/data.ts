/** Data access. Every call runs as the signed-in user and is filtered by RLS. */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SurferProfile } from "@/types";
import { timed } from "@/lib/timing";

const PROFILE_COLUMNS =
  "display_name, location, latitude, longitude, search_radius_miles, skill_level, preferred_min_wave_height, preferred_max_wave_height, board_type, wave_preference";

export async function getProfile(db: SupabaseClient, userId: string): Promise<SurferProfile | null> {
  const { data, error } = await timed("db.profile.read", () =>
    db.from("surfer_profiles").select(PROFILE_COLUMNS).eq("user_id", userId).maybeSingle(),
  );
  if (error) throw new Error(`Could not load profile: ${error.message}`);
  return data as SurferProfile | null;
}

export async function upsertProfile(db: SupabaseClient, userId: string, profile: SurferProfile) {
  return timed("db.profile.write", () =>
    db.from("surfer_profiles").upsert({ user_id: userId, ...profile }, { onConflict: "user_id" }),
  );
}

export async function listSavedSpotIds(db: SupabaseClient, userId: string): Promise<string[]> {
  const { data, error } = await timed("db.saved.list", () =>
    db.from("saved_spots").select("spot_id").eq("user_id", userId).order("created_at", { ascending: false }),
  );
  if (error) throw new Error(`Could not load saved spots: ${error.message}`);
  return data.map((r) => r.spot_id as string);
}

/** Idempotent: saving twice leaves one row. */
export async function saveSpot(db: SupabaseClient, userId: string, spotId: string) {
  return timed("db.saved.add", () =>
    db
      .from("saved_spots")
      .upsert({ user_id: userId, spot_id: spotId }, { onConflict: "user_id,spot_id", ignoreDuplicates: true }),
  );
}

export async function unsaveSpot(db: SupabaseClient, userId: string, spotId: string) {
  return timed("db.saved.remove", () =>
    db.from("saved_spots").delete().eq("user_id", userId).eq("spot_id", spotId),
  );
}
