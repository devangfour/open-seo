import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import { getIssueTypePageCountsForAudit } from "@/server/features/audit/repositories/auditSummaryQueries";
import { GSC_DATA_LAG_DAYS } from "@/server/features/gsc/searchAnalytics";
import { previousPeriod } from "@/server/features/gsc/searchPerformanceReport";
import {
  GscNotConnectedError,
  GscService,
} from "@/server/features/gsc/services/GscService";
import { RankTrackingRepository } from "@/server/features/rank-tracking/repositories/RankTrackingRepository";
import { getLatestResults } from "@/server/features/rank-tracking/services/rankTrackingResults";
import { AuditStatus } from "@/shared/audit-status";
import type { RankTrackingRow } from "@/types/schemas/rank-tracking";
import type { ComparePeriod } from "@/types/schemas/rank-tracking-search";
import {
  buildRankingsSection,
  buildSearchSection,
  buildSiteHealthSection,
  COMPARISON_ROW_LIMIT,
} from "./reportViewModel";

/** Why a section is not in the PDF; shown to the user after generating. */
export type SkippedSection = { section: string; reason: string };

type Collected<T> = { data: T | null; skipped?: SkippedSection };

const DAY_MS = 24 * 60 * 60 * 1000;
const COMPARE_PERIOD: Record<number, ComparePeriod> = {
  7: "7d",
  28: "30d",
  90: "90d",
};

function isoDate(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The report's dates. Search Console trails by about three days, so the
 *  period ends before it, as the app's own ranges do. Both ranges inclusive. */
export function getReportPeriod(days: number, now: Date) {
  const endMs =
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) -
    GSC_DATA_LAG_DAYS * DAY_MS;
  const range = {
    startDate: isoDate(endMs - (days - 1) * DAY_MS),
    endDate: isoDate(endMs),
  };
  return {
    range,
    previousRange: previousPeriod(range.startDate, range.endDate),
  };
}

function skip(section: string, reason: string): Collected<never> {
  return { data: null, skipped: { section, reason } };
}

export async function collectSearch(
  projectId: string,
  period: ReturnType<typeof getReportPeriod>,
): Promise<Collected<ReturnType<typeof buildSearchSection>>> {
  const section = "Search performance";
  try {
    const gsc = await GscService.getWeeklyPerformance({
      projectId,
      range: period.range,
      previousRange: period.previousRange,
      comparisonRowLimit: COMPARISON_ROW_LIMIT,
    });
    if (!gsc)
      return skip(
        section,
        "Search Console has no impressions for this period.",
      );
    return { data: buildSearchSection(gsc) };
  } catch (error) {
    if (error instanceof GscNotConnectedError)
      return skip(section, "Search Console is not connected.");
    console.error("[client-report] search section failed", {
      projectId,
      error,
    });
    return skip(section, "Search Console data could not be loaded.");
  }
}

export async function collectRankings(
  projectId: string,
  days: number,
): Promise<Collected<NonNullable<ReturnType<typeof buildRankingsSection>>>> {
  const section = "Rankings";
  try {
    const configs =
      await RankTrackingRepository.getConfigsForProject(projectId);
    if (configs.length === 0)
      return skip(section, "No rank tracker is set up.");
    const rows: RankTrackingRow[] = [];
    for (const config of configs) {
      const latest = await getLatestResults(
        config.id,
        projectId,
        COMPARE_PERIOD[days] ?? "30d",
      );
      rows.push(...latest.rows);
    }
    const data = buildRankingsSection(rows);
    return data ? { data } : skip(section, "No rank checks have run yet.");
  } catch (error) {
    console.error("[client-report] rankings section failed", {
      projectId,
      error,
    });
    return skip(section, "Rank tracking data could not be loaded.");
  }
}

export async function collectSiteHealth(
  projectId: string,
): Promise<Collected<ReturnType<typeof buildSiteHealthSection>>> {
  const section = "Site health";
  try {
    const audits = await AuditRepository.getAuditsByProject(projectId);
    const audit = audits.find((row) => row.status === AuditStatus.Completed);
    if (!audit) return skip(section, "No completed site audit yet.");
    const issues = await getIssueTypePageCountsForAudit(audit.id);
    return { data: buildSiteHealthSection(audit, issues) };
  } catch (error) {
    console.error("[client-report] site health section failed", {
      projectId,
      error,
    });
    return skip(section, "Site audit data could not be loaded.");
  }
}
