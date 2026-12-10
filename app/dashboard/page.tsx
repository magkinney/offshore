import Link from "next/link";
import { redirect } from "next/navigation";
import { AdjustForm } from "@/components/adjust-form";
import { Advisor } from "@/components/advisor";
import { Footer, Header } from "@/components/chrome";
import { RecommendationCard } from "@/components/recommendation-card";
import { getProfile, listSavedSpotIds } from "@/lib/data";
import { dayLabel, describeGaps, timeLabel } from "@/lib/format";
import { fetchDirectory, ForecastRateLimitError } from "@/lib/openswells";
import { changedPreferences, parseOverrides, toQueryString } from "@/lib/overrides";
import { getRecommendations } from "@/lib/recommendation-service";
import { requireUser } from "@/lib/supabase/server";
import { describeRange } from "@/lib/wave-height";
import { LinkPending } from "@/components/pending";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase, user } = await requireUser();
  const [saved, savedIds] = await Promise.all([
    getProfile(supabase, user.id),
    listSavedSpotIds(supabase, user.id),
  ]);
  if (!saved) redirect("/profile");

  const overrides = parseOverrides(await searchParams);
  const [{ result, rateLimited }, directory] = await Promise.all([
    getRecommendations(saved, overrides)
      .then((result) => ({ result, rateLimited: false }))
      .catch((error) => {
        console.error("Recommendations failed:", error);
        return { result: null, rateLimited: error instanceof ForecastRateLimitError };
      }),
    fetchDirectory().catch(() => []),
  ]);

  const profile = result?.profile ?? saved;
  const recs = result?.recommendations ?? [];
  const changed = changedPreferences(saved, overrides);
  const query = toQueryString(overrides);
  const oldest = recs.map((r) => r.retrievedAt).sort()[0];
  const names = new Map(directory.map((s) => [s.id, s.name]));

  return (
    <>
      <Header signedIn />
      <main className="mx-auto w-full max-w-6xl px-5 py-8">
        <p className="eyebrow">{profile.location} · within {profile.search_radius_miles} mi</p>
        <h1 className="mt-2 font-display text-4xl text-ocean sm:text-5xl">Where to surf, {profile.display_name}.</h1>
        <p className="mt-3 text-sm">
          <span className="capitalize">{profile.skill_level}</span> · {profile.board_type} ·{" "}
          {describeRange(profile.preferred_min_wave_height, profile.preferred_max_wave_height)} ·{" "}
          {profile.wave_preference.replace("-", " ")}
          <Link href="/profile" className="ml-3 underline">Edit profile<LinkPending /></Link>
        </p>

        <a href="#advisor" className="mt-2 inline-block text-sm font-medium underline lg:hidden">Ask the advisor ↓</a>

        {changed.length > 0 && (
          <div role="status" className="mt-5 flex flex-wrap items-center justify-between gap-3 border border-ocean bg-seafoam/50 px-4 py-3 text-sm">
            <p>
              <strong>Temporary preferences in use</strong> ({changed.join(", ")}). Your
              saved profile is unchanged.
            </p>
            <Link href="/dashboard" className="btn-quiet">Reset to my profile<LinkPending /></Link>
          </div>
        )}

        {result && result.dates.length > 0 && (
          <nav aria-label="Forecast day" className="mt-6 flex gap-1 overflow-x-auto border-b border-ocean/20">
            {result.dates.map((d) => (
              <Link
                key={d}
                href={`/dashboard${toQueryString({ ...overrides, date: d })}`}
                scroll={false}
                aria-current={d === result.date ? "date" : undefined}
                className={`shrink-0 border-b-2 px-4 py-2 text-sm font-medium ${d === result.date ? "border-ocean text-ocean" : "border-transparent hover:border-ocean/40"}`}
              >
                {dayLabel(d, result.today)}
                <LinkPending />
              </Link>
            ))}
          </nav>
        )}

        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_22rem]">
          <section aria-label="Recommendations" className="space-y-4">
            <AdjustForm key={query} profile={profile} overrides={overrides} />

            {recs.length > 0 && (
              <p className="text-sm text-ocean">Forecast data retrieved {timeLabel(oldest)} or later.</p>
            )}
            {recs.some((r) => r.stale) && (
              <p role="status" className="border-l-4 border-rust bg-paper px-4 py-3 text-sm">
                <strong>Some forecast data is out of date.</strong> It is not shown as current. Reload in a
                moment for a newer forecast.
              </p>
            )}

            {!result && (
              <Empty title={rateLimited ? "The forecast service is limiting requests." : "The forecast service is not responding."}>
                We could not load live data from OpenSwells, and we will not guess. Try again in a few minutes.
              </Empty>
            )}
            {result && recs.length === 0 && (
              <Empty
                title={
                  result.nearbyCount === 0
                    ? "No surf spots in range."
                    : result.gaps.rateLimited > 0
                      ? "The forecast service is limiting requests."
                      : result.gaps.failed > 0
                        ? "Forecasts could not be loaded."
                        : "No forecasts for those spots."
                }
              >
                {result.nearbyCount === 0
                  ? "Widen your search radius or pick a different location."
                  : `We checked ${result.checkedCount} spots: ${describeGaps(result.gaps) || "none had a forecast for that day"}.`}
              </Empty>
            )}
            {recs.length > 0 && recs.every((r) => r.match === "poor") && (
              <p className="border-l-4 border-rust bg-paper px-4 py-3 text-sm">
                <strong>Honestly, nothing lines up well {result!.date === result!.today ? "right now" : "that day"}.</strong>{" "}
                These are ranked least-bad first. Consider another day or a wider radius.
              </p>
            )}
            {recs.map((rec, i) => (
              <RecommendationCard key={rec.spot.id} rec={rec} rank={i + 1} query={query} saved={savedIds.includes(rec.spot.id)} />
            ))}
            {result && recs.length > 0 && (
              <p className="text-xs text-ocean">
                Checked {result.checkedCount} of {result.nearbyCount} spots in range, spread across distances.
                {describeGaps(result.gaps) && ` Of those, ${describeGaps(result.gaps)}.`}
              </p>
            )}
          </section>

          <aside className="space-y-6">
            <div id="advisor"><Advisor overrides={overrides} /></div>
            <section className="card p-5">
              <h2 className="font-display text-xl text-ocean">Saved spots</h2>
              {savedIds.length === 0 ? (
                <p className="mt-2 text-sm">Star a spot to keep it here.</p>
              ) : (
                <ul className="mt-2 divide-y divide-ocean/15">
                  {savedIds.map((id) => (
                    <li key={id}>
                      <Link href={`/spots/${id}`} className="block py-2 text-sm hover:underline">
                        {names.get(id) ?? id}
                        <LinkPending />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}

function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card px-6 py-12 text-center">
      <h2 className="font-display text-2xl text-ocean">{title}</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm">{children}</p>
    </div>
  );
}
