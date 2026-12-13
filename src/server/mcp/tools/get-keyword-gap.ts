import { z } from "zod";
import { KeywordGapService } from "@/server/features/keyword-gap/services/KeywordGapService";
import { mcpResponse } from "@/server/mcp/formatters";
import { buildProjectMeta } from "@/server/mcp/context";
import {
  looseObjectOutputSchema,
  optionalMetaOutputSchema,
} from "@/server/mcp/output-schemas";
import { withMcpProjectAuth } from "@/server/mcp/project-auth";
import {
  languageCodeSchema,
  locationCodeSchema,
  projectIdSchema,
} from "@/server/mcp/schemas";
import { formatMcpTable, type McpTableColumn } from "@/server/mcp/table";
import { resolveLabsMarket } from "@/shared/keyword-locations";
import {
  assertLabsLocationCode,
  assertLanguageForLocation,
} from "@/server/lib/market";
import { AppError } from "@/server/lib/errors";
import { MAX_GAP_COMPETITORS } from "@/types/schemas/competitor-gap";
import type { KeywordGapRow } from "@/server/features/keyword-gap/services/KeywordGapService";

const inputSchema = {
  projectId: projectIdSchema,
  domain: z
    .string()
    .min(1)
    .max(253)
    .optional()
    .describe("Your domain. Defaults to the project's domain."),
  competitors: z
    .array(z.string().min(1).max(253))
    .min(1)
    .max(MAX_GAP_COMPETITORS)
    .describe(`1 to ${MAX_GAP_COMPETITORS} competitor domains.`),
  locationCode: locationCodeSchema.optional(),
  languageCode: languageCodeSchema.optional(),
} as const;

type Args = z.infer<z.ZodObject<typeof inputSchema>>;

function gapColumns(competitors: string[]): McpTableColumn<KeywordGapRow>[] {
  return [
    { header: "keyword", value: (row) => row.keyword },
    { header: "volume", value: (row) => row.searchVolume },
    { header: "difficulty", value: (row) => row.keywordDifficulty },
    { header: "cpc", value: (row) => row.cpc },
    { header: "intent", value: (row) => row.intent },
    { header: "your position", value: (row) => row.yourPosition },
    ...competitors.map((competitor, index) => ({
      header: `${competitor} position`,
      value: (row: KeywordGapRow) => row.competitorPositions[index],
    })),
  ];
}

export const getKeywordGapTool = {
  name: "get_keyword_gap",
  config: {
    title: "Get keyword gap",
    description:
      "Find Google organic keywords that competitors rank for and your domain does not ('missing'), and shared keywords where a competitor outranks you ('weaker'). Up to 200 rows per competitor and list, best search volume first. Costs roughly 95 credits per competitor (two lookups); cached for 12 hours. To save the keywords you want, use save_keywords.",
    inputSchema,
    outputSchema: z.looseObject({
      domain: z.string(),
      competitors: z.array(z.string()),
      missing: z.array(looseObjectOutputSchema),
      weaker: z.array(looseObjectOutputSchema),
      ...optionalMetaOutputSchema,
    }),
    annotations: {
      readOnlyHint: false,
      openWorldHint: true,
      destructiveHint: false,
    },
  },
  handler: withMcpProjectAuth(async (args: Args, context) => {
    const { locationCode, languageCode } = resolveLabsMarket(
      args,
      context.project,
    );
    assertLabsLocationCode(locationCode);
    assertLanguageForLocation(locationCode, languageCode);
    const domain = args.domain ?? context.project.domain;
    if (!domain) {
      throw new AppError(
        "VALIDATION_ERROR",
        "This project has no domain. Pass domain.",
      );
    }
    const result = await KeywordGapService.getGap(
      {
        projectId: args.projectId,
        domain,
        competitors: args.competitors,
        locationCode,
        languageCode,
      },
      context.billing,
    );
    const columns = gapColumns(result.competitors);
    const section = (title: string, rows: KeywordGapRow[]) =>
      rows.length === 0
        ? `${title}: none found.`
        : `${title} (${rows.length}):\n${formatMcpTable(rows, columns, 16_000)}`;
    return mcpResponse({
      text: [
        `Keyword gap for ${result.domain} against ${result.competitors.join(", ")}:`,
        section("Missing keywords", result.missing),
        section("Keywords where a competitor outranks you", result.weaker),
      ].join("\n\n"),
      meta: buildProjectMeta(
        context,
        args.projectId,
        `/p/${args.projectId}/keyword-gap`,
        {
          domain: result.domain,
          competitors: result.competitors.join(","),
          loc: locationCode,
        },
      ),
      structuredContent: result,
    });
  }),
};
