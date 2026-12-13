import { z } from "zod";
import {
  optionalSearchPositiveIntParam,
  searchTextParam,
} from "@/types/schemas/domain";

export const MAX_GAP_COMPETITORS = 3;

const gapDomain = z.string().trim().min(1).max(253);
const gapCompetitors = z.array(gapDomain).min(1).max(MAX_GAP_COMPETITORS);

export const keywordGapInputSchema = z.object({
  projectId: z.string().uuid(),
  domain: gapDomain,
  competitors: gapCompetitors,
  locationCode: z.number().int().positive().optional(),
  languageCode: z.string().min(2).max(8).optional(),
});

export const backlinkGapInputSchema = z.object({
  projectId: z.string().uuid(),
  domain: gapDomain,
  competitors: gapCompetitors,
});

/** URL state of both gap pages: `competitors` is comma-separated. */
export const keywordGapSearchSchema = z.object({
  domain: searchTextParam,
  competitors: searchTextParam,
  loc: optionalSearchPositiveIntParam,
  tab: z.enum(["missing", "weaker"]).optional().catch(undefined),
});

export const backlinkGapSearchSchema = z.object({
  domain: searchTextParam,
  competitors: searchTextParam,
});

export function splitCompetitors(value: string | undefined): string[] {
  return (value ?? "")
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, MAX_GAP_COMPETITORS);
}
