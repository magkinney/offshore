import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { AdvisorError, askAdvisor } from "@/lib/advisor";
import { getProfile } from "@/lib/data";
import { ForecastRateLimitError } from "@/lib/openswells";
import { getUser } from "@/lib/supabase/server";
import { advisorRequestSchema } from "@/lib/validation";
import { timed } from "@/lib/timing";

export const maxDuration = 60;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const session = await getUser();
  if (!session) return fail("Please sign in again.", 401);

  const raw = await request.text();
  if (raw.length > 20_000) return fail("That request is too large.", 413);
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return fail("Invalid request.", 400);
  }
  const body = advisorRequestSchema.safeParse(json);
  if (!body.success) return fail("Messages must be 1–500 characters.", 400);

  if (!process.env.ANTHROPIC_API_KEY) {
    return fail("The advisor is not configured. Your recommendations still work.", 503);
  }
  const profile = await getProfile(session.supabase, session.user.id);
  if (!profile) return fail("Complete your profile first.", 409);

  const limit = await timed("db.rate_limit", () => session.supabase.rpc("consume_advisor_request"));
  if (limit.error) {
    console.error("Rate limit check failed:", limit.error.message);
    return fail("The advisor is temporarily unavailable.", 503); // fail closed to protect spend
  }
  if (!limit.data) return fail("Advisor limit reached. Try again in a few minutes.", 429);

  try {
    return NextResponse.json(await timed("advisor.total", () => askAdvisor({ profile, ...body.data })), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("Advisor failed:", error instanceof Error ? error.message : error);
    if (error instanceof AdvisorError) return fail(error.message, 502);
    if (error instanceof ForecastRateLimitError) {
      return fail("The forecast service is limiting requests. Try again in a few minutes.", 503);
    }
    if (error instanceof Anthropic.RateLimitError) return fail("The advisor is busy. Try again shortly.", 429);
    // Bad key, exhausted credit, unknown model, outage: same honest message.
    return fail("The advisor is unavailable right now. Your recommendations still work.", 503);
  }
}
