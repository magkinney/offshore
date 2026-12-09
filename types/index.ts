/** Shared domain contracts. */

export const SKILL_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export const BOARD_TYPES = ["longboard", "mid-length", "fish", "shortboard", "soft-top"] as const;
export const WAVE_PREFERENCES = ["mellow", "punchy", "no-preference"] as const;

export type SkillLevel = (typeof SKILL_LEVELS)[number];
export type BoardType = (typeof BOARD_TYPES)[number];
export type WavePreference = (typeof WAVE_PREFERENCES)[number];

/** Mirrors the surfer_profiles table. */
export interface SurferProfile {
  display_name: string;
  location: string;
  latitude: number;
  longitude: number;
  search_radius_miles: number;
  skill_level: SkillLevel;
  preferred_min_wave_height: number;
  preferred_max_wave_height: number;
  board_type: BoardType;
  wave_preference: WavePreference;
}

export interface Spot {
  id: string;
  name: string;
  lat: number;
  lon: number;
  region: string;
}

export interface NearbySpot extends Spot {
  distanceMiles: number;
}

export interface CurrentConditions {
  surf: string;
  surfHiFt: number;
  rating: string | null;
  score: number | null;
  swellFt: number | null;
  swellPeriodS: number | null;
  swellDir: string | null;
  windMph: number | null;
  windDir: string | null;
}

export interface DailyForecast {
  date: string; // YYYY-MM-DD, local to the spot
  day: string;
  surf: string;
  heightFt: number;
  condition: string | null;
  score: number | null;
}

export interface SpotForecast extends Spot {
  current: CurrentConditions | null;
  days: DailyForecast[];
  attribution: string;
  retrievedAt: string; // ISO time the upstream response was produced
}

export type MatchLevel = "great" | "good" | "fair" | "poor";

export interface Reason {
  tone: "positive" | "negative" | "unknown";
  text: string;
}

export interface Recommendation {
  spot: NearbySpot;
  /** OFFSHORE's personalised 0-100 score. Not the OpenSwells quality score. */
  compatibility: number;
  match: MatchLevel;
  reasons: Reason[];
  /** "current" = conditions now; "daily" = a daily forecast with no wind/swell. */
  basis: "current" | "daily";
  surf: string;
  heightFt: number;
  forecastScore: number | null;
  forecastRating: string | null;
  current: CurrentConditions | null;
  retrievedAt: string;
  /** Retrieved too long ago to call anything "current". */
  stale: boolean;
}
