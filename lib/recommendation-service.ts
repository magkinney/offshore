import "server-only";
import { selectCandidates, spotsWithinRadius } from "@/lib/geography";
import { fetchDirectory, fetchForecasts } from "@/lib/openswells";
import { applyOverrides } from "@/lib/overrides";
import { isStale, rankSpots } from "@/lib/recommendations";
import { SPOT_METADATA } from "@/lib/spot-metadata";
import type { Overrides } from "@/lib/validation";
import type { SpotForecast, SurferProfile } from "@/types";

export const CANDIDATE_LIMIT = 12;

/** Calendar date on the US Pacific coast. Revisit when adding other time zones. */
export function pacificToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(now);
}

/** directory -> radius filter -> candidate cap -> forecasts -> rank */
export async function getRecommendations(saved: SurferProfile, overrides: Overrides) {
  const profile = applyOverrides(saved, overrides);
  const nearby = spotsWithinRadius(
    await fetchDirectory(),
    profile.latitude,
    profile.longitude,
    profile.search_radius_miles,
  );
  const candidates = selectCandidates(nearby, CANDIDATE_LIMIT, (id) => id in SPOT_METADATA);
  const batch = await fetchForecasts(candidates.map((s) => s.id));
  const { forecasts } = batch;

  const today = pacificToday();
  const dates = availableDates(forecasts, today);
  const date = overrides.date && dates.includes(overrides.date) ? overrides.date : (dates[0] ?? today);

  return {
    profile,
    today,
    date,
    dates,
    forecasts,
    nearbyCount: nearby.length,
    checkedCount: candidates.length,
    gaps: {
      unavailable: batch.unavailable.length,
      rateLimited: batch.rateLimited.length,
      failed: batch.failed.length,
    },
    recommendations: rankSpots(profile, candidates, forecasts, date, today),
  };
}

export function availableDates(forecasts: Map<string, SpotForecast>, today: string): string[] {
  const dates = new Set<string>();
  for (const f of forecasts.values()) {
    if (f.current && !isStale(f.retrievedAt)) dates.add(today);
    for (const d of f.days) if (d.date >= today) dates.add(d.date);
  }
  return [...dates].sort().slice(0, 7);
}
