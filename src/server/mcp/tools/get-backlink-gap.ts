import { z } from "zod";
import { BacklinkGapService } from "@/server/features/backlink-gap/services/BacklinkGapService";
import { mcpResponse } from "@/server/mcp/formatters";
import { buildProjectMeta } from "@/server/mcp/context";
import {
  looseObjectOutputSchema,
  optionalMetaOutputSchema,
} from "@/server/mcp/output-schemas";
import { withMcpProjectAuth } from "@/server/mcp/project-auth";
import { projectIdSchema } from "@/server/mcp/schemas";
import { formatMcpTable, type McpTableColumn } from "@/server/mcp/table";
import { AppError } from "@/server/lib/errors";
import { MAX_GAP_COMPETITORS } from "@/types/schemas/competitor-gap";
import type { BacklinkGapRow } from "@/server/features/backlink-gap/services/BacklinkGapService";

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
} as const;

type Args = z.infer<z.ZodObject<typeof inputSchema>>;

const COLUMNS: McpTableColumn<BacklinkGapRow>[] = [
  { header: "domain", value: (row) => row.domain },
  { header: "rank", value: (row) => row.rank },
  { header: "links to", value: (row) => row.linksTo.join(", ") },
  { header: "backlinks", value: (row) => row.backlinks },
  { header: "first seen", value: (row) => row.firstSeen },
];

export const getBacklinkGapTool = {
  name: "get_backlink_gap",
  config: {
    title: "Get backlink gap",
    description:
      "Find referring domains that link to competitors but not to your domain, strongest domain rank first, with which competitors each one links to. Up to 200 domains per competitor. Costs roughly 40 credits per competitor; cached for 12 hours. Self-hosted deployments need the Backlinks API enabled on their DataForSEO account. For one site's own profile, use get_backlinks_overview.",
    inputSchema,
    outputSchema: z.looseObject({
      domain: z.string(),
      competitors: z.array(z.string()),
      rows: z.array(looseObjectOutputSchema),
      ...optionalMetaOutputSchema,
    }),
    annotations: {
      readOnlyHint: false,
      openWorldHint: true,
      destructiveHint: false,
    },
  },
  handler: withMcpProjectAuth(async (args: Args, context) => {
    const domain = args.domain ?? context.project.domain;
    if (!domain) {
      throw new AppError(
        "VALIDATION_ERROR",
        "This project has no domain. Pass domain.",
      );
    }
    const result = await BacklinkGapService.getGap(
      { projectId: args.projectId, domain, competitors: args.competitors },
      context.billing,
    );
    return mcpResponse({
      text:
        result.rows.length === 0
          ? `No referring domains link to ${result.competitors.join(", ")} without also linking to ${result.domain}.`
          : `Referring domains linking to ${result.competitors.join(", ")} but not ${result.domain} (${result.rows.length}):\n${formatMcpTable(result.rows, COLUMNS)}`,
      meta: buildProjectMeta(
        context,
        args.projectId,
        `/p/${args.projectId}/backlink-gap`,
        { domain: result.domain, competitors: result.competitors.join(",") },
      ),
      structuredContent: result,
    });
  }),
};
