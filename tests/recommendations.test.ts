import { describe, expect, it } from "vitest";
import { applyOverrides, mergeOverrides, parseOverrides } from "@/lib/overrides";
import { CAPS, conditionsFor, rankSpots, scoreSpot, waveHeightFit } from "@/lib/recommendations";
import { overridesSchema, profileFormSchema } from "@/lib/validation";
import type { NearbySpot, SpotForecast, SurferProfile } from "@/types";

const profile: SurferProfile = {
  display_name: "T", location: "Malibu", latitude: 34.0359, longitude: -118.689,
  search_radius_miles: 30, skill_level: "intermediate", preferred_min_wave_height: 2,
  preferred_max_wave_height: 4, board_type: "mid-length", wave_preference: "no-preference",
};
const spot = (id: string, distanceMiles = 5): NearbySpot => ({ id, name: id, lat: 0, lon: 0, region: "", distanceMiles });
const forecast = (id: string, heightFt: number, score: number): SpotForecast => ({
  id, name: id, lat: 0, lon: 0, region: "", attribution: "", retrievedAt: new Date().toISOString(),
  current: { surf: "x", surfHiFt: heightFt, rating: "fair", score, swellFt: null, swellPeriodS: null, swellDir: null, windMph: 3, windDir: "NE" },
  days: [{ date: "2026-12-10", day: "Thu", surf: "y", heightFt: 8, condition: "fair", score }],
});
const now = { basis: "current" as const, surf: "3ft", heightFt: 3, score: 60, rating: "fair" };

describe("wave height compatibility", () => {
  it("is full inside the range and fades outside it", () => {
    expect(waveHeightFit(3, 2, 4)).toBe(1);
    expect(waveHeightFit(5, 2, 4)).toBe(0.5);
    expect(waveHeightFit(0.5, 2, 4)).toBe(0.25);
    expect(waveHeightFit(9, 2, 4)).toBe(0);
  });
  it("caps a spot that is far outside the range even with perfect quality", () => {
    const r = scoreSpot(profile, spot("a"), { ...now, heightFt: 10, score: 100 });
    expect(r.compatibility).toBeLessThanOrEqual(CAPS.heightFarOutside);
    expect(r.match).toBe("poor");
  });
});

describe("honesty about weak forecasts", () => {
  it("never calls weak surf a good or great match", () => {
    const meta = spot("doheny", 0);
    const p = { ...profile, board_type: "longboard" as const };
    expect(scoreSpot(p, meta, { ...now, score: 14 }).match).toBe("fair");
    expect(scoreSpot(p, meta, { ...now, score: 30 }).match).toBe("good");
  });
});

describe("suitability", () => {
  it("says so when metadata is unavailable", () => {
    const r = scoreSpot(profile, spot("unknown-spot"), now);
    expect(r.reasons.some((x) => x.tone === "unknown" && /unavailable/.test(x.text))).toBe(true);
  });
  it("caps advanced breaks for beginners", () => {
    const r = scoreSpot({ ...profile, skill_level: "beginner" }, spot("blacks-beach"), now);
    expect(r.compatibility).toBeLessThanOrEqual(CAPS.aboveSkill);
  });
  it("changes with board type on a curated spot", () => {
    const log = scoreSpot({ ...profile, board_type: "longboard" }, spot("doheny"), now);
    const short = scoreSpot({ ...profile, board_type: "shortboard" }, spot("doheny"), now);
    expect(log.compatibility).toBeGreaterThan(short.compatibility);
  });
});

describe("ranking and missing data", () => {
  const spots = [spot("big"), spot("right"), spot("nodata")];
  const forecasts = new Map([["big", forecast("big", 7, 60)], ["right", forecast("right", 3, 60)]]);
  it("ranks the better match first and omits spots without forecasts", () => {
    const ids = rankSpots(profile, spots, forecasts, "2026-12-09", "2026-12-09").map((r) => r.spot.id);
    expect(ids).toEqual(["right", "big"]);
  });
  it("re-ranks when preferences change", () => {
    const bigger = applyOverrides(profile, { min_wave_height: 6, max_wave_height: 8 });
    expect(rankSpots(bigger, spots, forecasts, "2026-12-09", "2026-12-09")[0].spot.id).toBe("big");
  });
  it("uses daily data for future dates without current wind or swell", () => {
    const [r] = rankSpots(profile, [spot("right")], forecasts, "2026-12-10", "2026-12-09");
    expect(r.basis).toBe("daily");
    expect(r.heightFt).toBe(8);
    expect(r.current).toBeNull();
  });
  it("returns nothing for a date with no data", () =>
    expect(conditionsFor(forecasts.get("right")!, "2027-01-01", "2026-12-09")).toBeNull());
});

