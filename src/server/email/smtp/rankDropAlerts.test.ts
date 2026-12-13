import { sort } from "remeda";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { sendSmtpEmail as SendSmtpEmail } from "./sendSmtpEmail";
import { sendRankDropAlerts } from "./rankDropAlerts";

const { testDb, r2Objects, sendSmtpEmail } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return {
    testDb: await createAiVisibilityTestDb(),
    r2Objects: new Map<string, { body: string; expiresAt?: string }>(),
    sendSmtpEmail: vi.fn<typeof SendSmtpEmail>(),
  };
});

vi.mock("cloudflare:workers", () => ({
  env: {
    DATABASE_PROVIDER: "d1",
    R2: {
      get: async (key: string) => {
        const object = r2Objects.get(key);
        return object
          ? {
              customMetadata: { expiresAt: object.expiresAt },
              text: async () => object.body,
            }
          : null;
      },
      put: async (
        key: string,
        body: string,
        options: { customMetadata: { expiresAt: string } },
      ) => {
        r2Objects.set(key, {
          body,
          expiresAt: options.customMetadata.expiresAt,
        });
      },
    },
  },
}));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/db/runBatch", () => ({ runBatch: testDb.runBatch }));
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: async (name: string) =>
    name === "BETTER_AUTH_URL" ? "https://rankora.example" : undefined,
  usesBetterAuthServer: async () => true,
}));
vi.mock("./sendSmtpEmail", () => ({ sendSmtpEmail }));

const NOW = new Date("2026-12-07T10:00:00Z");

async function addRun(
  id: string,
  completedAt: string,
  positions: Record<string, number | null>,
) {
  await testDb.client.execute({
    sql: `INSERT INTO rank_check_runs (id, config_id, project_id, status, completed_at) VALUES (?, 'config', 'project', 'completed', ?)`,
    args: [id, completedAt],
  });
  for (const [keyword, position] of Object.entries(positions))
    await testDb.client.execute({
      sql: `INSERT INTO rank_snapshots (run_id, tracking_keyword_id, keyword, device, position) VALUES (?, ?, ?, 'desktop', ?)`,
      args: [id, keyword, keyword, position],
    });
}

beforeEach(async () => {
  r2Objects.clear();
  sendSmtpEmail.mockResolvedValue(true);
  await testDb.client.execute("DELETE FROM user");
  await testDb.seedProject();
  await testDb.client.executeMultiple(`
    INSERT INTO rank_tracking_configs (id, project_id, domain, serp_depth, schedule_interval)
      VALUES ('config', 'project', 'openseo.so', 20, 'weekly');
    INSERT INTO user (id, name, email, email_verified) VALUES
      ('owner', 'Owner', 'owner@example.com', 1),
      ('picked', 'Picked', 'picked@example.com', 1),
      ('other', 'Other', 'other@example.com', 1),
      ('guest', 'Guest', 'guest@guest.openseo.invalid', 1);
    INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES
      ('m-owner', 'organization', 'owner', 'owner', 0),
      ('m-picked', 'organization', 'picked', 'member', 0),
      ('m-other', 'organization', 'other', 'member', 0),
      ('m-guest', 'organization', 'guest', 'admin', 0);
    INSERT INTO member_projects (member_id, project_id) VALUES ('m-picked', 'project');
  `);
});

describe("sendRankDropAlerts", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("emails project members one alert per run listing drops of 3+ positions or out of range", async () => {
    await addRun("before", "2026-12-06T10:00:00.000Z", {
      steady: 4,
      slipped: 5,
      "lost it": 9,
      "small dip": 5,
      "was unranked": null,
    });
    await addRun("after", "2026-12-07T09:30:00.000Z", {
      steady: 4,
      slipped: 12,
      "lost it": null,
      "small dip": 7,
      "was unranked": 30,
    });

    await sendRankDropAlerts(NOW);
    await sendRankDropAlerts(NOW);

    expect(
      sort(
        sendSmtpEmail.mock.calls.map(([mail]) => mail.to),
        (a, b) => a.localeCompare(b),
      ),
    ).toEqual(["owner@example.com", "picked@example.com"]);
    const [mail] = sendSmtpEmail.mock.calls[0];
    expect(mail.text).toContain("lost it (desktop): #9 -> Not in top 20");
    expect(mail.text).toContain("slipped (desktop): #5 -> #12");
    expect(mail.text).not.toContain("small dip");
    expect(mail.text).not.toContain("steady");
    expect(mail.text).not.toContain("was unranked");
    expect(mail.text).toContain(
      "https://rankora.example/p/project/rank-tracking/config",
    );
  });

  it("sends nothing when nothing dropped or there is no earlier check", async () => {
    await addRun("first", "2026-12-07T09:00:00.000Z", { kw: 5 });
    await sendRankDropAlerts(NOW);
    await addRun("second", "2026-12-07T09:30:00.000Z", { kw: 6 });
    await sendRankDropAlerts(NOW);

    expect(sendSmtpEmail).not.toHaveBeenCalled();
  });

  it("tries again on a later tick when every send failed", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
    await addRun("before", "2026-12-06T10:00:00.000Z", { kw: 3 });
    await addRun("after", "2026-12-07T09:30:00.000Z", { kw: 20 });
    sendSmtpEmail.mockResolvedValue(false);

    await sendRankDropAlerts(NOW);
    expect(sendSmtpEmail).toHaveBeenCalledTimes(2);

    // Within the back-off nothing is retried; after it the next tick resends.
    vi.setSystemTime(new Date("2026-12-07T10:10:00Z"));
    await sendRankDropAlerts(new Date());
    expect(sendSmtpEmail).toHaveBeenCalledTimes(2);
    vi.setSystemTime(new Date("2026-12-07T10:30:00Z"));
    await sendRankDropAlerts(new Date());
    expect(sendSmtpEmail).toHaveBeenCalledTimes(4);
  });
});
