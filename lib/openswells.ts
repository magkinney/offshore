import "server-only";
import { z } from "zod";
import type { Spot, SpotForecast } from "@/types";

const BASE_URL = "https://openswells.com/api";
const TIMEOUT_MS = 6000;
export const FORECAST_TTL_SECONDS = 30 * 60;
export const DIRECTORY_TTL_SECONDS = 24 * 60 * 60;
export const MAX_CONCURRENCY = 4;

/** Numbers sometimes arrive as strings. Blank or garbage becomes null, never 0. */
const numeric = z.preprocess((v) => {
  if (typeof v === "string" && v.trim() !== "") v = Number(v);
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}, z.number().nullable());

const text = z.string().nullish().transform((v) => v ?? null);

const spotSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  region: z.string().default(""),
});

const currentSchema = z
  .object({
    surf: z.string(),
    surf_hi_ft: numeric.pipe(z.number()),
    rating: text,
    score: numeric,
    swell_ft: numeric,
    swell_period_s: numeric,
    swell_dir: text,
    wind_mph: numeric,
    wind_dir: text,
  })
  .transform((c) => ({
    surf: c.surf,
    surfHiFt: c.surf_hi_ft,
    rating: c.rating,
    score: c.score,
    swellFt: c.swell_ft,
    swellPeriodS: c.swell_period_s,
    swellDir: c.swell_dir,
    windMph: c.wind_mph,
    windDir: c.wind_dir,
  }));

const daySchema = z
  .object({
    date: z.iso.date(),
    day: z.string(),
    surf: z.string(),
    height_ft: numeric.pipe(z.number()),
    condition: text,
    score: numeric,
  })
  .transform(({ height_ft, ...d }) => ({ ...d, heightFt: height_ft }));

const forecastSchema = spotSchema.extend({
  forecast_available: z.boolean(),
  current: z.unknown().optional(),
  days: z.array(z.unknown()).nullish(),
  attribution: z.string().default("Forecast by OpenSwells (https://openswells.com)"),
});

/** Invalid rows are dropped; a response with no valid rows is an error. */
export function parseDirectory(data: unknown): Spot[] {
  const rows = z.array(z.unknown()).parse(data);
  const spots = rows.flatMap((r) => {
    const p = spotSchema.safeParse(r);
    return p.success ? [p.data] : [];
  });
  if (spots.length === 0) throw new Error("Spot directory contained no valid spots");
  return spots;
}

/** Returns null when there is no usable forecast. Never fills in missing values. */
export function parseForecast(data: unknown, retrievedAt: string): SpotForecast | null {
  const f = forecastSchema.parse(data);
  if (!f.forecast_available) return null;
  const current = currentSchema.safeParse(f.current);
  const days = (f.days ?? []).flatMap((d) => {
    const p = daySchema.safeParse(d);
    return p.success ? [p.data] : [];
  });
  if (!current.success && days.length === 0) return null;
  return {
    id: f.id,
    name: f.name,
    lat: f.lat,
    lon: f.lon,
    region: f.region,
    attribution: f.attribution,
    current: current.success ? current.data : null,
    days,
    retrievedAt,
  };
}

async function getJson(path: string, revalidate: number) {
  const res = await fetch(`${BASE_URL}${path}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    next: { revalidate }, // Next's shared data cache; safe because this data is public
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`OpenSwells ${path} returned ${res.status}`);
  // The Date header is cached with the body, so it reflects the real retrieval time.
  const date = Date.parse(res.headers.get("date") ?? "");
  return {
    data: (await res.json()) as unknown,
    retrievedAt: new Date(Number.isNaN(date) ? Date.now() : date).toISOString(),
  };
}

export async function fetchDirectory(): Promise<Spot[]> {
  return parseDirectory((await getJson("/spots", DIRECTORY_TTL_SECONDS)).data);
}

export async function fetchForecast(id: string): Promise<SpotForecast | null> {
  const { data, retrievedAt } = await getJson(
    `/spots/${encodeURIComponent(id)}`,
    FORECAST_TTL_SECONDS,
  );
  return parseForecast(data, retrievedAt);
}

/** Fetch several forecasts with bounded concurrency; one failure never fails the batch. */
export async function fetchForecasts(
  ids: string[],
  fetchOne: (id: string) => Promise<SpotForecast | null> = fetchForecast,
  concurrency = MAX_CONCURRENCY,
): Promise<{ forecasts: Map<string, SpotForecast>; unavailable: string[]; failed: string[] }> {
  const forecasts = new Map<string, SpotForecast>();
  const unavailable: string[] = [];
  const failed: string[] = [];
  const queue = [...ids];

  async function worker() {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      try {
        const forecast = await fetchOne(id);
        if (forecast) forecasts.set(id, forecast);
        else unavailable.push(id);
      } catch (error) {
        console.warn(`Forecast failed for ${id}:`, error instanceof Error ? error.message : error);
        failed.push(id);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, ids.length) }, worker));
  return { forecasts, unavailable, failed };
}
