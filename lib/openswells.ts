import "server-only";
import { cache } from "react";
import { z } from "zod";
import type { Spot, SpotForecast } from "@/types";
import { timed } from "@/lib/timing";

const BASE_URL = "https://openswells.com/api";
const TIMEOUT_MS = 6000;
export const FORECAST_TTL_SECONDS = 30 * 60;
export const DIRECTORY_TTL_SECONDS = 24 * 60 * 60;
export const MAX_CONCURRENCY = 3;
export const MAX_RETRIES = 1;
/** Longer waits than this are not worth holding a page open for. */
const MAX_RETRY_WAIT_MS = 3000;
const DEFAULT_RETRY_WAIT_MS = 1000;

export class ForecastRateLimitError extends Error {}

/** Retry-After is either a number of seconds or an HTTP date. */
export function retryDelayMs(header: string | null, now = Date.now()): number {
  if (!header?.trim()) return DEFAULT_RETRY_WAIT_MS;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(header);
  return Number.isNaN(date) ? DEFAULT_RETRY_WAIT_MS : Math.max(0, date - now);
}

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

/** Retries 429/503 a bounded number of times, never sooner than Retry-After asks. */
async function request(path: string, revalidate: number): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${BASE_URL}${path}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      next: { revalidate }, // Next's shared data cache (200s only); safe because this data is public
      headers: { accept: "application/json" },
    });
    if (res.ok) return res;
    if (attempt < MAX_RETRIES && (res.status === 429 || res.status === 503)) {
      const wait = retryDelayMs(res.headers.get("retry-after"));
      if (wait <= MAX_RETRY_WAIT_MS) {
        await new Promise((resolve) => setTimeout(resolve, wait));
        continue;
      }
    }
    if (res.status === 429) throw new ForecastRateLimitError(`OpenSwells ${path} is rate limited`);
    throw new Error(`OpenSwells ${path} returned ${res.status}`);
  }
}

async function getJson(path: string, revalidate: number) {
  const res = await request(path, revalidate);
  // The Date header is cached with the body, so it reflects the real retrieval time.
  const date = Date.parse(res.headers.get("date") ?? "");
  return {
    data: (await res.json()) as unknown,
    retrievedAt: new Date(Number.isNaN(date) ? Date.now() : date).toISOString(),
  };
}

/**
 * Read once per page render. The timeout signal disables Next's own fetch
 * de-duplication, so without cache() the directory is parsed for every caller.
 */
export const fetchDirectory = cache((): Promise<Spot[]> =>
  timed(
    "forecast.directory",
    async () => parseDirectory((await getJson("/spots", DIRECTORY_TTL_SECONDS)).data),
    (spots) => ({ spots: spots.length }),
  ),
);

export async function fetchForecast(id: string): Promise<SpotForecast | null> {
  const { data, retrievedAt } = await getJson(
    `/spots/${encodeURIComponent(id)}`,
    FORECAST_TTL_SECONDS,
  );
  return parseForecast(data, retrievedAt);
}

export interface ForecastBatch {
  forecasts: Map<string, SpotForecast>;
  unavailable: string[]; // upstream answered: there is no forecast
  rateLimited: string[]; // upstream asked us to slow down
  failed: string[]; // timeout, server error or invalid response
}

/** Fetch several forecasts with bounded concurrency; one failure never fails the batch. */
export async function fetchForecasts(
  ids: string[],
  fetchOne: (id: string) => Promise<SpotForecast | null> = fetchForecast,
  concurrency = MAX_CONCURRENCY,
): Promise<ForecastBatch> {
  const batch: ForecastBatch = { forecasts: new Map(), unavailable: [], rateLimited: [], failed: [] };
  const queue = [...ids];

  async function worker() {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      try {
        const forecast = await fetchOne(id);
        if (forecast) batch.forecasts.set(id, forecast);
        else batch.unavailable.push(id);
      } catch (error) {
        console.warn(`Forecast failed for ${id}:`, error instanceof Error ? error.message : error);
        (error instanceof ForecastRateLimitError ? batch.rateLimited : batch.failed).push(id);
      }
    }
  }
  await timed(
    "forecast.batch",
    () => Promise.all(Array.from({ length: Math.min(concurrency, ids.length) }, worker)),
    () => ({
      requested: ids.length,
      loaded: batch.forecasts.size,
      unavailable: batch.unavailable.length,
      rateLimited: batch.rateLimited.length,
      failed: batch.failed.length,
    }),
  );
  return batch;
}
