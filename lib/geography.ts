import type { NearbySpot, Spot } from "@/types";

const EARTH_RADIUS_MILES = 3958.8;

/** Great-circle (straight-line, not driving) distance using the Haversine formula. */
export function haversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** All spots within the radius, nearest first. */
export function spotsWithinRadius(
  spots: Spot[],
  lat: number,
  lon: number,
  radiusMiles: number,
): NearbySpot[] {
  return spots
    .map((s) => ({ ...s, distanceMiles: haversineMiles(lat, lon, s.lat, s.lon) }))
    .filter((s) => s.distanceMiles <= radiusMiles)
    .sort((a, b) => a.distanceMiles - b.distanceMiles);
}

/** Upper edge of each band in miles. */
export const DISTANCE_BANDS_MILES = [15, 30, 60, 100, Infinity];

/**
 * Pick which in-radius spots are worth a forecast request.
 *
 * Dense coastlines have dozens of neighbouring peaks, so slots are dealt round
 * robin across distance bands, nearest band first. Widening the radius therefore
 * reaches farther coast while the total stays capped. Within a band, spots with
 * curated notes go first, then the nearest.
 */
export function selectCandidates(
  nearby: NearbySpot[],
  limit: number,
  isPriority: (id: string) => boolean,
): NearbySpot[] {
  const bands = DISTANCE_BANDS_MILES.map((upper, i) => {
    const lower = DISTANCE_BANDS_MILES[i - 1] ?? -1;
    return nearby
      .filter((s) => s.distanceMiles > lower && s.distanceMiles <= upper)
      .sort((a, b) => Number(isPriority(b.id)) - Number(isPriority(a.id)) || a.distanceMiles - b.distanceMiles);
  });
  const chosen: NearbySpot[] = [];
  while (chosen.length < limit && bands.some((band) => band.length > 0)) {
    for (const band of bands) {
      const next = chosen.length < limit ? band.shift() : undefined;
      if (next) chosen.push(next);
    }
  }
  return chosen.sort((a, b) => a.distanceMiles - b.distanceMiles);
}
