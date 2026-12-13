import { sort } from "remeda";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { buildWeeklyReport as BuildWeeklyReport } from "@/server/features/weekly-report/weeklyReportContent";
import type { sendSmtpEmail as SendSmtpEmail } from "./sendSmtpEmail";
import { sendSmtpWeeklyDigests } from "./weeklyDigest";

const { testDb, r2Objects, sendSmtpEmail, buildWeeklyReport } =
  await vi.hoisted(async () => {
    const { createAiVisibilityTestDb } =
      await import("@/server/features/ai-visibility/aiVisibilityTestDb");
    return {
      testDb: await createAiVisibilityTestDb(),
      r2Objects: new Map<string, { body: string; expiresAt?: string }>(),
      sendSmtpEmail: vi.fn<typeof SendSmtpEmail>(),
      buildWeeklyReport: vi.fn<typeof BuildWeeklyReport>(),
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
vi.mock("@/server/features/weekly-report/weeklyReportContent", () => ({
  buildWeeklyReport,
}));

const MONDAY_NOW = new Date("2026-12-07T15:05:00Z");

const report: Awaited<ReturnType<typeof BuildWeeklyReport>> = {
  projectName: "Acme <script>",
  siteName: "acme.example",
  dateRange: "Nov 28 – Dec 4, 2026",
  clicks: "120",
  clicksUp: "+20%",
  clicksDown: "",
  impressions: "3,000",
  impressionsUp: "",
  impressionsDown: "−5%",
  ctr: "4.0%",
  ctrUp: "",
  ctrDown: "",
  position: "7.2",
  positionUp: "+0.8",
  positionDown: "",
  rankTrackingUp: "12 up",
  rankTrackingDown: "4 down",
  rankTrackingTotal: "46 tracked rankings",
  siteAuditIssues: "",
  siteAuditDetail: "",
  reportUrl: "https://rankora.example/p/acme/search-performance",
  query1Name: "seo tools",
  query1Gain: "+20 clicks",
  query1Drop: "",
  query2Name: "",
  query2Gain: "",
  query2Drop: "",
  query3Name: "",
  query3Gain: "",
  query3Drop: "",
  query4Name: "",
  query4Gain: "",
  query4Drop: "",
  query5Name: "",
  query5Gain: "",
  query5Drop: "",
  query6Name: "",
  query6Gain: "",
  query6Drop: "",
  page1Name: "/blog",
  page1Gain: "",
  page1Drop: "−9 clicks",
  page2Name: "",
  page2Gain: "",
  page2Drop: "",
  page3Name: "",
  page3Gain: "",
  page3Drop: "",
  page4Name: "",
  page4Gain: "",
  page4Drop: "",
  page5Name: "",
  page5Gain: "",
  page5Drop: "",
  page6Name: "",
  page6Gain: "",
  page6Drop: "",
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: MONDAY_NOW });
  r2Objects.clear();
  sendSmtpEmail.mockResolvedValue(true);
  buildWeeklyReport.mockResolvedValue(report);
  await testDb.client.execute("DELETE FROM user");
  await testDb.seedProject();
  await testDb.client.executeMultiple(`
    INSERT INTO gsc_connections (id, project_id, organization_id, site_url, connected_by_user_id)
      VALUES ('gsc', 'project', 'organization', 'sc-domain:openseo.so', 'owner');
    INSERT INTO user (id, name, email, email_verified) VALUES
      ('owner', 'Owner', 'owner@example.com', 1),
      ('picked', 'Picked', 'picked@example.com', 1),
      ('other', 'Other', 'other@example.com', 1);
    INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES
      ('m-owner', 'organization', 'owner', 'owner', 0),
      ('m-picked', 'organization', 'picked', 'member', 0),
      ('m-other', 'organization', 'other', 'member', 0);
    INSERT INTO member_projects (member_id, project_id) VALUES ('m-picked', 'project');
  `);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("sendSmtpWeeklyDigests", () => {
  it("sends each project's weekly report once to the people who can open it", async () => {
    await sendSmtpWeeklyDigests(MONDAY_NOW);
    await sendSmtpWeeklyDigests(MONDAY_NOW);

    expect(
      sort(
        sendSmtpEmail.mock.calls.map(([mail]) => mail.to),
        (a, b) => a.localeCompare(b),
      ),
    ).toEqual(["owner@example.com", "picked@example.com"]);
    const [mail] = sendSmtpEmail.mock.calls[0];
    expect(mail.subject).toContain("Acme <script>");
    expect(mail.html).toContain("Acme &lt;script&gt;");
    expect(mail.html).not.toContain("<script>");
    expect(mail.text).toContain("Clicks: 120 +20%");
    expect(mail.text).toContain("- /blog: −9 clicks");
    expect(mail.text).toContain(report.reportUrl);
  });

  it("sends nothing outside the Monday window", async () => {
    await sendSmtpWeeklyDigests(new Date("2026-12-08T15:05:00Z"));

    expect(buildWeeklyReport).not.toHaveBeenCalled();
    expect(sendSmtpEmail).not.toHaveBeenCalled();
  });
});
