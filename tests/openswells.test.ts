import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchForecast,
  fetchForecasts,
  ForecastRateLimitError,
  parseDirectory,
  parseForecast,
  retryDelayMs,
} from "@/lib/openswells";

const base = { id: "county-line", name: "County Line", lat: 34.05, lon: -118.96, region: "USA", forecast_available: true };
const current = { surf: "3–4ft", surf_hi_ft: 3.8, rating: "fair", score: 45, swell_ft: "3.9", swell_period_s: "15.2", swell_dir: "WNW", wind_mph: "3", wind_dir: "NE" };

describe("OpenSwells parsing", () => {
  it("converts numeric strings", () => {
    const f = parseForecast({ ...base, current, days: [] }, "now")!;
    expect(f.current).toMatchObject({ swellFt: 3.9, swellPeriodS: 15.2, windMph: 3 });
  });
  it("turns blank numbers into null rather than zero", () => {
    const f = parseForecast({ ...base, current: { ...current, wind_mph: "" }, days: [] }, "now")!;
    expect(f.current!.windMph).toBeNull();
  });
  it("returns null when no forecast is available", () => {
    expect(parseForecast({ ...base, forecast_available: false }, "now")).toBeNull();
    expect(parseForecast({ ...base, current: null, days: [{ bad: true }] }, "now")).toBeNull();
  });
  it("throws on an invalid response", () => {
    expect(() => parseForecast({ nope: 1 }, "now")).toThrow();
    expect(() => parseDirectory({ error: "x" })).toThrow();
    expect(() => parseDirectory([{ id: 1 }])).toThrow();
  });
  it("drops invalid directory rows", () => expect(parseDirectory([base, { id: "x" }])).toHaveLength(1));
});

describe("fetchForecasts", () => {
  it("survives partial failures and bounds concurrency", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    let active = 0;
    let peak = 0;
    const result = await fetchForecasts(
      ["a", "b", "boom", "none", "c", "d", "e"],
      async (id) => {
        peak = Math.max(peak, ++active);
        await new Promise((r) => setTimeout(r, 5));
        active--;
        if (id === "boom") throw new Error("timeout");
        return id === "none" ? null : parseForecast({ ...base, id, current }, "now");
      },
      3,
    );
    expect(peak).toBe(3);
    expect(result.forecasts.size).toBe(5);
    expect(result.failed).toEqual(["boom"]);
    expect(result.unavailable).toEqual(["none"]);
  });
});

describe("regression: rate limiting", () => {
  afterEach(() => vi.unstubAllGlobals());
  const limited = (retryAfter: string) => new Response("", { status: 429, headers: { "retry-after": retryAfter } });
  const ok = () => Response.json({ ...base, current });
  const stub = (...responses: Response[]) => {
    const mock = vi.fn(async () => responses.shift()!);
    vi.stubGlobal("fetch", mock);
    return mock;
  };

  it("reads Retry-After as seconds or a date", () => {
    expect(retryDelayMs("2")).toBe(2000);
    expect(retryDelayMs(new Date(5000).toUTCString(), 0)).toBe(5000);
    expect(retryDelayMs(null)).toBe(1000);
  });
  it("retries once and succeeds", async () => {
    const mock = stub(limited("0"), ok());
    expect(await fetchForecast("county-line")).not.toBeNull();
    expect(mock).toHaveBeenCalledTimes(2);
  });
  it("gives up after one retry", async () => {
    const mock = stub(limited("0"), limited("0"), ok());
    await expect(fetchForecast("county-line")).rejects.toBeInstanceOf(ForecastRateLimitError);
    expect(mock).toHaveBeenCalledTimes(2);
  });
  it("does not retry early when asked to wait a long time", async () => {
    const mock = stub(limited("120"), ok());
    await expect(fetchForecast("county-line")).rejects.toBeInstanceOf(ForecastRateLimitError);
    expect(mock).toHaveBeenCalledTimes(1);
  });
  it("reports unavailable, rate limited and failed separately", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const batch = await fetchForecasts(["none", "limited", "broken"], async (id) => {
      if (id === "limited") throw new ForecastRateLimitError();
      if (id === "broken") throw new Error("500");
      return null;
    });
    expect(batch).toMatchObject({ unavailable: ["none"], rateLimited: ["limited"], failed: ["broken"] });
  });
});
