import { createFileRoute } from "@tanstack/react-router";
import { ClientReportPage } from "@/client/features/client-report/ClientReportPage";
import { pageHead } from "@/client/lib/pageHead";

export const Route = createFileRoute("/_app/p/$projectId/client-report")({
  head: () => pageHead("Client Report"),
  component: ClientReportRoute,
});

function ClientReportRoute() {
  const { projectId } = Route.useParams();
  return <ClientReportPage key={projectId} projectId={projectId} />;
}
