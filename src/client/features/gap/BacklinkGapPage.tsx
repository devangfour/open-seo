import { sortBy } from "remeda";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LinkBreakIcon, MagnifyingGlassMinusIcon } from "@phosphor-icons/react";
import {
  DataGrid,
  ExportMenu,
  Favicon,
  fmtInt,
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
  type GridColumn,
} from "@/client/components/optic";
import { FailedMessage } from "@/client/features/domain/components/States";
import { GapSearchBar } from "@/client/features/gap/GapSearchBar";
import {
  GapFirstRun,
  GapFoot,
  GapSummary,
} from "@/client/features/gap/GapParts";
import { useGapLookup } from "@/client/features/gap/gapRoute";
import { exportRows, type ExportFormat } from "@/client/lib/exportRows";
import { getErrorCode } from "@/client/lib/error-messages";
import { getBacklinkGap } from "@/serverFunctions/backlink-gap";
import type { BacklinkGapRow } from "@/server/features/backlink-gap/services/BacklinkGapService";

const PAGE_SIZE = 50;
const NO_ROWS: BacklinkGapRow[] = [];
const GHOST_COLUMNS: GridColumn<unknown>[] = [
  {
    id: "domain",
    header: "Domain",
    width: "minmax(180px, 1.5fr)",
    cell: () => null,
  },
  { id: "rank", header: "Rank", width: "80px", align: "end", cell: () => null },
];

type SortField = "rank" | "backlinks";
type Search = { domain?: string; competitors?: string };

function nil(value: number | null) {
  return value == null ? <span className="o-nil">–</span> : fmtInt(value);
}

