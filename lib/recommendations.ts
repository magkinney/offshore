/** Deterministic ranking. Pure functions only: no I/O, no AI. */
import { SPOT_METADATA, type SpotMetadata } from "@/lib/spot-metadata";
import { describeRange } from "@/lib/wave-height";
import {
  SKILL_LEVELS,
  type MatchLevel,
  type NearbySpot,
  type Reason,
  type Recommendation,
  type SpotForecast,
  type SurferProfile,
} from "@/types";

/** Relative importance of each factor. Tune here. */
export const WEIGHTS = {
  waveHeight: 40,
  forecastQuality: 25,
  skill: 15,
  distance: 10,
  board: 5,
  character: 5,
} as const;

/** Credit given when we have no information, so unknown is neither reward nor penalty. */
const UNKNOWN_CREDIT = 0.5;
/** Feet outside the preferred range at which wave-height credit reaches zero. */
const HEIGHT_TOLERANCE_FT = 2;
/**
 * Distance at which distance credit reaches zero. Fixed on purpose: widening the
 * search radius must not raise the score of a spot that has not moved.
 */
const DISTANCE_SCALE_MILES = 75;
/** Older "current" readings are not presented or scored as current. */
export const STALE_AFTER_MINUTES = 90;

export function isStale(retrievedAt: string, now = Date.now()): boolean {
  return now - Date.parse(retrievedAt) > STALE_AFTER_MINUTES * 60_000;
}

/** Ceilings applied after weighting, so a good score cannot hide a serious mismatch. */
export const CAPS = {
  aboveSkill: 30,
  beginnerLargeSurf: 35,
  heightFarOutside: 40,
  veryWeakForecast: 59, // below "good"
  weakForecast: 74, // below "great"
  wellAboveMax: 44, // "poor": noticeably bigger than the surfer asked for
  // Missing suitability information is not evidence that a spot is safe.
  unknownSkillBeginner: 59, // below "good"
  unknownSkill: 74, // below "great"
} as const;
/** Feet above the preferred maximum at which the wellAboveMax cap applies. */
const OVERSIZE_MARGIN_FT = 1;
const BEGINNER_LARGE_SURF_FT = 4.5;

export const MATCH_THRESHOLDS: [number, MatchLevel][] = [
  [75, "great"],
  [60, "good"],
  [45, "fair"],
  [0, "poor"],
];

export function waveHeightFit(heightFt: number, min: number, max: number): number {
  const gap = heightFt < min ? min - heightFt : heightFt > max ? heightFt - max : 0;
  return Math.max(0, 1 - gap / HEIGHT_TOLERANCE_FT);
}

export interface Conditions {
  basis: "current" | "daily";
  surf: string;
  heightFt: number;
  score: number | null;
  rating: string | null;
}

/** Today uses fresh current conditions; stale data and other dates use the daily forecast. */
export function conditionsFor(
  forecast: SpotForecast,
  date: string,
  today: string,
  now = Date.now(),
): Conditions | null {
  if (date === today && forecast.current && !isStale(forecast.retrievedAt, now)) {
    const c = forecast.current;
    return { basis: "current", surf: c.surf, heightFt: c.surfHiFt, score: c.score, rating: c.rating };
  }
  const d = forecast.days.find((x) => x.date === date);
  return d ? { basis: "daily", surf: d.surf, heightFt: d.heightFt, score: d.score, rating: d.condition } : null;
}

