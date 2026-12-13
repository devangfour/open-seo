import { describeError } from "@/server/lib/errors";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";

const SEND_TIMEOUT_MS = 20_000;

export type SmtpEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

/** Whether this install sends email: the standalone stack sets
 *  MAIL_GATEWAY_URL and MAIL_GATEWAY_SECRET when SMTP is configured. */
export async function isSmtpConfigured() {
  return Boolean(
    (await getOptionalEnvValue("MAIL_GATEWAY_URL")) &&
    (await getOptionalEnvValue("MAIL_GATEWAY_SECRET")),
  );
}

/** Sends one email through the mail gateway sidecar. False when email is not
 *  configured or the send failed; never throws, so a mail problem cannot fail
 *  the cron tick that asked for it. */
export async function sendSmtpEmail(email: SmtpEmail): Promise<boolean> {
  const url = await getOptionalEnvValue("MAIL_GATEWAY_URL");
  const secret = await getOptionalEnvValue("MAIL_GATEWAY_SECRET");
  if (!url || !secret) return false;
  try {
    const response = await fetch(new URL("/send", url), {
      method: "POST",
      headers: { "content-type": "application/json", "x-mail-secret": secret },
      body: JSON.stringify(email),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error(`[smtp] gateway answered ${response.status}`);
      return false;
    }
    return true;
  } catch (error) {
    console.error(`[smtp] send failed: ${describeError(error)}`);
    return false;
  }
}
