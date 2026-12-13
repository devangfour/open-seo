/* oxlint-disable typescript/no-unsafe-assignment, typescript/no-unsafe-member-access, typescript/no-unsafe-call, typescript/no-unsafe-return, typescript/no-unsafe-argument, typescript/no-floating-promises -- plain Node sidecar outside the app's typed build, like scripts/ */
// A tiny SMTP sidecar for the standalone stack. The app cannot open SMTP
// sockets from its runtime, so it posts messages here instead. It is reachable
// only inside the Compose network (no published port) and every request must
// carry the shared secret, so it is not an open relay.
import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { pathToFileURL } from "node:url";

const MAX_BODY_BYTES = 512 * 1024;
const MAX_FIELD_CHARS = { subject: 998, html: 400_000, text: 200_000 };
const EMAIL_PATTERN = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;

function secretMatches(supplied, expected) {
  const a = Buffer.from(String(supplied ?? ""));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The message to send, or null when the payload is not acceptable. */
export function parseMessage(value) {
  if (!value || typeof value !== "object") return null;
  const { to, subject, html, text } = value;
  if (
    typeof to !== "string" ||
    to.length > 254 ||
    !EMAIL_PATTERN.test(to) ||
    typeof subject !== "string" ||
    subject.length === 0 ||
    /[\r\n]/.test(subject)
  )
    return null;
  for (const [name, field] of Object.entries({ subject, html, text }))
    if (typeof field !== "string" || field.length > MAX_FIELD_CHARS[name])
      return null;
  return { to, subject, html, text };
}

async function readBody(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** `transport` is a nodemailer transport; `from` the envelope sender. */
export function createGateway({ secret, transport, from }) {
  if (typeof secret !== "string" || secret.length < 32)
    throw new Error("MAIL_GATEWAY_SECRET must be at least 32 characters");
  return createServer(async (request, response) => {
    if (
      request.method !== "POST" ||
      request.url !== "/send" ||
      !secretMatches(request.headers["x-mail-secret"], secret)
    ) {
      response.writeHead(404).end();
      return;
    }
    if (!transport) {
      response.writeHead(503).end("SMTP is not configured");
      return;
    }
    let message = null;
    try {
      const body = await readBody(request);
      message = body === null ? null : parseMessage(JSON.parse(body));
    } catch {
      message = null;
    }
    if (!message) {
      response.writeHead(400).end("Invalid message");
      return;
    }
    try {
      await transport.sendMail({ from, ...message });
      response.writeHead(204).end();
    } catch (error) {
      console.error("[mail-gateway] send failed:", error?.message ?? error);
      response.writeHead(502).end("Send failed");
    }
  });
}

async function createSmtpTransport(env) {
  const host = env.SMTP_HOST;
  if (!host || !env.SMTP_FROM) return null;
  const port = Number(env.SMTP_PORT || 587);
  const { default: nodemailer } = await import("nodemailer");
  return nodemailer.createTransport({
    host,
    port,
    secure:
      env.SMTP_SECURE === undefined || env.SMTP_SECURE === ""
        ? port === 465
        : ["1", "true", "yes"].includes(env.SMTP_SECURE.toLowerCase()),
    auth: env.SMTP_USER
      ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? "" }
      : undefined,
    connectionTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const secret = process.env.MAIL_GATEWAY_SECRET;
  if (!secret) {
    // Email is optional: an unconfigured stack still starts, and the app never
    // calls this service without MAIL_GATEWAY_URL.
    console.log("[mail-gateway] MAIL_GATEWAY_SECRET is not set; idle.");
    setInterval(() => {}, 1 << 30);
  } else {
    const transport = await createSmtpTransport(process.env);
    if (!transport)
      console.warn(
        "[mail-gateway] SMTP_HOST or SMTP_FROM missing; send is off.",
      );
    createGateway({ secret, transport, from: process.env.SMTP_FROM }).listen(
      8091,
      "0.0.0.0",
    );
    console.log("[mail-gateway] listening on :8091");
  }
}
