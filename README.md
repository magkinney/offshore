# OFFSHORE

**Less searching. More surfing.**

A personalized surf advisor that combines live forecasts, individual surfing preferences, and conversational AI to help surfers decide where to surf.

**Live application:** [OFFSHORE](https://offshore-surf.vercel.app)
**Demo video:** Coming soon

## Why I Built This

As someone who loves surfing and traveling, I often find myself comparing forecasts across multiple surf spots to figure out which waves are best suited to my skill level, board, and preferences.

Traditional forecast apps tell you what the ocean is doing, but not necessarily which waves are right for you.

I built OFFSHORE to make that decision easier and spend more time in the water.

## Features

- Real user registration, authentication, and persistent sessions
- Personalized surfer profiles
- Live surf forecasts and seven-day outlooks
- Geographic search and personalized surf spot rankings
- Recommendation scores with explanations
- Save and unsave favorite surf spots
- AI advisor that interprets natural language and updates recommendations
- Temporary preference adjustments without modifying saved profiles

## Tech Stack

- **Frontend:** React, Next.js, TypeScript, Tailwind CSS
- **Backend:** Next.js Server Actions and Route Handlers
- **Database & Authentication:** Supabase, PostgreSQL
- **AI:** Anthropic SDK
- **Forecasts:** OpenSwells API
- **Validation:** Zod
- **Testing:** Vitest, PGlite
- **Deployment:** Vercel

## Local Setup

Requires Node.js 22.12+ and pnpm 10.

```bash
git clone https://github.com/magkinney/offshore.git
cd offshore
pnpm install
cp .env.example .env.local
```

Configure the following environment variables:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=claude-haiku-5-5
```

The Anthropic API key is only required for the AI advisor. The recommendation dashboard works independently.

### Database Setup

Create a Supabase project and apply both SQL migrations in `supabase/migrations/` in chronological order.

Alternatively, use the Supabase CLI:

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

Enable email/password authentication and new user registration. Disable email confirmation for the prototype or configure custom SMTP.

If deploying, configure the production Site URL and allowed authentication redirect URLs in Supabase.

### Run Locally

```bash
pnpm dev
```

Open http://localhost:3000.

## Engineering Decisions

- **Deterministic recommendations:** The application ranks spots using wave height, forecast quality, skill level, distance, board compatibility, and wave preferences. The AI interprets requests rather than controlling the ranking.
- **AI tool calling:** Natural language requests become validated temporary preferences that trigger the recommendation engine.
- **Geographic filtering:** Haversine distance calculations and distance-band candidate selection provide broader geographic coverage while limiting forecast requests.
- **Performance and reliability:** Public forecasts are cached for 30 minutes, with bounded concurrency, timeouts, rate-limit handling, and partial failure support. Stale conditions are explicitly identified.
- **Security:** Supabase row-level security enforces user data isolation. AI credentials remain server-side.
- **Cost controls:** Database-backed rate limiting allows five advisor requests per ten minutes, twenty per user per day, and one hundred globally per day.
- **Architecture:** A single full-stack Next.js application minimizes deployment complexity while keeping business logic independently testable.

### Recommendation Scoring

| Factor | Weight |
| --- | ---: |
| Wave height | 40 |
| Forecast quality | 25 |
| Skill suitability | 15 |
| Distance | 10 |
| Board compatibility | 5 |
| Wave character | 5 |

Additional scoring caps prevent significant mismatches or unknown skill suitability from receiving misleadingly high recommendations.

Compatibility scores are product heuristics, not safety guarantees.

## Testing

```bash
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

Development verification:

- 59 passing automated tests
- 21 passing scripted browser scenarios
- Type checking and linting passed
- Production build passed

Tests cover recommendation logic, geographic filtering, preference overrides, API validation, partial failures, rate limiting, database constraints, and user isolation.

Scripted browser testing used live OpenSwells forecasts with a local Supabase stand-in and scripted AI responses.

Hosted authentication, real AI tool calling, and production deployment require separate end-to-end verification.

## Post-Timebox Performance Improvements

Made after the two-hour assessment build; the sections above describe that original implementation.

- Functions run in `pdx1`, next to the Supabase database (`vercel.json`).
- Saving a spot uses `refresh()`, which no longer expires the shared forecast cache.
- Save and Unsave are optimistic, roll back on failure, and ignore repeat clicks.
- Loading skeletons and pending indicators; ranking updates no longer reload the page.
- Independent reads run in parallel, and the spot directory is read once per render.
- Database, forecast and advisor durations are logged as JSON (`"event":"timing"`) with no user data.

**Local benchmarks, not production results.** Local production builds with live forecasts, a stand-in database with 70 ms of added delay and a fake AI model; medians in milliseconds.

| Measurement | Before | After |
| --- | ---: | ---: |
| Save: star changes | 846 | 47 |
| Save: server action completes | 845 | 461 |
| OpenSwells requests per Save | 14 | 0 |
| Day switch: content updated | 412 | 316 |
| Update ranking: content updated | 483 | 321 |
| Dashboard server response | 355 | 274 |
| Spot page server response | 334 | 253 |
| Dashboard load in the browser | 447 | 446 |

The effect of the region change and real AI latency have not been measured. Verification after this work: 74 automated tests and 57 scripted browser checks passed. The benchmark and browser scripts were temporary and are not in the repository.

## Limitations & Future Improvements

Built within a two-hour timebox, OFFSHORE prioritizes a functional end-to-end experience over production completeness.

- Curated surf spot metadata is not independently verified.
- Location selection currently focuses on Southern California.
- Distances are straight-line rather than driving distances.
- Forecast dates use Pacific time.
- Conversation history is not persisted across reloads.

Future improvements include verified spot metadata, hourly forecasts, tides, interactive maps, international location support, password recovery, account management, and persistent conversation history.

## Acknowledgments

Forecast data provided by [OpenSwells](https://openswells.com), using NOAA GFS-Wave and NWPS forecast models.