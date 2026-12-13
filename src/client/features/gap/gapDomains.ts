import { normalizeDomain } from "@/types/schemas/domain";
import { isValidDomainHost } from "@/shared/researchScope";
import {
  MAX_GAP_COMPETITORS,
  splitCompetitors,
} from "@/types/schemas/competitor-gap";

/** A bare hostname from a domain or URL a person typed, or null. */
function toHostname(value: string): string | null {
  try {
    const hostname = normalizeDomain(value);
    return hostname.includes(".") && isValidDomainHost(hostname)
      ? hostname
      : null;
  } catch {
    return null;
  }
}

export type GapValues = { domain: string; competitors: string };

/** Field errors for the gap search bar, or null when it can run. */
export function getGapValidationErrors(value: GapValues) {
  const fields: Record<string, string> = {};
  if (!toHostname(value.domain)) {
    fields.domain = "Enter your domain, like example.com";
  }
  const competitors = splitCompetitors(value.competitors);
  const all = value.competitors.split(/[\s,]+/).filter(Boolean);
  if (competitors.length === 0) {
    fields.competitors = "Add at least one competitor domain";
  } else if (all.length > MAX_GAP_COMPETITORS) {
    fields.competitors = `Use up to ${MAX_GAP_COMPETITORS} competitors`;
  } else if (competitors.some((item) => !toHostname(item))) {
    fields.competitors = "Use domains like competitor.com, separated by commas";
  }
  return Object.keys(fields).length > 0 ? { fields } : null;
}

/** The hostnames to search, deduplicated; the own domain is not a competitor. */
export function toGapSearch(value: GapValues) {
  const domain = toHostname(value.domain) ?? value.domain;
  const competitors = [
    ...new Set(
      splitCompetitors(value.competitors).map(
        (item) => toHostname(item) ?? item,
      ),
    ),
  ].filter((item) => item !== domain);
  return { domain, competitors };
}
