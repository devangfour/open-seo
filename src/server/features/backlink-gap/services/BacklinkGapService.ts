import { sortBy } from "remeda";
import { z } from "zod";
import { buildCacheKey, getCached, setCached } from "@/server/lib/r2-cache";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import type { CreditFeature } from "@/shared/billing-credit-features";
import {
  createDataforseoClient,
  normalizeBacklinksTarget,
} from "@/server/lib/dataforseo";

const BACKLINK_GAP_TTL_SECONDS = 12 * 60 * 60;
/** Rows asked of each call, best domain rank first. */
const GAP_ROWS_PER_CALL = 200;

const gapRowSchema = z.object({
  domain: z.string(),
  /** The referring domain's rank, 0-100. */
  rank: z.number().nullable(),
  /** Backlinks to the competitors in total. */
  backlinks: z.number().nullable(),
  /** Earliest first-seen date across the competitors, YYYY-MM-DD. */
  firstSeen: z.string().nullable(),
  /** The competitors this domain links to. */
  linksTo: z.array(z.string()),
});

const backlinkGapResultSchema = z.object({
  domain: z.string(),
  competitors: z.array(z.string()),
  rows: z.array(gapRowSchema),
  fetchedAt: z.string(),
});

export type BacklinkGapRow = z.infer<typeof gapRowSchema>;
export type BacklinkGapResult = z.infer<typeof backlinkGapResultSchema>;

type MeteringOverrides = { creditFeature?: CreditFeature };

async function getGap(
  input: { projectId: string; domain: string; competitors: string[] },
  billingCustomer: BillingCustomerContext,
  metering: MeteringOverrides = {},
): Promise<BacklinkGapResult> {
  const domain = normalizeBacklinksTarget(input.domain, {
    scope: "subdomains",
  }).apiTarget;
  const competitors = input.competitors.map(
    (competitor) =>
      normalizeBacklinksTarget(competitor, { scope: "subdomains" }).apiTarget,
  );

  const cacheKey = await buildCacheKey("backlink-gap", {
    organizationId: billingCustomer.organizationId,
    projectId: input.projectId,
    domain,
    competitors,
    limit: GAP_ROWS_PER_CALL,
  });
  const cached = backlinkGapResultSchema.safeParse(await getCached(cacheKey));
  if (cached.success) return cached.data;

  // One call per competitor: with a single target, "links to it but not to us"
  // is unambiguous, and merging here gives the per-domain competitor count.
  const dataforseo = createDataforseoClient(billingCustomer);
  const pages = await Promise.all(
    competitors.map((competitor) =>
      dataforseo.backlinks.domainIntersection({
        target: competitor,
        excludeTarget: domain,
        limit: GAP_ROWS_PER_CALL,
        ...metering,
      }),
    ),
  );

  const merged = new Map<string, BacklinkGapRow>();
  pages.forEach((page, index) => {
    for (const item of page.items) {
      const entry = item.domain_intersection?.["1"];
      const referring = entry?.target?.trim().toLowerCase();
      if (!entry || !referring) continue;
      const firstSeen = entry.first_seen?.slice(0, 10) ?? null;
      const row = merged.get(referring);
      if (!row) {
        merged.set(referring, {
          domain: referring,
          rank: entry.rank ?? null,
          backlinks: entry.backlinks ?? null,
          firstSeen,
          linksTo: [competitors[index]],
        });
        continue;
      }
      row.linksTo.push(competitors[index]);
      row.rank = Math.max(row.rank ?? 0, entry.rank ?? 0) || null;
      if (entry.backlinks != null) {
        row.backlinks = (row.backlinks ?? 0) + entry.backlinks;
      }
      if (firstSeen && (!row.firstSeen || firstSeen < row.firstSeen)) {
        row.firstSeen = firstSeen;
      }
    }
  });

  const result: BacklinkGapResult = {
    domain,
    competitors,
    // Strongest domain first.
    rows: sortBy(
      [...merged.values()],
      [(row) => row.rank ?? 0, "desc"],
      [(row) => row.linksTo.length, "desc"],
    ),
    fetchedAt: new Date().toISOString(),
  };

  if (result.rows.length > 0) {
    await setCached(cacheKey, result, BACKLINK_GAP_TTL_SECONDS).catch(
      (error: unknown) => {
        console.error("backlink-gap.cache-write failed:", error);
      },
    );
  }
  return result;
}

export const BacklinkGapService = { getGap } as const;
