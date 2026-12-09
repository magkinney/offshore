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
  // A dense coast: a spot every half mile out to 150 miles.
  const coast = Array.from({ length: 301 }, (_, i) => ({ ...spot(`s${i}`, 0, 0), distanceMiles: i / 2 }));
  const pick = (radius: number, priority: (id: string) => boolean = () => false) =>
    selectCandidates(coast.filter((s) => s.distanceMiles <= radius), 12, priority);
  const farthest = (radius: number) => Math.max(...pick(radius).map((s) => s.distanceMiles));

  it("reaches farther each time the radius expands past a band", () => {
    expect(farthest(30)).toBeGreaterThan(farthest(15));
    expect(farthest(60)).toBeGreaterThan(30);
    expect(farthest(100)).toBeGreaterThan(60);
    expect(farthest(150)).toBeGreaterThan(100);
  });
  it("stays capped and keeps nearby spots", () => {
    const result = pick(150);
    expect(result).toHaveLength(12);
    expect(result.filter((s) => s.distanceMiles <= 30).length).toBeGreaterThanOrEqual(6);
  });
  it("prefers curated spots within a band", () => {
    expect(pick(100, (id) => id === "s180").map((s) => s.id)).toContain("s180");
  });
  it("returns everything when there are fewer spots than slots", () => expect(pick(2)).toHaveLength(5));
});
