/** Display helpers. Dates are calendar strings, so format them in UTC to avoid shifting. */
export function dayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "numeric",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

export function timeLabel(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Los_Angeles",
    timeZoneName: "short",
  }).format(new Date(iso));
}

export interface Gaps {
  unavailable: number;
  rateLimited: number;
  failed: number;
}

/** Say why spots are missing; "no forecast" and "could not load" are different things. */
export function describeGaps({ unavailable, rateLimited, failed }: Gaps): string {
  return [
    unavailable > 0 && `${unavailable} had no forecast available`,
    rateLimited > 0 && `${rateLimited} could not be loaded because OpenSwells is limiting requests`,
    failed > 0 && `${failed} failed to load`,
  ]
    .filter(Boolean)
    .join("; ");
}
