import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/server/lib/runtime-env", () => ({
  // AUTH_MODE unset: the deployment holds the DataForSEO key.
  getOptionalEnvValue: vi.fn(async () => undefined),
  getRequiredEnvValue: vi.fn(async () => "test-api-key"),
}));

import { fetchBacklinksDomainIntersection } from "@/server/lib/dataforseo/backlinksDomainIntersection";
import { fetchLabsDomainIntersection } from "@/server/lib/dataforseo/labsDomainIntersection";

afterEach(() => vi.unstubAllGlobals());

/** Answers the next DataForSEO call with one billed task. */
function stubTask(path: string[], result: unknown) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
    Response.json({
      status_code: 20000,
      tasks: [
        {
          status_code: 20000,
          path,
          cost: 0.0123,
          result_count: 1,
          result: [result],
        },
      ],
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function sentTasks(fetchMock: ReturnType<typeof stubTask>): unknown {
  const body = fetchMock.mock.lastCall?.[1]?.body;
  if (typeof body !== "string") throw new Error("Expected JSON request body");
  return JSON.parse(body);
}

it("asks Labs for the competitor's organic keywords the domain lacks", async () => {
  const fetchMock = stubTask(
    ["v3", "dataforseo_labs", "google", "domain_intersection", "live"],
    {
      total_count: 41,
      items: [
        {
          keyword_data: {
            keyword: "seo audit",
            keyword_info: { search_volume: 900, cpc: 2.5 },
            keyword_properties: { keyword_difficulty: 38 },
            search_intent_info: { main_intent: "commercial" },
          },
          first_domain_serp_element: { rank_absolute: 3 },
          second_domain_serp_element: null,
        },
      ],
    },
  );

  const { data, billing } = await fetchLabsDomainIntersection({
    target1: "rival.com",
    target2: "mine.com",
    intersections: false,
    locationCode: 2840,
    languageCode: "en",
    limit: 200,
  });

  expect(sentTasks(fetchMock)).toEqual([
    expect.objectContaining({
      target1: "rival.com",
      target2: "mine.com",
      intersections: false,
      item_types: ["organic"],
      limit: 200,
      order_by: ["keyword_data.keyword_info.search_volume,desc"],
    }),
  ]);
  expect(data.totalCount).toBe(41);
  expect(data.items[0].keyword_data?.keyword).toBe("seo audit");
  expect(billing.costUsd).toBe(0.0123);
});

it("asks Backlinks for domains linking to the competitor but not to us", async () => {
  const fetchMock = stubTask(
    ["v3", "backlinks", "domain_intersection", "live"],
    {
      total_count: 7,
      items: [
        {
          domain_intersection: {
            "1": { target: "news.example", rank: 71, backlinks: 12 },
          },
        },
      ],
    },
  );

  const { data } = await fetchBacklinksDomainIntersection({
    target: "rival.com",
    excludeTarget: "mine.com",
    limit: 200,
  });

  expect(sentTasks(fetchMock)).toEqual([
    expect.objectContaining({
      targets: { "1": "rival.com" },
      exclude_targets: ["mine.com"],
      order_by: ["1.rank,desc"],
      limit: 200,
    }),
  ]);
  expect(data.items[0].domain_intersection?.["1"].target).toBe("news.example");
});
