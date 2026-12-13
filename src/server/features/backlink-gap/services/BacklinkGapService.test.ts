import { expect, it, vi } from "vitest";

const domainIntersectionMock = vi.fn();

vi.mock("@/server/lib/r2-cache", () => ({
  buildCacheKey: vi.fn(async () => "backlink-gap-key"),
  getCached: vi.fn(async () => null),
  setCached: vi.fn(async () => undefined),
}));

vi.mock("@/server/lib/dataforseo", () => ({
  createDataforseoClient: vi.fn(() => ({
    backlinks: { domainIntersection: domainIntersectionMock },
  })),
  normalizeBacklinksTarget: vi.fn((input: string) => ({ apiTarget: input })),
}));

import { BacklinkGapService } from "./BacklinkGapService";

const billingCustomer = {
  organizationId: "org_123",
  userId: "user_123",
  userEmail: "team@example.com",
};

function entry(
  target: string,
  rank: number,
  backlinks: number,
  firstSeen: string,
) {
  return {
    domain_intersection: {
      "1": {
        target,
        rank,
        backlinks,
        first_seen: `${firstSeen} 10:00:00 +00:00`,
      },
    },
  };
}

it("lists each referring domain once, with the competitors it links to", async () => {
  domainIntersectionMock.mockImplementation(
    async (input: { target: string }) => ({
      items:
        input.target === "rival-a.com"
          ? [
              entry("news.example", 70, 4, "2024-05-02"),
              entry("blog.example", 40, 2, "2024-01-01"),
            ]
          : [entry("news.example", 70, 3, "2023-11-09")],
      totalCount: 2,
    }),
  );

  const result = await BacklinkGapService.getGap(
    {
      projectId: "project_123",
      domain: "mine.com",
      competitors: ["rival-a.com", "rival-b.com"],
    },
    billingCustomer,
  );

  expect(domainIntersectionMock).toHaveBeenCalledWith(
    expect.objectContaining({ excludeTarget: "mine.com" }),
  );
  expect(result.rows).toEqual([
    {
      domain: "news.example",
      rank: 70,
      backlinks: 7,
      firstSeen: "2023-11-09",
      linksTo: ["rival-a.com", "rival-b.com"],
    },
    {
      domain: "blog.example",
      rank: 40,
      backlinks: 2,
      firstSeen: "2024-01-01",
      linksTo: ["rival-a.com"],
    },
  ]);
});
