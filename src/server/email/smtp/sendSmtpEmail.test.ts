import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendSmtpEmail } from "./sendSmtpEmail";

const env = vi.hoisted(() => ({ values: new Map<string, string>() }));
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: async (name: string) => env.values.get(name),
}));

const email = {
  to: "a@example.com",
  subject: "Hi",
  html: "<p>Hi</p>",
  text: "Hi",
};
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  env.values.clear();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sendSmtpEmail", () => {
  it("does nothing without a mail gateway", async () => {
    expect(await sendSmtpEmail(email)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the message with the gateway secret", async () => {
    env.values.set("MAIL_GATEWAY_URL", "http://mail-gateway:8091");
    env.values.set("MAIL_GATEWAY_SECRET", "secret");

    expect(await sendSmtpEmail(email)).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toEqual(new URL("http://mail-gateway:8091/send"));
    expect(init?.headers).toMatchObject({ "x-mail-secret": "secret" });
    expect(init?.body).toBe(JSON.stringify(email));
  });

  it("reports false instead of throwing when the gateway is down", async () => {
    env.values.set("MAIL_GATEWAY_URL", "http://mail-gateway:8091");
    env.values.set("MAIL_GATEWAY_SECRET", "secret");
    fetchMock.mockRejectedValue(new Error("connect ECONNREFUSED"));

    expect(await sendSmtpEmail(email)).toBe(false);
  });
});
