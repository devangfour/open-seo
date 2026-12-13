import { beforeEach, expect, it, vi } from "vitest";

const domainIntersectionMock = vi.fn();

vi.mock("@/server/lib/r2-cache", () => ({
  buildCacheKey: vi.fn(async () => "keyword-gap-key"),
  getCached: vi.fn(async () => null),
  setCached: vi.fn(async () => undefined),
}));

vi.mock("@/server/lib/dataforseo", () => ({
  createDataforseoClient: vi.fn(() => ({
    labs: { domainIntersection: domainIntersectionMock },
  })),
}));

import { KeywordGapService } from "./KeywordGapService";

const billingCustomer = {
  organizationId: "org_123",
  userId: "user_123",
  userEmail: "team@example.com",
};

function item(keyword: string, volume: number, rival: number, mine?: number) {
  return {
    keyword_data: {
      keyword,
      keyword_info: { search_volume: volume },
    },
    first_domain_serp_element: { rank_absolute: rival },
    second_domain_serp_element: mine == null ? null : { rank_absolute: mine },
  };
}

beforeEach(() => {
  // Missing: rival-a and rival-b share "shoes"; shared: both beat us on
  // "boots", only rival-b beats us on "socks", rival-a trails us on "hats".
  domainIntersectionMock.mockImplementation(
    async (input: { target1: string; intersections: boolean }) => {
      const a = input.target1 === "rival-a.com";
      const items = input.intersections
        ? a
          ? [item("boots", 500, 2, 8), item("hats", 50, 9, 4)]
          : [item("boots", 500, 5, 8), item("socks", 80, 1, 6)]
        : a
          ? [item("shoes", 900, 3), item("laces", 20, 7)]
          : [item("shoes", 900, 6)];
      return { items, totalCount: items.length };
    },
  );
});

it("merges competitors by keyword and keeps only shared keywords a competitor wins", async () => {
  const result = await KeywordGapService.getGap(
    {
      projectId: "project_123",
      domain: "mine.com",
      competitors: ["rival-a.com", "rival-b.com"],
      locationCode: 2840,
      languageCode: "en",
    },
    billingCustomer,
  );

  expect(result.missing.map((row) => row.keyword)).toEqual(["shoes", "laces"]);
  expect(result.missing[0]).toMatchObject({
    yourPosition: null,
    competitorPositions: [3, 6],
  });
  expect(result.weaker.map((row) => row.keyword)).toEqual(["boots", "socks"]);
  expect(result.weaker[0]).toMatchObject({
    yourPosition: 8,
    competitorPositions: [2, 5],
  });
  expect(domainIntersectionMock).toHaveBeenCalledTimes(4);
});
