import { sort } from "remeda";
import { runOnce } from "@/server/email/smtp/sendOnce";
import { listProjectRecipients } from "@/server/email/smtp/projectRecipients";
import {
  renderRankDropEmail,
  type RankDrop,
} from "@/server/email/smtp/rankDropEmail";
import { sendSmtpEmail } from "@/server/email/smtp/sendSmtpEmail";
import { SmtpEmailRepository } from "@/server/email/smtp/smtpEmailRepository";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";

// A run is looked at for this long after it completes, so a tick that fails
// (or an SMTP outage) is retried by the ticks after it.
const LOOKBACK_MS = 2 * 60 * 60_000;
// Positions lost between two checks that count as a drop.
const MIN_DROP = 3;

type RunPositions = Awaited<
  ReturnType<typeof SmtpEmailRepository.listRunPositions>
>;

function findDrops(previous: RunPositions, current: RunPositions): RankDrop[] {
  const before = new Map(
    previous.map((row) => [
      `${row.trackingKeywordId}:${row.device}`,
      row.position,
    ]),
  );
  const drops: RankDrop[] = [];
  for (const row of current) {
    const was = before.get(`${row.trackingKeywordId}:${row.device}`);
    // Not ranking before is not something that can drop.
    if (was == null) continue;
    if (row.position === null || row.position - was >= MIN_DROP) {
      drops.push({
        keyword: row.keyword,
        device: row.device,
        from: was,
        to: row.position,
      });
    }
  }
  // Keywords that left the range first, then the biggest falls.
  return sort(
    drops,
    (a, b) =>
      Number(b.to === null) - Number(a.to === null) ||
      (b.to ?? 0) - b.from - ((a.to ?? 0) - a.from),
  );
}

/** Cron entrypoint for self-hosted installs: after a scheduled rank check
 *  completes, emails everyone who can open the project the keywords that lost
 *  3 or more positions, or left the tracked range, since the check before it.
 *  `runOnce` sends one email per run. */
export async function sendRankDropAlerts(now = new Date()) {
  const baseUrl = await getOptionalEnvValue("BETTER_AUTH_URL");
  if (!baseUrl) return;
  const since = new Date(now.getTime() - LOOKBACK_MS).toISOString();

  for (const run of await SmtpEmailRepository.listCompletedRunsSince(since)) {
    try {
      const { completedAt } = run;
      if (!completedAt) continue;
      await runOnce(`rank-drop:${run.runId}`, async () => {
        const previousRunId = await SmtpEmailRepository.getPreviousRunId(
          run.configId,
          completedAt,
        );
        if (!previousRunId) return "skipped";
        const drops = findDrops(
          await SmtpEmailRepository.listRunPositions(previousRunId),
          await SmtpEmailRepository.listRunPositions(run.runId),
        );
        if (drops.length === 0) return "skipped";
        const recipients = await listProjectRecipients({
          id: run.projectId,
          organizationId: run.organizationId,
        });
        if (recipients.length === 0) return "skipped";

        const email = renderRankDropEmail({
          projectName: run.projectName,
          domain: run.domain,
          serpDepth: run.serpDepth,
          drops,
          trackerUrl: new URL(
            `/p/${run.projectId}/rank-tracking/${run.configId}`,
            baseUrl,
          ).href,
        });
        const results = await Promise.all(
          recipients.map((to) => sendSmtpEmail({ to, ...email })),
        );
        return results.some(Boolean) ? "sent" : "failed";
      });
    } catch (error) {
      console.error("[smtp] rank drop alert failed", {
        runId: run.runId,
        error,
      });
    }
  }
}
