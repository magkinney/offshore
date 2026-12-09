/**
 * Approximate face-height bands in feet. Surf height naming is informal and
 * varies by coast; these are the ranges OFFSHORE uses everywhere.
 */
export const WAVE_BANDS = [
  { key: "ankle", label: "Ankle-high", min: 0, max: 1 },
  { key: "knee", label: "Knee-high", min: 1, max: 2 },
  { key: "waist", label: "Waist-high", min: 2, max: 3 },
  { key: "chest", label: "Chest-high", min: 3, max: 4.5 },
  { key: "head", label: "Head-high", min: 4.5, max: 6 },
  { key: "overhead", label: "Overhead", min: 6, max: 9 },
  { key: "double", label: "Double overhead+", min: 9, max: 20 },
] as const;

export function describeRange(min: number, max: number): string {
  return `${min}–${max} ft`;
}
