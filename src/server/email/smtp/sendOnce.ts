import { getCachedStrict, setCached } from "@/server/lib/r2-cache";

// Sent and skipped mails are remembered well past any lookback or send window.
const DONE_TTL_SECONDS = 35 * 24 * 60 * 60;
// A claim outlives one slow run; a failure backs off before the next tick
// tries again, so a broken SMTP account is not hit every 5 minutes.
const CLAIM_TTL_SECONDS = 15 * 60;
const RETRY_AFTER_FAILURE_SECONDS = 20 * 60;

export type SendOutcome = "sent" | "skipped" | "failed";

/** Runs `job` at most once per `key`, using the R2 cache so no table is
 *  needed. A marker is written before the job (so overlapping ticks skip it)
 *  and replaced with the outcome: sent and skipped stay for 35 days, a failure
 *  frees the key again after a short wait. Not atomic across Workers, which is
 *  fine for a 5-minute cron whose runs take seconds. */
export async function runOnce(
  key: string,
  job: () => Promise<SendOutcome>,
): Promise<SendOutcome | "already-handled"> {
  const cacheKey = `smtp-email:${key}`;
  if ((await getCachedStrict(cacheKey)) !== null) return "already-handled";
  await setCached(cacheKey, { status: "sending" }, CLAIM_TTL_SECONDS);
  let outcome: SendOutcome;
  try {
    outcome = await job();
  } catch (error) {
    console.error("[smtp] job failed", { key, error });
    outcome = "failed";
  }
  await setCached(
    cacheKey,
    { status: outcome },
    outcome === "failed" ? RETRY_AFTER_FAILURE_SECONDS : DONE_TTL_SECONDS,
  );
  return outcome;
}
