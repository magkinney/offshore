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

/**
 * Pick which in-radius spots are worth a forecast request.
 *
 * Dense coastlines have dozens of neighbouring peaks, so "nearest N" would make
 * a larger radius change nothing. Up to half the slots go to spots we have
 * curated notes for (nearest first); the rest go to the nearest remaining spots.
 */
export function selectCandidates(
  nearby: NearbySpot[],
  limit: number,
  isPriority: (id: string) => boolean,
): NearbySpot[] {
  const priority = nearby.filter((s) => isPriority(s.id)).slice(0, Math.ceil(limit / 2));
  const chosen = new Set(priority.map((s) => s.id));
  const rest = nearby.filter((s) => !chosen.has(s.id)).slice(0, limit - priority.length);
  return [...priority, ...rest].sort((a, b) => a.distanceMiles - b.distanceMiles);
}
