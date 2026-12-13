import { useQuery } from "@tanstack/react-query";
import { FilePdfIcon } from "@phosphor-icons/react";
import { Panel, SectionMessage } from "@/client/components/optic";
import { ReportForm } from "@/client/features/client-report/ClientReportForm";
import { projectsQueryOptions } from "@/client/features/projects/projectQueries";
import {
  GhostRows,
  LoadError,
  Section,
  WorkspacePage,
} from "@/client/features/settings/optic/layout";
import { getClientReportStatus } from "@/serverFunctions/client-report";

export function ClientReportPage({ projectId }: { projectId: string }) {
  const status = useQuery({
    queryKey: ["client-report-status", projectId],
    queryFn: () => getClientReportStatus({ data: { projectId } }),
    staleTime: 60_000,
  });
  const project = useQuery(projectsQueryOptions()).data?.find(
    (item) => item.id === projectId,
  );

  let body;
  if (status.isError) {
    body = (
      <LoadError
        error={status.error}
        fallback="Couldn't check the PDF service."
        onRetry={() => void status.refetch()}
        retrying={status.isFetching}
      />
    );
  } else if (status.isPending || !project) {
    body = (
      <Section title="Branding">
        <GhostRows rows={4} label="Loading the report form" />
      </Section>
    );
  } else if (!status.data.configured) {
    body = (
      <Panel>
        <SectionMessage
          size="page"
          icon={FilePdfIcon}
          tone="warn"
          title="PDF service not configured"
        >
          Client reports are rendered by a Gotenberg service. Set GOTENBERG_URL
          to its address (the Rankora Compose file does this for you), then
          reload this page.
        </SectionMessage>
      </Panel>
    );
  } else {
    body = (
      <ReportForm projectId={projectId} defaultClientName={project.name} />
    );
  }

  return (
    <WorkspacePage
      title="Client Report"
      description="A white-label PDF of search performance, rankings and site health, with your agency's branding."
    >
      {body}
    </WorkspacePage>
  );
}
