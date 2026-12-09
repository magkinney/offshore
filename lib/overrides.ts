import { overridesSchema, type Overrides } from "@/lib/validation";
import type { SurferProfile } from "@/types";

/** Parse URL query values, dropping any that are invalid. */
export function parseOverrides(query: Record<string, string | string[] | undefined>): Overrides {
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(overridesSchema.shape) as (keyof Overrides)[]) {
    const value = query[key];
    if (typeof value !== "string" || value === "") continue;
    const parsed = overridesSchema.shape[key].safeParse(value);
    if (parsed.success) result[key] = parsed.data;
  }
  return result as Overrides;
}

export function toQueryString(overrides: Overrides): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(overrides)) if (v !== undefined) params.set(k, String(v));
  const s = params.toString();
  return s ? `?${s}` : "";
}

/** Names of overrides that actually differ from the saved profile (date is not a preference). */
export function changedPreferences(saved: SurferProfile, o: Overrides): string[] {
  const savedValues: Record<Exclude<keyof Overrides, "date">, unknown> = {
    min_wave_height: saved.preferred_min_wave_height,
    max_wave_height: saved.preferred_max_wave_height,
    board_type: saved.board_type,
    wave_preference: saved.wave_preference,
    search_radius_miles: saved.search_radius_miles,
  };
  return Object.entries(savedValues)
    .filter(([key, value]) => o[key as keyof Overrides] !== undefined && o[key as keyof Overrides] !== value)
    .map(([key]) => key.replaceAll("_", " "));
}

/** Returns a new profile for this request only; the saved profile is untouched. */
export function applyOverrides(profile: SurferProfile, o: Overrides): SurferProfile {
  let min = o.min_wave_height ?? profile.preferred_min_wave_height;
  let max = o.max_wave_height ?? profile.preferred_max_wave_height;
  // "Smaller than 2 ft" against a saved 3-6 ft range must not produce min > max.
  if (min > max) {
    if (o.max_wave_height !== undefined && o.min_wave_height === undefined) min = Math.max(0, max - 2);
    else if (o.min_wave_height !== undefined && o.max_wave_height === undefined) max = min + 2;
    else [min, max] = [max, min];
  }
  return {
    ...profile,
    preferred_min_wave_height: min,
    preferred_max_wave_height: max,
    board_type: o.board_type ?? profile.board_type,
    wave_preference: o.wave_preference ?? profile.wave_preference,
    search_radius_miles: o.search_radius_miles ?? profile.search_radius_miles,
  };
}
