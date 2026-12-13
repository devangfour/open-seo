import { sort } from "remeda";
import {
  sumSearchTotals,
  toDimensionRows,
} from "@/server/features/gsc/searchPerformanceReport";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import {
  getIssueDescriptor,
  ISSUE_SEVERITY_ORDER,
} from "@/shared/audit-issues";
import type { IssueSeverity } from "@/shared/audit-issues";
import type { RankTrackingRow } from "@/types/schemas/rank-tracking";

/** Shaping of already-fetched data into the flat values the HTML template
 *  places. Everything here is a string or a list of flat objects, so a
 *  replacement template only needs the placeholder names (see
 *  templates/README.md). */

const TOP_ROWS = 10;
const MOVERS_PER_SIDE = 5;
const POSITION_ROWS = 25;
const ISSUE_ROWS = 8;
// Rows requested per period from Search Console; fewer back means the list is
// complete, so a query missing from the previous period really had 0 clicks.
export const COMPARISON_ROW_LIMIT = 1000;

const integer = new Intl.NumberFormat("en-US");
const dateLong = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

type Trend = "up" | "down" | "flat";
type Change = { text: string; trend: Trend };

export function formatDate(date: string | number | Date): string {
  return dateLong.format(new Date(date));
}

const MINUS = "−";
const NONE: Change = { text: "–", trend: "flat" };

function signed(value: number, text: string): Change {
  if (value === 0) return { text: "No change", trend: "flat" };
  return {
    text: `${value > 0 ? "+" : MINUS}${text}`,
    trend: value > 0 ? "up" : "down",
  };
}

