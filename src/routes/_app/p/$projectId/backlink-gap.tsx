import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BacklinkGapPage } from "@/client/features/gap/BacklinkGapPage";
import { backlinkGapSearchSchema } from "@/types/schemas/competitor-gap";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/backlink-gap")({
  head: () => pageHead("Backlink Gap"),
  validateSearch: backlinkGapSearchSchema,
  component: BacklinkGapRoute,
});

function BacklinkGapRoute() {
  const { projectId } = Route.useParams();
  const navigate = useNavigate({ from: Route.fullPath });
  const search = Route.useSearch();

  return (
    <BacklinkGapPage
      projectId={projectId}
      search={search}
      onSearchChange={(update) =>
        void navigate({ search: () => update, replace: true })
      }
    />
  );
}
