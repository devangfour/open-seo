import { z } from "zod";
import { dataforseoPost } from "@/server/lib/dataforseo/core";
import {
  assertOk,
  buildTaskBilling,
  parseTaskItems,
  type DataforseoApiResponse,
  type DataforseoItemsTask,
} from "@/server/lib/dataforseo/envelope";

// https://docs.dataforseo.com/v3/dataforseo_labs/google/domain_intersection/live/

const serpElementSchema = z
  .object({
    rank_group: z.number().nullable().optional(),
    rank_absolute: z.number().nullable().optional(),
    url: z.string().nullable().optional(),
  })
  .passthrough()
  .nullable()
  .optional();

const domainIntersectionItemSchema = z
  .object({
    keyword_data: z
      .object({
        keyword: z.string().nullable().optional(),
        keyword_info: z
          .object({
            search_volume: z.number().nullable().optional(),
            cpc: z.number().nullable().optional(),
          })
          .passthrough()
          .nullable()
          .optional(),
        keyword_properties: z
          .object({ keyword_difficulty: z.number().nullable().optional() })
          .passthrough()
          .nullable()
          .optional(),
        search_intent_info: z
          .object({ main_intent: z.string().nullable().optional() })
          .passthrough()
          .nullable()
          .optional(),
      })
      .passthrough()
      .nullable()
      .optional(),
    first_domain_serp_element: serpElementSchema,
    second_domain_serp_element: serpElementSchema,
  })
  .passthrough();

export type LabsDomainIntersectionItem = z.infer<
  typeof domainIntersectionItemSchema
>;

/**
 * Keywords where `target1` ranks. With `intersections: false`, only those
 * where `target2` does not rank; with `true`, only those where both do.
 */
export async function fetchLabsDomainIntersection(input: {
  target1: string;
  target2: string;
  intersections: boolean;
  locationCode: number;
  languageCode: string;
  limit: number;
}): Promise<
  DataforseoApiResponse<{
    items: LabsDomainIntersectionItem[];
    totalCount: number | null;
  }>
> {
  const response = await dataforseoPost<DataforseoItemsTask<unknown>>(
    "/v3/dataforseo_labs/google/domain_intersection/live",
    [
      {
        target1: input.target1,
        target2: input.target2,
        location_code: input.locationCode,
        language_code: input.languageCode,
        intersections: input.intersections,
        item_types: ["organic"],
        limit: input.limit,
        order_by: ["keyword_data.keyword_info.search_volume,desc"],
      },
    ],
  );
  const task = assertOk(response);
  return {
    data: {
      items: parseTaskItems(
        "google-domain-intersection-live",
        task,
        domainIntersectionItemSchema,
      ),
      totalCount: task.result?.[0]?.total_count ?? null,
    },
    billing: buildTaskBilling(task),
  };
}
