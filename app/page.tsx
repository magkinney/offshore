import Link from "next/link";
import { Footer, Header } from "@/components/chrome";
import { getUser } from "@/lib/supabase/server";

const STEPS = [
  ["01", "Tell us how you surf", "Skill, board, wave size and how far you will drive."],
  ["02", "We read the forecast", "Live conditions and seven-day outlooks for breaks near you."],
  ["03", "Paddle out", "Ranked spots, with plain reasons for every call, including the bad ones."],
];

export default async function Home() {
  const signedIn = !!(await getUser());
  return (
    <>
      <Header signedIn={signedIn} />
      <main>
        <section className="mx-auto max-w-6xl px-5 pt-20 pb-12 sm:pt-28">
          <p className="eyebrow">Your personal surf advisor · Southern California</p>
          <h1 className="mt-5 max-w-4xl font-display text-6xl leading-[0.95] text-ocean sm:text-8xl">
            Less searching.
            <br />
            <em>More surfing.</em>
          </h1>
          <p className="mt-8 max-w-xl text-lg leading-relaxed">
            Forecast charts tell you what the ocean is doing. OFFSHORE tells you what that means for you,
            and where to go.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link href={signedIn ? "/dashboard" : "/signup"} className="btn">
              {signedIn ? "See today's surf" : "Find your wave"}
            </Link>
            {!signedIn && <Link href="/login" className="btn-quiet">Sign in</Link>}
          </div>
        </section>
        <svg viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden className="block h-28 w-full">
          <path d="M0 80 C200 10 350 10 500 70 S850 150 1200 50 V160 H0Z" fill="var(--color-seafoam)" />
          <path d="M0 110 C250 60 420 150 700 105 S1050 60 1200 100 V160 H0Z" fill="var(--color-slate-blue)" />
          <path d="M0 140 C300 105 500 165 800 130 S1100 125 1200 140 V160 H0Z" fill="var(--color-ocean)" />
        </svg>
        <section className="bg-ocean text-sand">
          <ol className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:grid-cols-3">
            {STEPS.map(([n, title, body]) => (
              <li key={n} className="border-t border-sand/30 pt-4">
                <span className="font-display text-seafoam">{n}</span>
                <h2 className="mt-2 font-display text-2xl">{title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-sand/85">{body}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
      <Footer />
    </>
  );
}
