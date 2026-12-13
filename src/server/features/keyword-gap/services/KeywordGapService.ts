import { sortBy } from "remeda";
import { z } from "zod";
import { buildCacheKey, getCached, setCached } from "@/server/lib/r2-cache";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import type { CreditFeature } from "@/shared/billing-credit-features";
import { createDataforseoClient } from "@/server/lib/dataforseo";
import type { LabsDomainIntersectionItem } from "@/server/lib/dataforseo/labsDomainIntersection";
import { parseResearchTargetOrThrow } from "@/server/lib/domainUtils";
import { normalizeIntent } from "@/server/features/keywords/services/research/helpers";

/** Gap data is refreshed every 12 hours, like Domain Overview. */
const KEYWORD_GAP_TTL_SECONDS = 12 * 60 * 60;
/** Rows asked of each call, best search volume first. */
const GAP_ROWS_PER_CALL = 200;

const gapRowSchema = z.object({
  keyword: z.string(),
  searchVolume: z.number().nullable(),
  keywordDifficulty: z.number().nullable(),
  cpc: z.number().nullable(),
  intent: z.enum([
    "informational",
    "commercial",
    "transactional",
    "navigational",
    "unknown",
  ]),
  /** The searched domain's position; null when it does not rank. */
  yourPosition: z.number().nullable(),
  /** One entry per competitor, in the order they were searched. */
  competitorPositions: z.array(z.number().nullable()),
});

const keywordGapResultSchema = z.object({
  domain: z.string(),
  competitors: z.array(z.string()),
  /** Competitors rank, the domain does not. */
  missing: z.array(gapRowSchema),
  /** Both rank, and a competitor ranks higher. */
  weaker: z.array(gapRowSchema),
  fetchedAt: z.string(),
});

export type KeywordGapRow = z.infer<typeof gapRowSchema>;
export type KeywordGapResult = z.infer<typeof keywordGapResultSchema>;

type KeywordGapInput = {
  projectId: string;
  domain: string;
  competitors: string[];
  locationCode: number;
  languageCode: string;
};

type MeteringOverrides = { creditFeature?: CreditFeature };

function rankOf(
  element: LabsDomainIntersectionItem["first_domain_serp_element"],
) {
  return element?.rank_absolute ?? element?.rank_group ?? null;
}

/**
 * Folds each competitor's rows into one row per keyword. Metrics come from
 * the first row seen; positions line up with `competitors`.
 */
function mergeRows(
  perCompetitor: LabsDomainIntersectionItem[][],
): KeywordGapRow[] {
  const merged = new Map<string, KeywordGapRow>();
  perCompetitor.forEach((items, competitorIndex) => {
    for (const item of items) {
      const keyword = item.keyword_data?.keyword?.trim().toLowerCase();
      if (!keyword) continue;
      let row = merged.get(keyword);
      if (!row) {
        const data = item.keyword_data;
        row = {
          keyword,
          searchVolume: data?.keyword_info?.search_volume ?? null,
          keywordDifficulty:
            data?.keyword_properties?.keyword_difficulty ?? null,
          cpc: data?.keyword_info?.cpc ?? null,
          intent: normalizeIntent(data?.search_intent_info?.main_intent),
          yourPosition: rankOf(item.second_domain_serp_element),
          competitorPositions: perCompetitor.map(() => null),
        };
        merged.set(keyword, row);
      }
      row.competitorPositions[competitorIndex] = rankOf(
        item.first_domain_serp_element,
      );
    }
  });
  return sortBy([...merged.values()], [(row) => row.searchVolume ?? 0, "desc"]);
}

function bestCompetitorPosition(row: KeywordGapRow) {
  const ranks = row.competitorPositions.filter((rank) => rank != null);
  return ranks.length > 0 ? Math.min(...ranks) : null;
}

async function getGap(
  input: KeywordGapInput,
  billingCustomer: BillingCustomerContext,
  metering: MeteringOverrides = {},
): Promise<KeywordGapResult> {
  const domain = parseResearchTargetOrThrow(
    input.domain,
    "subdomains",
  ).hostname;
  const competitors = input.competitors.map(
    (competitor) =>
      parseResearchTargetOrThrow(competitor, "subdomains").hostname,
  );

  const cacheKey = await buildCacheKey("keyword-gap", {
    organizationId: billingCustomer.organizationId,
    projectId: input.projectId,
    domain,
    competitors,
    locationCode: input.locationCode,
    languageCode: input.languageCode,
    limit: GAP_ROWS_PER_CALL,
  });
  const cached = keywordGapResultSchema.safeParse(await getCached(cacheKey));
  if (cached.success) return cached.data;

  const dataforseo = createDataforseoClient(billingCustomer);
  const call = (competitor: string, intersections: boolean) =>
    dataforseo.labs.domainIntersection({
      target1: competitor,
      target2: domain,
      intersections,
      locationCode: input.locationCode,
      languageCode: input.languageCode,
      limit: GAP_ROWS_PER_CALL,
      ...metering,
    });
  const [missingPages, sharedPages] = await Promise.all([
    Promise.all(competitors.map((competitor) => call(competitor, false))),
    Promise.all(competitors.map((competitor) => call(competitor, true))),
  ]);

  const result: KeywordGapResult = {
    domain,
    competitors,
    missing: mergeRows(missingPages.map((page) => page.items)),
    weaker: mergeRows(sharedPages.map((page) => page.items)).filter((row) => {
      const best = bestCompetitorPosition(row);
      return (
        best != null && row.yourPosition != null && best < row.yourPosition
      );
    }),
    fetchedAt: new Date().toISOString(),
  };

  if (result.missing.length + result.weaker.length > 0) {
    await setCached(cacheKey, result, KEYWORD_GAP_TTL_SECONDS).catch(
      (error: unknown) => {
        console.error("keyword-gap.cache-write failed:", error);
      },
    );
  }
  return result;
}

export const KeywordGapService = { getGap } as const;