export function scoreSpot(
  profile: SurferProfile,
  spot: NearbySpot,
  conditions: Conditions,
  meta: SpotMetadata | undefined = SPOT_METADATA[spot.id],
): { compatibility: number; match: MatchLevel; reasons: Reason[] } {
  const reasons: Reason[] = [];
  const caps: number[] = [];
  let earned = 0;
  let possible = 0;
  const add = (weight: number, credit: number) => {
    earned += weight * credit;
    possible += weight;
  };
  const say = (tone: Reason["tone"], text: string) => reasons.push({ tone, text });

  const { preferred_min_wave_height: min, preferred_max_wave_height: max } = profile;
  const h = conditions.heightFt;
  const range = describeRange(min, max);
  const heightFit = waveHeightFit(h, min, max);
  add(WEIGHTS.waveHeight, heightFit);
  if (heightFit === 1) say("positive", `Wave height (${h} ft) matches your preferred ${range}.`);
  else if (h > max) say("negative", `Forecast wave height (${h} ft) exceeds your preferred ${range}.`);
  else say("negative", `Forecast wave height (${h} ft) is below your preferred ${range}.`);
  if (heightFit === 0) caps.push(CAPS.heightFarOutside);
  if (h - max > OVERSIZE_MARGIN_FT) caps.push(CAPS.wellAboveMax);

  if (conditions.score === null) {
    add(WEIGHTS.forecastQuality, UNKNOWN_CREDIT);
    say("unknown", "Forecast quality score is unavailable.");
  } else {
    add(WEIGHTS.forecastQuality, Math.min(100, Math.max(0, conditions.score)) / 100);
    if (conditions.score >= 55) say("positive", `Forecast quality is favorable (${conditions.score}/100).`);
    else if (conditions.score >= 35) say("unknown", `Forecast quality is middling (${conditions.score}/100).`);
    else say("negative", `Forecast quality is weak (${conditions.score}/100).`);
    // The right size of wave is not enough if the surf itself is bad.
    if (conditions.score < 20) caps.push(CAPS.veryWeakForecast);
    else if (conditions.score < 35) caps.push(CAPS.weakForecast);
  }

  const radius = profile.search_radius_miles;
  add(WEIGHTS.distance, Math.max(0, 1 - spot.distanceMiles / DISTANCE_SCALE_MILES));
  // Saved spots can be viewed from outside the search radius.
  const inRange = spot.distanceMiles <= radius;
  say(
    inRange ? "positive" : "negative",
    `About ${spot.distanceMiles.toFixed(0)} mi away, ${inRange ? "within" : "outside"} your ${radius} mi radius.`,
  );

  const level = SKILL_LEVELS.indexOf(profile.skill_level);
  if (!meta) {
    add(WEIGHTS.skill, UNKNOWN_CREDIT);
    add(WEIGHTS.board, UNKNOWN_CREDIT);
    const beginner = profile.skill_level === "beginner";
    caps.push(beginner ? CAPS.unknownSkillBeginner : CAPS.unknownSkill);
    say(
      "unknown",
      `Skill and board suitability information is unavailable, so this spot cannot rate above ${beginner ? "Fair" : "Good"}.`,
    );
  } else {
    const required = SKILL_LEVELS.indexOf(meta.minSkill);
    if (level >= required) {
      add(WEIGHTS.skill, 1);
      say("positive", `Unverified notes suggest it can suit ${profile.skill_level} surfers; judge conditions yourself.`);
    } else {
      add(WEIGHTS.skill, 0);
      caps.push(CAPS.aboveSkill);
      say("negative", `Unverified notes suggest it suits ${meta.minSkill} surfers or above.`);
    }
    const boardOk = meta.boards.includes(profile.board_type);
    add(WEIGHTS.board, boardOk ? 1 : 0);
    say(
      boardOk ? "positive" : "negative",
      boardOk
        ? `Unverified notes suggest it works with a ${profile.board_type}.`
        : `Unverified notes suggest it is not a typical ${profile.board_type} wave.`,
    );
  }

  if (profile.wave_preference !== "no-preference") {
    if (!meta) add(WEIGHTS.character, UNKNOWN_CREDIT);
    else {
      const ok = meta.character === profile.wave_preference;
      add(WEIGHTS.character, ok ? 1 : 0);
      say(ok ? "positive" : "negative", `Unverified notes describe it as ${meta.character}; you asked for ${profile.wave_preference}.`);
    }
  }

  if (profile.skill_level === "beginner" && h > BEGINNER_LARGE_SURF_FT) {
    caps.push(CAPS.beginnerLargeSurf);
    say("negative", `Surf above ${BEGINNER_LARGE_SURF_FT} ft can be hazardous for beginners.`);
  }

  const compatibility = Math.round(Math.min((earned / possible) * 100, ...caps));
  const match = MATCH_THRESHOLDS.find(([t]) => compatibility >= t)![1];
  return { compatibility, match, reasons };
}

/** Spots lacking data for the date are omitted, not guessed. */
export function rankSpots(
  profile: SurferProfile,
  spots: NearbySpot[],
  forecasts: Map<string, SpotForecast>,
  date: string,
  today: string,
  now = Date.now(),
): Recommendation[] {
  return spots
    .flatMap((spot): Recommendation[] => {
      const forecast = forecasts.get(spot.id);
      const conditions = forecast && conditionsFor(forecast, date, today, now);
      if (!forecast || !conditions) return [];
      return [
        {
          spot,
          ...scoreSpot(profile, spot, conditions),
          basis: conditions.basis,
          surf: conditions.surf,
          heightFt: conditions.heightFt,
          forecastScore: conditions.score,
          forecastRating: conditions.rating,
          current: conditions.basis === "current" ? forecast.current : null,
          retrievedAt: forecast.retrievedAt,
          stale: isStale(forecast.retrievedAt, now),
        },
      ];
    })
    .sort((a, b) => b.compatibility - a.compatibility || a.spot.distanceMiles - b.spot.distanceMiles);
}
