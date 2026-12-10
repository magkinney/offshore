/**
 * Structured duration logs, one JSON line per operation. Only a fixed operation
 * name, the duration, the outcome and numeric counts can be logged: never user
 * ids, spot ids, messages, tokens or keys.
 */
export type Operation =
  | "auth.verify"
  | "db.profile.read"
  | "db.profile.write"
  | "db.saved.list"
  | "db.saved.add"
  | "db.saved.remove"
  | "db.rate_limit"
  | "forecast.directory"
  | "forecast.spot"
  | "forecast.batch"
  | "advisor.ranking"
  | "advisor.model"
  | "advisor.total";

export async function timed<T>(
  op: Operation,
  run: () => PromiseLike<T>,
  counts?: (result: T) => Record<string, number>,
): Promise<T> {
  const start = performance.now();
  let outcome: "ok" | "error" = "error";
  let extra: Record<string, number> = {};
  try {
    const result = await run();
    // Supabase reports failures in the result instead of throwing.
    outcome = (result as { error?: unknown } | null)?.error ? "error" : "ok";
    extra = counts?.(result) ?? {};
    return result;
  } finally {
    console.log(JSON.stringify({ event: "timing", op, ms: Math.round(performance.now() - start), outcome, ...extra }));
  }
}