function percentChange(current: number, previous: number): Change {
  if (previous === 0) {
    return current > 0 ? { text: "New", trend: "up" } : NONE;
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  return signed(pct, `${integer.format(Math.abs(pct))}%`);
}

function pointChange(current: number, previous: number): Change {
  if (previous === 0) return NONE;
  const pts = Math.round((current - previous) * 1000) / 10;
  return signed(pts, `${Math.abs(pts).toFixed(1)} pts`);
}

// A lower position is better, so 8.0 -> 7.2 is an improvement (up).
function positionChange(current: number, previous: number): Change {
  if (previous === 0 || current === 0) return NONE;
  const change = Math.round((previous - current) * 10) / 10;
  return signed(change, Math.abs(change).toFixed(1));
}

function clicksChange(
  clicks: number,
  previous: number | undefined,
  previousComplete: boolean,
): Change {
  if (previous === undefined) {
    if (!previousComplete) return NONE;
    previous = 0;
  }
  return signed(clicks - previous, integer.format(Math.abs(clicks - previous)));
}

function pagePath(page: string) {
  if (!URL.canParse(page)) return page;
  const url = new URL(page);
  return `${url.pathname}${url.search}`;
}

type SearchInput = {
  days: GscSearchAnalyticsRow[];
  previousDays: GscSearchAnalyticsRow[];
  queries: GscSearchAnalyticsRow[];
  previousQueries: GscSearchAnalyticsRow[];
  pages: GscSearchAnalyticsRow[];
  previousPages: GscSearchAnalyticsRow[];
};

function topRows(
  current: GscSearchAnalyticsRow[],
  previous: GscSearchAnalyticsRow[],
  label: (key: string) => string,
) {
  const before = new Map(
    toDimensionRows(previous).map((row) => [row.key, row.clicks]),
  );
  const previousComplete = previous.length < COMPARISON_ROW_LIMIT;
  return sort(
    toDimensionRows(current),
    (a, b) => b.clicks - a.clicks || b.impressions - a.impressions,
  )
    .slice(0, TOP_ROWS)
    .map((row) => {
      const change = clicksChange(
        row.clicks,
        before.get(row.key),
        previousComplete,
      );
      return {
        name: label(row.key),
        clicks: integer.format(row.clicks),
        impressions: integer.format(row.impressions),
        ctr: `${(row.ctr * 100).toFixed(1)}%`,
        position: row.position > 0 ? row.position.toFixed(1) : "–",
        change: change.text,
        trend: change.trend,
      };
    });
}

function metric(label: string, value: string, change: Change) {
  return { label, value, change: change.text, trend: change.trend };
}

export function buildSearchSection(input: SearchInput) {
  const totals = sumSearchTotals(input.days);
  const previous = sumSearchTotals(input.previousDays);
  return {
    metrics: [
      metric(
        "Clicks",
        integer.format(totals.clicks),
        percentChange(totals.clicks, previous.clicks),
      ),
      metric(
        "Impressions",
        integer.format(totals.impressions),
        percentChange(totals.impressions, previous.impressions),
      ),
      metric(
        "Average CTR",
        `${(totals.ctr * 100).toFixed(1)}%`,
        pointChange(totals.ctr, previous.ctr),
      ),
      metric(
        "Average position",
        totals.position.toFixed(1),
        positionChange(totals.position, previous.position),
      ),
    ],
    queries: topRows(input.queries, input.previousQueries, (key) => key),
    pages: topRows(input.pages, input.previousPages, pagePath),
  };
}

type RankResult = RankTrackingRow["desktop"];

// The desktop result when the keyword has one, else mobile.
function currentResult(row: RankTrackingRow): RankResult | null {
  if (row.desktop.checkedAt !== null) return row.desktop;
  if (row.mobile.checkedAt !== null) return row.mobile;
  return null;
}

export function buildRankingsSection(rows: RankTrackingRow[]) {
  const ranked = rows.flatMap((row) => {
    const result = currentResult(row);
    if (!result) return [];
    // Positive = moved up the results (a smaller position number).
    const moved =
      result.position !== null && result.previousPosition !== null
        ? result.previousPosition - result.position
        : null;
    return [{ row, result, moved }];
  });
  if (ranked.length === 0) return null;

  const mover = (item: (typeof ranked)[number]) => ({
    keyword: item.row.keyword,
    position: String(item.result.position),
    change: signed(item.moved ?? 0, String(Math.abs(item.moved ?? 0))).text,
  });
  const up = sort(
    ranked.filter((item) => (item.moved ?? 0) > 0),
    (a, b) => (b.moved ?? 0) - (a.moved ?? 0),
  );
  const down = sort(
    ranked.filter((item) => (item.moved ?? 0) < 0),
    (a, b) => (a.moved ?? 0) - (b.moved ?? 0),
  );

  const positions = sort(
    ranked,
    (a, b) =>
      (a.result.position ?? Infinity) - (b.result.position ?? Infinity) ||
      a.row.keyword.localeCompare(b.row.keyword),
  )
    .slice(0, POSITION_ROWS)
    .map((item) => {
      const change =
        item.moved === null
          ? NONE
          : signed(item.moved, String(Math.abs(item.moved)));
      return {
        keyword: item.row.keyword,
        position:
          item.result.position === null ? "–" : String(item.result.position),
        change: change.text,
        trend: change.trend,
        volume:
          item.row.searchVolume === null
            ? "–"
            : integer.format(item.row.searchVolume),
      };
    });

  return {
    trackedCount: integer.format(rows.length),
    rankedCount: integer.format(ranked.length),
    upCount: integer.format(up.length),
    downCount: integer.format(down.length),
    moversUp: up.slice(0, MOVERS_PER_SIDE).map(mover),
    moversDown: down.slice(0, MOVERS_PER_SIDE).map(mover),
    positions,
    positionsCapped: ranked.length > POSITION_ROWS,
  };
}

function severityOrder(severity: string) {
  return severity === "critical" ||
    severity === "warning" ||
    severity === "info"
    ? ISSUE_SEVERITY_ORDER[severity]
    : 3;
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function buildSiteHealthSection(
  audit: { pagesCrawled: number; completedAt: string | null },
  issues: { issueType: string; severity: string; pages: number }[],
) {
  const total = (severity: IssueSeverity) =>
    issues
      .filter((issue) => issue.severity === severity)
      .reduce((sum, issue) => sum + issue.pages, 0);
  return {
    pagesCrawled: integer.format(audit.pagesCrawled),
    auditDate: audit.completedAt ? formatDate(audit.completedAt) : "",
    critical: integer.format(total("critical")),
    warnings: integer.format(total("warning")),
    info: integer.format(total("info")),
    issues: sort(
      issues,
      (a, b) =>
        severityOrder(a.severity) - severityOrder(b.severity) ||
        b.pages - a.pages,
    )
      .slice(0, ISSUE_ROWS)
      .map((issue) => ({
        title: getIssueDescriptor(issue.issueType)?.title ?? issue.issueType,
        severity: capitalize(issue.severity),
        severityClass: issue.severity,
        pages: integer.format(issue.pages),
      })),
  };
}

/** The user's notes as paragraphs, one per non-empty line (the template
 *  escapes the text). */
export function buildNotesSection(notes: string | undefined) {
  const paragraphs = (notes ?? "")
    .split(/\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  return paragraphs.length > 0 ? { paragraphs } : null;
}
