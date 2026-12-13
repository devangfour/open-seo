import { runOnce } from "@/server/email/smtp/sendOnce";
import { listProjectRecipients } from "@/server/email/smtp/projectRecipients";
import { sendSmtpEmail } from "@/server/email/smtp/sendSmtpEmail";
import { SmtpEmailRepository } from "@/server/email/smtp/smtpEmailRepository";
import { renderWeeklyDigestEmail } from "@/server/email/smtp/weeklyDigestEmail";
import {
  GscNotConnectedError,
  isExpectedGrantFailure,
} from "@/server/features/gsc/services/GscService";
import { buildWeeklyReport } from "@/server/features/weekly-report/weeklyReportContent";
import { getWeeklyReportWeek } from "@/server/features/weekly-report/weeklyReportWindow";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";

/** Cron entrypoint for self-hosted installs: emails each Search Console
 *  project's weekly report to everyone who can open the project. Runs on
 *  every tick inside the Monday send window (the same one the hosted report
 *  uses); `runOnce` makes each project's week go out once. */
export async function sendSmtpWeeklyDigests(now = new Date()) {
  const week = getWeeklyReportWeek(now);
  const baseUrl = await getOptionalEnvValue("BETTER_AUTH_URL");
  if (!week || !baseUrl) return;

  for (const project of await SmtpEmailRepository.listSearchConsoleProjects()) {
    try {
      await runOnce(`weekly:${week.weekStart}:${project.id}`, async () => {
        const recipients = await listProjectRecipients(project);
        if (recipients.length === 0) return "skipped";
        let report;
        try {
          report = await buildWeeklyReport({
            project,
            week,
            reportUrl: new URL(
              `/p/${project.id}/search-performance?range=last_7_days`,
              baseUrl,
            ).href,
            now,
          });
        } catch (error) {
          // A lost Google grant is the project's owner to fix, not a fault.
          if (
            error instanceof GscNotConnectedError ||
            isExpectedGrantFailure(error)
          )
            return "skipped";
          throw error;
        }
        if (!report) return "skipped";
        const email = renderWeeklyDigestEmail(report);
        const results = await Promise.all(
          recipients.map((to) => sendSmtpEmail({ to, ...email })),
        );
        return results.some(Boolean) ? "sent" : "failed";
      });
    } catch (error) {
      console.error("[smtp] weekly digest failed", {
        projectId: project.id,
        error,
      });
    }
  }
}