describe("overrides", () => {
  it("rejects invalid AI arguments and unknown keys", () => {
    for (const bad of [{ board_type: "jetski" }, { max_wave_height: 500 }, { date: "tomorrow" },
      { skill_level: "advanced" }, { user_id: "x" }]) {
      expect(overridesSchema.safeParse(bad).success).toBe(false);
    }
  });
  it("drops invalid query values but keeps valid ones", () =>
    expect(parseOverrides({ board_type: "fish", max_wave_height: "abc", extra: "1" })).toEqual({ board_type: "fish" }));
  it("keeps min <= max and does not mutate the saved profile", () => {
    const p = applyOverrides(profile, { max_wave_height: 1 });
    expect(p.preferred_min_wave_height).toBeLessThanOrEqual(p.preferred_max_wave_height);
    expect(profile.preferred_max_wave_height).toBe(4);
  });
  it("derives coordinates server-side from the chosen location", () => {
    const p = profileFormSchema.parse({ ...profile, location: "Ventura", latitude: 0 });
    expect(p.latitude).toBeCloseTo(34.2805);
  });
});

describe("regression: unknown suitability is not evidence of safety", () => {
  const ideal = { ...now, score: 100 };
  const wants = { ...profile, board_type: "longboard" as const };
  it("caps unknown spots below Good for beginners and below Great for everyone", () => {
    const beginner = scoreSpot({ ...wants, skill_level: "beginner" }, spot("lunada-bay", 0), ideal);
    expect(beginner.match).toBe("fair");
    for (const skill_level of ["intermediate", "advanced"] as const) {
      expect(scoreSpot({ ...wants, skill_level }, spot("lunada-bay", 0), ideal).match).toBe("good");
    }
  });
  it("ranks a known beginner-friendly spot above an unknown one", () => {
    const beginner = { ...wants, skill_level: "beginner" as const };
    expect(scoreSpot(beginner, spot("doheny"), now).compatibility).toBeGreaterThan(
      scoreSpot(beginner, spot("upper-trestles"), now).compatibility,
    );
  });
});

describe("regression: surf well above the preferred maximum", () => {
  const small = { ...profile, preferred_min_wave_height: 1, preferred_max_wave_height: 2 };
  it("is a poor match more than 1 ft over, even when everything else is ideal", () => {
    const r = scoreSpot(small, spot("doheny", 0), { ...now, heightFt: 3.9, score: 100 });
    expect(r.match).toBe("poor");
  });
  it("does not apply the cap to a slight excess", () => {
    const r = scoreSpot(small, spot("doheny", 0), { ...now, heightFt: 2.5, score: 100 });
    expect(r.compatibility).toBeGreaterThan(CAPS.wellAboveMax);
  });
});

describe("regression: conflicting wave-height overrides", () => {
  const range = (p: SurferProfile) => [p.preferred_min_wave_height, p.preferred_max_wave_height];
  it("drops an older minimum when the new request asks for smaller waves", () => {
    const merged = mergeOverrides({ min_wave_height: 6, max_wave_height: 8 }, { max_wave_height: 2 });
    expect(merged).toEqual({ max_wave_height: 2 });
    expect(range(applyOverrides(profile, merged))).toEqual([2, 2]);
  });
  it("drops an older maximum when the new request asks for bigger waves", () => {
    expect(mergeOverrides({ max_wave_height: 2 }, { min_wave_height: 5 })).toEqual({ min_wave_height: 5 });
  });
  it("never swaps an inverted URL range into a larger one", () => {
    const p = applyOverrides(profile, { min_wave_height: 6, max_wave_height: 2 });
    expect(range(p)).toEqual([0, 2]);
  });
});

describe("regression: no numeric coercion of AI arguments", () => {
  it("rejects null, strings and booleans", () => {
    for (const key of ["min_wave_height", "max_wave_height", "search_radius_miles"]) {
      for (const value of [null, "", "3", true, false]) {
        expect(overridesSchema.safeParse({ [key]: value }).success, `${key}=${String(value)}`).toBe(false);
      }
    }
  });
  it("still reads numbers from the URL and ignores blank ones", () => {
    expect(parseOverrides({ max_wave_height: "3.5", min_wave_height: " ", search_radius_miles: "40" })).toEqual({
      max_wave_height: 3.5,
      search_radius_miles: 40,
    });
  });
});

describe("regression: radius and freshness", () => {
  it("scores a spot the same whatever the search radius", () => {
    const at = (search_radius_miles: number) =>
      scoreSpot({ ...profile, search_radius_miles }, spot("doheny", 20), now).compatibility;
    expect(at(150)).toBe(at(30));
  });

  const old = { ...forecast("right", 3, 60), retrievedAt: new Date(Date.now() - 3 * 3600_000).toISOString() };
  old.days = [{ date: "2026-12-09", day: "Wed", surf: "d", heightFt: 5, condition: "fair", score: 40 }];

  it("does not score or label stale readings as current", () => {
    const [r] = rankSpots(profile, [spot("right")], new Map([["right", old]]), "2026-12-09", "2026-12-09");
    expect(r).toMatchObject({ basis: "daily", stale: true, current: null, heightFt: 5 });
  });
  it("treats recent readings as current", () => {
    const recent = { ...old, retrievedAt: new Date(Date.now() - 30 * 60_000).toISOString() };
    expect(conditionsFor(recent, "2026-12-09", "2026-12-09")?.basis).toBe("current");
  });
});
