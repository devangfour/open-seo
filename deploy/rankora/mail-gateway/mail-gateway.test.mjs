/* oxlint-disable typescript/no-unsafe-assignment, typescript/no-unsafe-member-access, typescript/no-unsafe-call, typescript/no-unsafe-return, typescript/no-unsafe-argument, typescript/no-floating-promises -- plain Node sidecar outside the app's typed build, like scripts/ */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createGateway, parseMessage } from "./mail-gateway.mjs";

const secret = "s".repeat(32);
const message = {
  to: "owner@example.com",
  subject: "Hello",
  html: "<p>Hi</p>",
  text: "Hi",
};

async function post(gateway, { headers = {}, body = message } = {}) {
  await new Promise((resolve) => gateway.listen(0, "127.0.0.1", resolve));
  try {
    const { port } = gateway.address();
    return await fetch(`http://127.0.0.1:${port}/send`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  } finally {
    gateway.close();
  }
}

test("answers 404 and sends nothing without the right secret", async () => {
  const sent = [];
  const transport = { sendMail: async (mail) => sent.push(mail) };
  for (const headers of [{}, { "x-mail-secret": "wrong" }]) {
    const response = await post(createGateway({ secret, transport }), {
      headers,
    });
    assert.equal(response.status, 404);
  }
  assert.equal(sent.length, 0);
});

test("sends a valid message from the configured sender", async () => {
  const sent = [];
  const gateway = createGateway({
    secret,
    transport: { sendMail: async (mail) => sent.push(mail) },
    from: "Rankora <noreply@example.com>",
  });
  const response = await post(gateway, {
    headers: { "x-mail-secret": secret },
  });
  assert.equal(response.status, 204);
  assert.deepEqual(sent, [
    { from: "Rankora <noreply@example.com>", ...message },
  ]);
});

test("rejects bad payloads", async () => {
  for (const bad of [
    { ...message, to: "not an address" },
    { ...message, subject: "a\r\nBcc: x@y.co" },
    { ...message, html: undefined },
    "{not json",
  ]) {
    const sent = [];
    const gateway = createGateway({
      secret,
      transport: { sendMail: async (mail) => sent.push(mail) },
    });
    const response = await post(gateway, {
      headers: { "x-mail-secret": secret },
      body: bad,
    });
    assert.equal(response.status, 400);
    assert.equal(sent.length, 0);
  }
  assert.equal(parseMessage(null), null);
});

test("refuses to start without a strong secret", () => {
  assert.throws(() => createGateway({ secret: "short" }));
});

test("reports 502 when SMTP fails", async () => {
  const gateway = createGateway({
    secret,
    transport: {
      sendMail: async () => {
        throw new Error("boom");
      },
    },
  });
  const response = await post(gateway, {
    headers: { "x-mail-secret": secret },
  });
  assert.equal(response.status, 502);
});
