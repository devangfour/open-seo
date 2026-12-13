import { sendRankDropAlerts } from "@/server/email/smtp/rankDropAlerts";
import { isSmtpConfigured } from "@/server/email/smtp/sendSmtpEmail";
import { sendSmtpWeeklyDigests } from "@/server/email/smtp/weeklyDigest";
import { isHostedServerAuthMode } from "@/server/lib/runtime-env";

/** The 5-minute cron's email work for self-hosted installs. Hosted mode sends
 *  through Loops instead, and an install without SMTP sends nothing. */
export async function runSmtpEmailJobs() {
  if ((await isHostedServerAuthMode()) || !(await isSmtpConfigured())) return;
  const results = await Promise.allSettled([
    sendSmtpWeeklyDigests(),
    sendRankDropAlerts(),
  ]);
  for (const result of results)
    if (result.status === "rejected")
      console.error("[smtp] email job failed", result.reason);
}
