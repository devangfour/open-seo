import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { projectsQueryOptions } from "@/client/features/projects/projectQueries";
import { splitCompetitors } from "@/types/schemas/competitor-gap";

/** The lookup a gap page's URL describes; the own domain defaults to the project's. */
export function useGapLookup(
  projectId: string,
  search: { domain?: string; competitors?: string },
) {
  const projectDomain =
    useQuery(projectsQueryOptions()).data?.find(
      (project) => project.id === projectId,
    )?.domain ?? "";
  const domain = search.domain?.trim() || projectDomain;
  const competitors = useMemo(
    () => splitCompetitors(search.competitors),
    [search.competitors],
  );
  return {
    domain,
    competitors,
    hasLookup: domain !== "" && competitors.length > 0,
  };
}
