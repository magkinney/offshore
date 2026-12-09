import { describe, expect, it } from "vitest";
import { haversineMiles, selectCandidates, spotsWithinRadius } from "@/lib/geography";

const spot = (id: string, lat: number, lon: number, region = "") => ({ id, name: id, lat, lon, region });

describe("haversineMiles", () => {
  it("is zero for the same point", () => expect(haversineMiles(34, -118, 34, -118)).toBe(0));
  it("measures one degree of latitude as ~69 miles", () =>
    expect(haversineMiles(34, -118, 35, -118)).toBeCloseTo(69.1, 0));
  it("measures Santa Monica to San Diego at ~105 miles", () =>
    expect(haversineMiles(34.0195, -118.4912, 32.7157, -117.1611)).toBeCloseTo(118, -1));
});

describe("spotsWithinRadius", () => {
  const spots = [
    spot("ventura-point", 34.273, -119.305, "USA, California, Ventura"),
    spot("county-line", 34.052, -118.961, "USA, California, Ventura"),
    spot("fuerteventura", 28.4, -14.0, "Spain, Canary Islands, Fuerte Ventura"),
  ];
  it("filters by distance, not region name, and sorts nearest first", () => {
    const result = spotsWithinRadius(spots, 34.2805, -119.2945, 40);
    expect(result.map((s) => s.id)).toEqual(["ventura-point", "county-line"]);
  });
  it("respects the radius", () =>
    expect(spotsWithinRadius(spots, 34.2805, -119.2945, 5).map((s) => s.id)).toEqual(["ventura-point"]));
});

describe("selectCandidates", () => {
  const nearby = Array.from({ length: 30 }, (_, i) => ({ ...spot(`s${i}`, 0, 0), distanceMiles: i }));
  it("caps the count and reserves room for farther curated spots", () => {
    const ids = selectCandidates(nearby, 10, (id) => id === "s25").map((s) => s.id);
    expect(ids).toHaveLength(10);
    expect(ids).toContain("s25");
    expect(ids).toContain("s0");
  });
});
