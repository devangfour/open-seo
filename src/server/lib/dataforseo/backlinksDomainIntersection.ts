import { z } from "zod";
import { createDataforseoBillingClassifier } from "@/server/lib/dataforseoBillingClassification";
import { dataforseoPost } from "@/server/lib/dataforseo/core";
import {
  assertOk,
  buildTaskBilling,
  parseTaskItems,
  parseTaskTotalCount,
} from "@/server/lib/dataforseo/envelope";

// https://docs.dataforseo.com/v3/backlinks/domain_intersection/live/

const classifyBacklinksError = createDataforseoBillingClassifier({
  pathPrefix: "/backlinks/",
  billingIssueCode: "BACKLINKS_BILLING_ISSUE",
  billingIssueMessage:
    "The connected DataForSEO account has a billing or balance issue",
});

// Keyed by target position ("1" for our single target). `target` is the
// referring domain; `rank` is that domain's rank.
const intersectionTargetSchema = z
  .object({
    target: z.string().nullable().optional(),
    rank: z.number().nullable().optional(),
    backlinks: z.number().nullable().optional(),
    first_seen: z.string().nullable().optional(),
    referring_pages: z.number().nullable().optional(),
  })
  .passthrough();

const backlinksDomainIntersectionItemSchema = z
  .object({
    domain_intersection: z
      .record(z.string(), intersectionTargetSchema)
      .nullable()
      .optional(),
  })
  .passthrough();

/**
 * Referring domains that link to `target` but not to `excludeTarget`, best
 * domain rank first.
 */
export async function fetchBacklinksDomainIntersection(input: {
  target: string;
  excludeTarget: string;
  limit: number;
}) {
  const path = "/v3/backlinks/domain_intersection/live";
  const response = await dataforseoPost(
    path,
    [
      {
        targets: { "1": input.target },
        exclude_targets: [input.excludeTarget],
        include_subdomains: true,
        include_indirect_links: true,
        exclude_internal_backlinks: true,
        backlinks_status_type: "live",
        rank_scale: "one_hundred",
        order_by: ["1.rank,desc"],
        limit: input.limit,
      },
    ],
    { classify: classifyBacklinksError },
  );
  const task = assertOk(response, {
    classify: classifyBacklinksError,
    classifyPath: path,
  });
  return {
    data: {
      items: parseTaskItems(
        "backlinks-domain-intersection-live",
        task,
        backlinksDomainIntersectionItemSchema,
      ),
      totalCount: parseTaskTotalCount(task),
    },
    billing: buildTaskBilling(task),
  };
}
