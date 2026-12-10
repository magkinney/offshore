import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Footer, Header } from "@/components/chrome";
import { currentStats, MATCH_STYLE, Reasons, Stat } from "@/components/recommendation-card";
import { SaveButton } from "@/components/save-button";
import { getProfile, listSavedSpotIds } from "@/lib/data";
import { dayLabel, timeLabel } from "@/lib/format";
import { haversineMiles } from "@/lib/geography";
import { fetchDirectory, fetchForecast, ForecastRateLimitError } from "@/lib/openswells";
import { applyOverrides, parseOverrides, toQueryString } from "@/lib/overrides";
import { availableDates, pacificToday } from "@/lib/recommendation-service";
import { conditionsFor, isStale, scoreSpot } from "@/lib/recommendations";
import { SPOT_METADATA } from "@/lib/spot-metadata";
import { requireUser } from "@/lib/supabase/server";
import { spotIdSchema } from "@/lib/validation";
import { LinkPending } from "@/components/pending";
import { timed } from "@/lib/timing";

export default async function SpotPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase, user } = await requireUser();
  // Independent reads start together. The directory is only awaited after the redirect check.
  const directory = fetchDirectory();
  directory.catch(() => {}); // handled where it is awaited below
  const [saved, savedIds] = await Promise.all([
    getProfile(supabase, user.id),
    listSavedSpotIds(supabase, user.id),
  ]);
  if (!saved) redirect("/profile");

  const id = spotIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const spot = (await directory).find((s) => s.id === id.data);
  if (!spot) notFound();

  const overrides = parseOverrides(await searchParams);
  const profile = applyOverrides(saved, overrides);
  const { forecast, problem } = await timed("forecast.spot", () => fetchForecast(spot.id))
    .then((forecast) => ({ forecast, problem: "No forecast is available for this spot." }))
    .catch((error) => ({
      forecast: null,
      problem:
        error instanceof ForecastRateLimitError
          ? "OpenSwells is limiting requests right now. Try again in a few minutes."
          : "The forecast could not be loaded. Try again shortly.",
    }));
  const nearby = { ...spot, distanceMiles: haversineMiles(profile.latitude, profile.longitude, spot.lat, spot.lon) };
  const meta = SPOT_METADATA[spot.id];

  const today = pacificToday();
  const dates = forecast ? availableDates(new Map([[spot.id, forecast]]), today) : [];
  const date = overrides.date && dates.includes(overrides.date) ? overrides.date : dates[0];
  const conditions = forecast && date ? conditionsFor(forecast, date, today) : null;
  const result = conditions ? scoreSpot(profile, nearby, conditions) : null;

  return (
    <>
      <Header signedIn />
      <main className="mx-auto w-full max-w-3xl px-5 py-8">
        <Link href={`/dashboard${toQueryString(overrides)}`} className="text-sm underline">← All recommendations<LinkPending /></Link>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">{spot.region} · ~{nearby.distanceMiles.toFixed(1)} mi straight-line</p>
            <h1 className="mt-2 font-display text-5xl text-ocean">{spot.name}</h1>
            <p className="mt-2 text-sm">
              {meta
                ? `Unverified OFFSHORE notes: ${meta.breakType.toLowerCase()}, often ${meta.character}, ${meta.minSkill} and up. Not safety guidance.`
                : "Break type, skill level and board suitability are unknown for this spot."}
            </p>
          </div>
          <SaveButton spotId={spot.id} saved={savedIds.includes(spot.id)} />
        </div>

        {!forecast ? (
          <p className="card mt-8 p-8 text-center text-sm">{problem}</p>
        ) : (
          <>
            {forecast.current && (
              <section className="card mt-8 p-6">
                <h2 className="eyebrow">
                  {isStale(forecast.retrievedAt) ? "Last retrieved conditions (out of date)" : "Current conditions"} ·{" "}
                  {timeLabel(forecast.retrievedAt)}
                </h2>
                <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <Stat label="Surf" value={forecast.current.surf} />
                  <Stat label="OpenSwells quality" value={`${forecast.current.rating ?? "n/a"} ${forecast.current.score ?? ""}`} />
                  <Stat label="Wind" value={currentStats(forecast.current).wind} />
                  <Stat label="Swell" value={currentStats(forecast.current).swell} />
                </dl>
              </section>
            )}

            {result && date && (
              <section className="card mt-4 p-6">
                <div className="flex items-center justify-between">
                  <h2 className="eyebrow">
                    Your match · {dayLabel(date, today)} · {conditions!.basis === "current" ? "current conditions" : "daily summary"}
                  </h2>
                  <p className="flex items-center gap-3">
                    <span className="font-display text-3xl text-ocean">{result.compatibility}</span>
                    <span className={`px-2 py-0.5 text-xs font-medium ${MATCH_STYLE[result.match].className}`}>
                      {MATCH_STYLE[result.match].label}
                    </span>
                  </p>
                </div>
                <div className="mt-4"><Reasons reasons={result.reasons} /></div>
              </section>
            )}

            <section className="mt-8">
              <h2 className="font-display text-2xl text-ocean">Seven-day daily summaries</h2>
              <p className="mt-1 text-sm">
                Each row summarises a whole day, so today&apos;s row and its match can differ from current conditions.
              </p>
              <div className="card mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-ocean/20 text-xs uppercase tracking-wider">
                    <tr>{["Day", "Surf", "Quality", "Match"].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-ocean/15">
                    {forecast.days.map((d) => {
                      const s = scoreSpot(profile, nearby, { basis: "daily", surf: d.surf, heightFt: d.heightFt, score: d.score, rating: d.condition });
                      return (
                        <tr key={d.date}>
                          <th scope="row" className="px-4 py-3 font-medium">
                            {d.day}
                            {d.date === today && <span className="block text-xs font-normal">Today, whole day</span>}
                          </th>
                          <td className="px-4 py-3">{d.surf}</td>
                          <td className="px-4 py-3">{d.condition ?? "n/a"} {d.score ?? ""}</td>
                          <td className="px-4 py-3">{s.compatibility} · {s.match}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-ocean">Retrieved {timeLabel(forecast.retrievedAt)}. {forecast.attribution}</p>
            </section>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