export function BacklinkGapPage({
  projectId,
  search,
  onSearchChange,
}: {
  projectId: string;
  search: Search;
  onSearchChange: (update: Search) => void;
}) {
  const lookup = useGapLookup(projectId, search);
  const query = useQuery({
    enabled: lookup.hasLookup,
    queryKey: ["backlink-gap", projectId, lookup.domain, lookup.competitors],
    queryFn: () =>
      getBacklinkGap({
        data: {
          projectId,
          domain: lookup.domain,
          competitors: lookup.competitors,
        },
      }),
    staleTime: 5 * 60_000,
    // Out of credits, a retry cannot succeed, so show the get-credits card now.
    retry: (failureCount, error) =>
      failureCount < 3 && getErrorCode(error) !== "INSUFFICIENT_CREDITS",
  });

  const viewKey = `${lookup.domain}|${lookup.competitors.join(",")}`;
  const [view, setView] = useState({
    key: viewKey,
    sort: { field: "rank" as SortField, dir: "desc" as "asc" | "desc" },
    page: 1,
  });
  const current =
    view.key === viewKey ? view : { ...view, key: viewKey, page: 1 };

  const result = query.data;
  const rows = result?.rows ?? NO_ROWS;
  const sorted = useMemo(() => {
    const { field, dir } = current.sort;
    return sortBy(rows, [(row) => row[field] ?? -1, dir]);
  }, [rows, current.sort]);
  const pageRows = sorted.slice(
    (current.page - 1) * PAGE_SIZE,
    current.page * PAGE_SIZE,
  );
  const competitorCount =
    result?.competitors.length ?? lookup.competitors.length;

  const exportAll = (format: ExportFormat) =>
    void exportRows({
      format,
      feature: "backlink_gap",
      headers: ["Domain", "Rank", "Links to", "Backlinks", "First seen"],
      rows: sorted.map((row) => [
        row.domain,
        row.rank,
        row.linksTo.join(", "),
        row.backlinks,
        row.firstSeen,
      ]),
      filename: `${lookup.domain}-backlink-gap`,
    });

  const columns: GridColumn<BacklinkGapRow>[] = [
    {
      id: "domain",
      header: "Referring domain",
      width: "minmax(180px, 1.5fr)",
      cell: (row) => (
        <a
          className="o-kw"
          href={`https://${row.domain}`}
          target="_blank"
          rel="noreferrer"
          title={row.domain}
        >
          <Favicon domain={row.domain} />
          <span>{row.domain}</span>
        </a>
      ),
    },
    {
      id: "rank",
      header: "Domain rank",
      width: "112px",
      align: "end",
      sortable: true,
      help: "Authority of the referring domain, 0–100",
      cell: (row) => nil(row.rank),
    },
    {
      id: "links",
      header: "Links to",
      width: "minmax(160px, 1fr)",
      help: "The competitors this domain links to",
      cell: (row) => (
        <span title={row.linksTo.join(", ")}>
          <b>
            {row.linksTo.length} of {competitorCount}
          </b>{" "}
          <span className="o-muted">{row.linksTo.join(", ")}</span>
        </span>
      ),
    },
    {
      id: "backlinks",
      header: "Backlinks",
      width: "96px",
      align: "end",
      sortable: true,
      help: "Links from this domain to the competitors",
      hideBelow: 640,
      cell: (row) => nil(row.backlinks),
    },
    {
      id: "firstSeen",
      header: "First seen",
      width: "112px",
      align: "end",
      hideBelow: 800,
      cell: (row) => row.firstSeen ?? <span className="o-nil">–</span>,
    },
  ];

  let content;
  if (!lookup.hasLookup) {
    content = (
      <GapFirstRun
        icon={LinkBreakIcon}
        title="Find sites that link to your competitors"
        body="Compare your site with up to three competitors to see which referring domains link to them but not to you. These are your best link-building targets."
        steps={[
          {
            title: "Add your domain",
            body: "It starts as your project's site.",
          },
          {
            title: "Add competitors",
            body: "Up to three sites you compete with.",
          },
          { title: "Pick targets", body: "Strongest domains come first." },
        ]}
      />
    );
  } else if (query.isError && !result) {
    content = (
      <Panel>
        <FailedMessage
          divider={false}
          error={query.error}
          title="This comparison didn't go through"
          fallback="Comparison failed."
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      </Panel>
    );
  } else {
    content = (
      <>
        {result ? (
          <GapSummary
            domain={result.domain}
            competitors={result.competitors}
            metrics={[
              { label: "Link gap domains", value: result.rows.length },
              {
                label: "Link to 2 or more",
                value: result.rows.filter((row) => row.linksTo.length > 1)
                  .length,
              },
            ]}
          />
        ) : null}
        <Panel className="o-results">
          <PanelHead
            title="Backlink gap"
            actions={
              <ExportMenu
                disabled={sorted.length === 0}
                label={`Export ${fmtInt(sorted.length)} ${sorted.length === 1 ? "domain" : "domains"}`}
                onExport={exportAll}
              />
            }
          />
          {!result ? (
            <DataGrid
              label="Backlink gap"
              loading={8}
              columns={GHOST_COLUMNS}
              rows={[]}
              getRowId={() => ""}
            />
          ) : rows.length === 0 ? (
            <SectionMessage
              divider
              icon={MagnifyingGlassMinusIcon}
              title="No link gap found"
            >
              Every domain that links to these competitors already links to you,
              or the competitors have no backlinks yet. Try other competitors.
            </SectionMessage>
          ) : (
            <>
              <DataGrid
                label="Backlink gap"
                columns={columns}
                rows={pageRows}
                getRowId={(row) => row.domain}
                sort={current.sort}
                onSort={(field) => {
                  if (field !== "rank" && field !== "backlinks") return;
                  setView({
                    ...current,
                    page: 1,
                    sort: {
                      field,
                      dir:
                        current.sort.field === field &&
                        current.sort.dir === "desc"
                          ? "asc"
                          : "desc",
                    },
                  });
                }}
              />
              <GapFoot
                noun={{ one: "domain", many: "domains" }}
                total={sorted.length}
                page={current.page}
                pageSize={PAGE_SIZE}
                onPage={(page) => setView({ ...current, page })}
              />
            </>
          )}
        </Panel>
      </>
    );
  }

  return (
    <div className="o-area-domain contents">
      <PageFrame
        head={
          <PageHead
            title="Backlink Gap"
            description="Sites that link to your competitors but not to you."
          />
        }
        band={
          <GapSearchBar
            domain={lookup.domain}
            competitors={lookup.competitors}
            onSearch={({ domain, competitors }) =>
              onSearchChange({ domain, competitors: competitors.join(",") })
            }
          />
        }
      >
        {content}
      </PageFrame>
    </div>
  );
}
