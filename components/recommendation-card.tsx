import Link from "next/link";
import { SaveButton } from "@/components/save-button";
import { timeLabel } from "@/lib/format";
import type { CurrentConditions, MatchLevel, Reason, Recommendation } from "@/types";
import { LinkPending } from "@/components/pending";

export const MATCH_STYLE: Record<MatchLevel, { label: string; className: string }> = {
  great: { label: "Great match", className: "bg-ocean text-sand" },
  good: { label: "Good match", className: "bg-seafoam text-ink" },
  fair: { label: "Fair match", className: "border border-ocean text-ocean" },
  poor: { label: "Poor match", className: "border border-rust text-rust" },
};

const MARK = { positive: "+", negative: "−", unknown: "·" } as const;

export function Reasons({ reasons }: { reasons: Reason[] }) {
  return (
    <ul className="space-y-1 text-sm">
      {reasons.map((r) => (
        <li key={r.text} className={`flex gap-2 ${r.tone === "negative" ? "text-rust" : ""}`}>
          <span aria-hidden className="w-3 shrink-0 text-center font-semibold">{MARK[r.tone]}</span>
          {r.text}
        </li>
      ))}
    </ul>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-ocean/80">{label}</dt>
      <dd className="mt-0.5 font-display text-lg">{value}</dd>
    </div>
  );
}

export function currentStats(c: CurrentConditions) {
  const swell = [c.swellFt !== null && `${c.swellFt} ft`, c.swellPeriodS !== null && `${c.swellPeriodS} s`, c.swellDir]
    .filter(Boolean)
    .join(" · ");
  const wind = [c.windMph !== null && `${c.windMph} mph`, c.windDir].filter(Boolean).join(" ");
  return { swell: swell || "Unavailable", wind: wind || "Unavailable" };
}

export function RecommendationCard({
  rec,
  rank,
  saved,
  query,
}: {
  rec: Recommendation;
  rank: number;
  saved: boolean;
  query: string;
}) {
  const style = MATCH_STYLE[rec.match];
  const now = rec.current && currentStats(rec.current);
  return (
    <article className="card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow">
            No. {rank} · ~{rec.spot.distanceMiles.toFixed(1)} mi straight-line
          </p>
          <h3 className="mt-1 font-display text-2xl text-ocean">
            <Link href={`/spots/${rec.spot.id}${query}`} className="hover:underline">
              {rec.spot.name}
              <LinkPending />
            </Link>
          </h3>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display text-4xl leading-none text-ocean">{rec.compatibility}</p>
          <p className={`mt-2 inline-block px-2 py-0.5 text-xs font-medium ${style.className}`}>{style.label}</p>
        </div>
      </div>

      <dl className="my-4 grid grid-cols-2 gap-4 border-y border-ocean/15 py-4 sm:grid-cols-4">
        <Stat label={rec.basis === "current" ? "Surf now" : "Surf, daily summary"} value={rec.surf} />
        <Stat
          label="OpenSwells quality"
          value={`${rec.forecastRating ?? "n/a"}${rec.forecastScore === null ? "" : ` ${rec.forecastScore}/100`}`}
        />
        {now && <Stat label="Wind now" value={now.wind} />}
        {now && <Stat label="Swell now" value={now.swell} />}
      </dl>
      <p className={`mb-3 text-xs ${rec.stale ? "text-rust" : "text-ocean"}`}>
        {rec.stale
          ? `Out of date: retrieved ${timeLabel(rec.retrievedAt)}. Showing the daily forecast, not current conditions.`
          : rec.basis === "daily"
            ? `Daily outlook (retrieved ${timeLabel(rec.retrievedAt)}): wind and swell detail is only available for current conditions.`
            : `Current conditions as of ${timeLabel(rec.retrievedAt)}.`}
      </p>

      <Reasons reasons={rec.reasons} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/spots/${rec.spot.id}${query}`} className="text-sm font-medium underline">
          7-day forecast →
          <LinkPending />
        </Link>
        <SaveButton spotId={rec.spot.id} saved={saved} />
      </div>
    </article>
  );
}
