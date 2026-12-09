# OFFSHORE

**Less searching. More surfing.**

A personal surf advisor: tell it how you surf, and it ranks nearby breaks using live forecasts and explains every call.

## The problem

Forecast apps show swell height, period, direction, wind and ratings, then leave the surfer to work out what it means for *them*. OFFSHORE is for beginner-to-advanced surfers (Southern California first) who want to know where to go and why.

## What works

- Email and password sign-up, sign-in, sign-out, persistent sessions, protected routes
- Surfer profile: location, radius, skill, wave range, board, wave character
- Ranked recommendations from live OpenSwells forecasts, with reasons and a match score
- Day selector (today plus six days) and temporary adjustments that never change the saved profile
- Spot detail with current conditions and a seven-day outlook
- Save and unsave spots
- AI advisor that turns requests ("smaller tomorrow, on my fish") into validated overrides and re-ranks

See [What is not covered](#what-is-not-covered) for the limits of testing.

## Not built

Password reset, account deletion, geocoding or device location, map, conversation history, streaming advisor replies, driving distances, tides, non-Pacific time zones. shadcn/ui was not needed; the few components are plain Tailwind.

## Stack

TypeScript, Next.js 16 (App Router), React 19, Tailwind CSS 4, Supabase (Auth and Postgres), Zod, Anthropic SDK, OpenSwells API, Vitest, PGlite (database tests), pnpm.

## Architecture

```
Browser
  |  pages (Server Components), Server Actions, POST /api/advisor
  v
Next.js
  proxy.ts               refresh session cookie, early redirect
  app/                   pages and thin entry points
  lib/recommendation-service.ts
      geography.ts  ->  openswells.ts  ->  recommendations.ts (pure)
  lib/advisor.ts         model -> validated tool call -> same service
  lib/data.ts            Supabase queries as the signed-in user (RLS)
  v                      v                   v
Supabase              OpenSwells          Anthropic
```

| Path | Responsibility |
|---|---|
| `app/actions.ts` | Server Actions: sign up/in/out, save profile, save/unsave spot |
| `app/dashboard/page.tsx` | Main screen; temporary overrides live in the URL query |
| `app/api/advisor/route.ts` | Auth, input limits, rate limit, error mapping |
| `lib/recommendations.ts` | Scoring weights and caps |
| `lib/openswells.ts` | Validation, timeouts, caching, bounded concurrency |
| `lib/spot-metadata.ts` | Curated break notes |
| `lib/validation.ts` | Zod schemas for forms, overrides and advisor input |
| `supabase/migrations/` | Tables, constraints, RLS, grants, rate-limit function |

**Next.js notes for React developers.** Files in `app/` are Server Components unless they start with `"use client"`, so they can read the database directly. `"use server"` functions are callable from the browser and must treat arguments as untrusted. `proxy.ts` is what earlier versions called middleware.

## Local setup

Requires Node 22.12+ or 24+ (the test runner needs it; the app itself runs on Node 20.9+) and pnpm 10.

```bash
pnpm install
cp .env.example .env.local   # then fill in values
pnpm dev                     # http://localhost:3000
```

| Variable | Required | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes | Publishable (anon) key. Never the secret or service-role key |
| `ANTHROPIC_API_KEY` | for the advisor | Server only |
| `ANTHROPIC_MODEL` | no | Defaults to `claude-haiku-5-5` |

A variable already exported in your shell takes precedence over `.env.local`.

## Database migrations

In the Supabase dashboard open **SQL Editor** and run each file in `supabase/migrations/` once, in filename order:

1. `20261209000000_init.sql`: tables, constraints, row-level security, grants, rate-limit function
2. `20261209150000_tighten_advisor_limits.sql`: lower advisor limits

With the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`. If you applied the first file by hand, mark it as applied before pushing: `supabase migration repair --status applied 20261209000000`.

## Supabase Auth configuration

1. **Authentication → Providers → Email**: enabled, and allow new users to sign up.
2. **Confirm email**: Supabase's built-in mail sender is heavily rate limited and, on default settings, only delivers to your own team's addresses. So that anyone can register, either turn **Confirm email off**, or configure custom SMTP and leave it on.
3. **Authentication → URL Configuration**:
   - Site URL: `https://<your-app>.vercel.app`
   - Redirect URLs: `https://<your-app>.vercel.app/auth/confirm` and `http://localhost:3000/auth/confirm`

## Deploy to Vercel

1. Push the repository to GitHub and import it in Vercel (framework preset: Next.js).
2. Add the four environment variables for Production **before** the first build; `NEXT_PUBLIC_*` values are compiled in.
3. Deploy, then put the production URL into the Supabase settings above.
4. Share the production domain. Preview URLs may be behind Vercel's deployment protection.
5. Set a spend limit in the Anthropic Console.

## Testing

```bash
pnpm test        # unit and database tests
pnpm typecheck
pnpm lint
pnpm build
```

The tests in `tests/` cover distance and radius filtering, distance-band candidate selection, wave-height fit, ranking and score caps, freshness, override merging and validation, invalid API responses, rate-limit retries and partial failures, the advisor tool loop with a scripted model, and, by running the migrations in PGlite with a stand-in `auth` schema, constraints, duplicate saves, cross-user isolation and the rate limits.

### What is not covered

There are no browser tests, and no tests for pages, Server Actions, the advisor route or authentication. Browser checks during development used throwaway scripts that are not in this repository.

Behaviour against a real Anthropic model and a Vercel deployment has not been verified. Check by hand against real services: register two accounts and confirm each sees only its own profile and saved spots; sign out and back in; ask the advisor "I want smaller waves tomorrow and I'm bringing my fish".

## How scoring works

Compatibility (0–100) is OFFSHORE's personal score. It is separate from the OpenSwells quality score, which is one input.

| Factor | Weight |
|---|---|
| Wave height against your range (fades to zero 2 ft outside) | 40 |
| OpenSwells quality score | 25 |
| Skill suitability | 15 |
| Distance (fixed scale, zero at 75 mi, independent of your radius) | 10 |
| Board compatibility | 5 |
| Wave character (skipped if "no preference") | 5 |

Unknown information earns half credit and is labelled unavailable. Caps stop a good total hiding a serious problem:

| Situation | Highest score |
|---|---|
| Above your skill level | 30 |
| Beginner in surf over 4.5 ft | 35 |
| Height 2 ft or more outside your range | 40 |
| More than 1 ft over your maximum | 44 |
| Beginner at a spot with unknown suitability | 59 |
| Forecast quality under 20 | 59 |
| Forecast quality under 35 | 74 |
| Unknown suitability (intermediate and advanced) | 74 |

Great is 75+, good 60+, fair 45+, otherwise poor.

Wave labels (approximate feet): ankle 0–1, knee 1–2, waist 2–3, chest 3–4.5, head 4.5–6, overhead 6–9, double overhead 9+.

## Decisions and tradeoffs

- **The model never ranks.** It reads retrieved data and may call one tool; the deterministic engine does the ranking. Skill level cannot be overridden by chat because it drives safety caps.
- **Overrides live in the URL.** No client state store; reset is a link, and nothing is written to the database.
- **12 candidates per search**, dealt across distance bands (15, 30, 60, 100 miles and beyond), curated spots first within each. A wider radius reaches farther coast without more requests.
- **Caching.** Next's data cache holds forecasts for 30 minutes and the directory for 24 hours. Only public data goes through it. It is stale-while-revalidate, so the first visitor after expiry can see older data. Retrieval times are shown, and readings over 90 minutes old are not scored or labelled as current.
- **Rate limits upstream.** Three requests at a time; one retry on 429 or 503, honouring `Retry-After` up to 3 seconds.
- **Cache Components is disabled** to keep one simple caching model.
- **Authorization is in the database.** The app uses the publishable key with the user's session; there is no service-role key.
- **Rate limiting in Postgres** (5 per 10 minutes and 20 per day per user, 100 per day overall) so it survives serverless restarts without another service.

## Known limitations

- Spot notes in `lib/spot-metadata.ts` are general surf knowledge written during development, **not verified** by a local source. They are labelled unverified in the app. Other spots are marked unknown, including some that duplicate or neighbour a listed one.
- "Today" uses US Pacific time.
- Distances are straight-line, so a spot across water or a headland can look closer than it is.
- The spot directory contains near-duplicate and unevenly named entries.
- A request counts against the advisor limit even if the model call then fails. A user can burn their own quota by calling the database function directly, and many accounts could exhaust the overall daily cap.
- With a cold cache and a slow upstream, the dashboard can take several seconds (6 s timeout per request, 3 at a time).

## Future improvements

Password reset, verified spot metadata, tide and hourly data, map view, per-location time zones, geocoding for international users, streaming advisor replies, browser tests in CI.
