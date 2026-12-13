import { describe, expect, it } from "vitest";
import type { RankTrackingRow } from "@/types/schemas/rank-tracking";
import {
  buildNotesSection,
  buildRankingsSection,
  buildSearchSection,
  buildSiteHealthSection,
} from "./reportViewModel";

function gsc(key: string, clicks: number, position = 3) {
  return {
    keys: [key],
    clicks,
    impressions: clicks * 10,
    ctr: 0.1,
    position,
  };
}

function rank(
  keyword: string,
  position: number | null,
  previousPosition: number | null,
): RankTrackingRow {
  const checked = {
    position,
    previousPosition,
    rankingUrl: null,
    serpFeatures: [],
    checkedAt: "2026-12-01T00:00:00Z",
  };
  return {
    trackingKeywordId: keyword,
    keyword,
    matchCase: false,
    pinned: false,
    searchVolume: 100,
    keywordDifficulty: null,
    cpc: null,
    desktop: checked,
    mobile: { ...checked, checkedAt: null },
  };
}

describe("buildSearchSection", () => {
  it("compares totals with the previous period and flags new queries", () => {
    const section = buildSearchSection({
      days: [gsc("d", 120, 4)],
      previousDays: [gsc("d", 100, 5)],
      queries: [gsc("seo tool", 50), gsc("brand", 70)],
      previousQueries: [gsc("brand", 60)],
      pages: [],
      previousPages: [],
    });
    expect(section.metrics[0]).toMatchObject({
      label: "Clicks",
      value: "120",
      change: "+20%",
      trend: "up",
    });
    // A lower position number is better, so 5.0 -> 4.0 reads as up.
    expect(section.metrics[3]).toMatchObject({ change: "+1.0", trend: "up" });
    expect(section.queries.map((q) => [q.name, q.change])).toEqual([
      ["brand", "+10"],
      ["seo tool", "+50"],
    ]);
  });
});

describe("buildRankingsSection", () => {
  it("splits movers and orders positions, ignoring unchecked keywords", () => {
    const unchecked = rank("pending", null, null);
    unchecked.desktop.checkedAt = null;
    const section = buildRankingsSection([
      rank("rose", 3, 9),
      rank("fell", 12, 4),
      rank("steady", 1, 1),
      unchecked,
    ]);
    expect(section).toMatchObject({
      trackedCount: "4",
      rankedCount: "3",
      upCount: "1",
      downCount: "1",
    });
    expect(section?.moversUp[0]).toMatchObject({
      keyword: "rose",
      change: "+6",
    });
    expect(section?.moversDown[0]).toMatchObject({
      keyword: "fell",
      change: "−8",
    });
    expect(section?.positions.map((p) => p.keyword)).toEqual([
      "steady",
      "rose",
      "fell",
    ]);
  });

  it("caps the positions table at 25", () => {
    const rows = Array.from({ length: 30 }, (_, i) =>
      rank(`k${i}`, i + 1, null),
    );
    const section = buildRankingsSection(rows);
    expect(section?.positions).toHaveLength(25);
    expect(section?.positionsCapped).toBe(true);
  });

  it("returns null when nothing was checked", () => {
    expect(buildRankingsSection([])).toBeNull();
  });
});

describe("buildSiteHealthSection", () => {
  it("sums pages by severity and lists the worst issue types first", () => {
    const section = buildSiteHealthSection(
      { pagesCrawled: 1200, completedAt: "2026-12-03T10:00:00Z" },
      [
        { issueType: "unknown-type", severity: "info", pages: 50 },
        { issueType: "blocked-page", severity: "critical", pages: 2 },
        { issueType: "rate-limited-page", severity: "warning", pages: 7 },
      ],
    );
    expect(section).toMatchObject({
      pagesCrawled: "1,200",
      auditDate: "Dec 3, 2026",
      critical: "2",
      warnings: "7",
      info: "50",
    });
    expect(section.issues.map((i) => i.title)).toEqual([
      "Crawler was blocked",
      "Rate limited (429)",
      "unknown-type",
    ]);
  });
});

describe("buildNotesSection", () => {
  it("makes one paragraph per non-empty line", () => {
    expect(buildNotesSection("One\r\n\n  Two  \n")).toEqual({
      paragraphs: ["One", "Two"],
    });
    expect(buildNotesSection("  \n ")).toBeNull();
    expect(buildNotesSection(undefined)).toBeNull();
  });
});
