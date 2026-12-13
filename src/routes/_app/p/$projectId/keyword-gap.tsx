import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { KeywordGapPage } from "@/client/features/gap/KeywordGapPage";
import { keywordGapSearchSchema } from "@/types/schemas/competitor-gap";
import { pageHead } from "@/client/lib/pageHead";
import { currencyQueryOptions } from "@/client/features/settings/currencyQueries";
import { queryClient } from "@/client/tanstack-db/queryClient";

export const Route = createFileRoute("/_app/p/$projectId/keyword-gap")({
  head: () => pageHead("Keyword Gap"),
  validateSearch: keywordGapSearchSchema,
  // CPC shows in the user's currency (see useMoney).
  loader: () => queryClient.ensureQueryData(currencyQueryOptions()),
  component: KeywordGapRoute,
});

function KeywordGapRoute() {
  const { projectId } = Route.useParams();
  const navigate = useNavigate({ from: Route.fullPath });
  const search = Route.useSearch();

  return (
    <KeywordGapPage
      projectId={projectId}
      search={search}
      onSearchChange={(update) =>
        void navigate({ search: () => update, replace: true })
      }
    />
  );
}
