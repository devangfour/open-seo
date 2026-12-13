import { sortBy } from "remeda";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  IntersectSquareIcon,
  MagnifyingGlassMinusIcon,
} from "@phosphor-icons/react";
import {
  DataGrid,
  ExportMenu,
  fmtInt,
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
  Seg,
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
import { KeywordGapDock } from "@/client/features/gap/KeywordGapDock";
import { keywordGapToTable } from "@/client/features/gap/keywordGapExport";
import {
  KeywordGapTable,
  sortValue,
  type KeywordGapSort,
  type KeywordGapSortField,
} from "@/client/features/gap/KeywordGapTable";
import {
  DEFAULT_LOCATION_CODE,
  isLabsLocationCode,
} from "@/client/features/keywords/locations";
import { useProjectMarket } from "@/client/features/projects/useProjectMarket";
import { exportRows, type ExportFormat } from "@/client/lib/exportRows";
import { getErrorCode } from "@/client/lib/error-messages";
import { useMoney } from "@/client/lib/useMoney";
import { getKeywordGap } from "@/serverFunctions/keyword-gap";
import type { KeywordGapRow } from "@/server/features/keyword-gap/services/KeywordGapService";

const PAGE_SIZE = 50;
const NO_ROWS: KeywordGapRow[] = [];
const GHOST_COLUMNS: GridColumn<unknown>[] = [
  {
    id: "keyword",
    header: "Keyword",
    width: "minmax(180px, 1.5fr)",
    cell: () => null,
  },
  {
    id: "volume",
    header: "Volume",
    width: "96px",
    align: "end",
    cell: () => null,
  },
  {
    id: "difficulty",
    header: "Difficulty",
    width: "112px",
    align: "end",
    cell: () => null,
  },
];

type Tab = "missing" | "weaker";
type Search = {
  domain?: string;
  competitors?: string;
  loc?: number;
  tab?: Tab;
};

export function KeywordGapPage({
  projectId,
  search,
  onSearchChange,
}: {
  projectId: string;
  search: Search;
  onSearchChange: (update: Search) => void;
}) {
  const money = useMoney();
  const market = useProjectMarket(projectId);
  const lookup = useGapLookup(projectId, search);
  const defaultLocation =
    market && isLabsLocationCode(market.locationCode)
      ? market.locationCode
      : DEFAULT_LOCATION_CODE;
  const locationCode = search.loc ?? defaultLocation;
  const tab: Tab = search.tab ?? "missing";

  const query = useQuery({
    enabled: lookup.hasLookup,
    queryKey: [
      "keyword-gap",
      projectId,
      lookup.domain,
      lookup.competitors,
      search.loc,
    ],
    queryFn: () =>
      getKeywordGap({
        data: {
          projectId,
          domain: lookup.domain,
          competitors: lookup.competitors,
          locationCode: search.loc,
        },
      }),
    staleTime: 5 * 60_000,
    // Out of credits, a retry cannot succeed, so show the get-credits card now.
    retry: (failureCount, error) =>
      failureCount < 3 && getErrorCode(error) !== "INSUFFICIENT_CREDITS",
  });

  // Sort, page and selection belong to one lookup and one tab.
  const viewKey = `${lookup.domain}|${lookup.competitors.join(",")}|${locationCode}|${tab}`;
  const [view, setView] = useState({
    key: viewKey,
    sort: { field: "volume", dir: "desc" } as KeywordGapSort,
    page: 1,
    selected: new Set<string>(),
  });
  const current =
    view.key === viewKey
      ? view
      : { ...view, key: viewKey, page: 1, selected: new Set<string>() };

  const result = query.data;
  const tabRows = result?.[tab] ?? NO_ROWS;
  const sorted = useMemo(() => {
    const { field, dir } = current.sort;
    return sortBy(tabRows, [(row) => sortValue(row, field) ?? -1, dir]);
  }, [tabRows, current.sort]);
  const pageRows = sorted.slice(
    (current.page - 1) * PAGE_SIZE,
    current.page * PAGE_SIZE,
  );
  const selectedRows = tabRows.filter((row) =>
    current.selected.has(row.keyword),
  );

  const exportAll = (format: ExportFormat) =>
    void exportRows({
      format,
      feature: "keyword_gap",
      ...keywordGapToTable(
        sorted,
        result?.domain ?? lookup.domain,
        result?.competitors ?? lookup.competitors,
        money,
      ),
      filename: `${lookup.domain}-keyword-gap-${tab}`,
    });

  const onSort = (field: KeywordGapSortField) =>
    setView({
      ...current,
      page: 1,
      sort: {
        field,
        dir:
          current.sort.field === field && current.sort.dir === "desc"
            ? "asc"
            : "desc",
      },
    });

  let content;
  if (!lookup.hasLookup) {
    content = (
      <GapFirstRun
        icon={IntersectSquareIcon}
        title="Find the keywords you are missing"
        body="Compare your site with up to three competitors to see which Google keywords they rank for and you do not, and where they outrank you."
        steps={[
          {
            title: "Add your domain",
            body: "It starts as your project's site.",
          },
          {
            title: "Add competitors",
            body: "Up to three sites you compete with.",
          },
          { title: "Pick keywords", body: "Save the ones worth targeting." },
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
    const empty = result && tabRows.length === 0;
    content = (
      <>
        {result ? (
          <GapSummary
            domain={result.domain}
            competitors={result.competitors}
            metrics={[
              { label: "Missing keywords", value: result.missing.length },
              { label: "Keywords to win back", value: result.weaker.length },
              {
                label: "Missing search volume",
                value: result.missing.reduce(
                  (sum, row) => sum + (row.searchVolume ?? 0),
                  0,
                ),
                unit: "searches a month",
              },
            ]}
          />
        ) : null}
        <Panel className="o-results">
          <PanelHead
            title="Keyword gap"
            actions={
              <ExportMenu
                disabled={sorted.length === 0}
                label={`Export ${fmtInt(sorted.length)} ${sorted.length === 1 ? "keyword" : "keywords"}`}
                onExport={exportAll}
              />
            }
          >
            <Seg<Tab>
              label="Keyword gap"
              value={tab}
              onChange={(next) => onSearchChange({ ...search, tab: next })}
              options={[
                {
                  value: "missing",
                  label: `Missing${result ? ` ${fmtInt(result.missing.length)}` : ""}`,
                },
                {
                  value: "weaker",
                  label: `Weaker${result ? ` ${fmtInt(result.weaker.length)}` : ""}`,
                },
              ]}
            />
          </PanelHead>
          {!result ? (
            <DataGrid
              label="Keyword gap"
              loading={8}
              columns={GHOST_COLUMNS}
              rows={[]}
              getRowId={() => ""}
            />
          ) : empty ? (
            <SectionMessage
              divider
              icon={MagnifyingGlassMinusIcon}
              title={
                tab === "missing"
                  ? "No missing keywords found"
                  : "No keywords to win back"
              }
            >
              {tab === "missing"
                ? "Your site already ranks for the competitors' top keywords in this country. Try other competitors or another country."
                : "No competitor outranks you on the keywords you share. Try other competitors or another country."}
            </SectionMessage>
          ) : (
            <>
              <KeywordGapTable
                rows={pageRows}
                domain={result.domain}
                competitors={result.competitors}
                money={money}
                sort={current.sort}
                onSort={onSort}
                selection={{
                  selected: current.selected,
                  onChange: (next) => setView({ ...current, selected: next }),
                }}
              />
              <GapFoot
                noun={{ one: "keyword", many: "keywords" }}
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
            title="Keyword Gap"
            description="Keywords your competitors rank for and you do not."
          />
        }
        band={
          <GapSearchBar
            domain={lookup.domain}
            competitors={lookup.competitors}
            locationCode={locationCode}
            onSearch={({ domain, competitors, locationCode: loc }) =>
              onSearchChange({
                domain,
                competitors: competitors.join(","),
                loc: loc === defaultLocation ? undefined : loc,
                tab,
              })
            }
          />
        }
        dock={
          result ? (
            <KeywordGapDock
              projectId={projectId}
              locationCode={locationCode}
              domain={result.domain}
              competitors={result.competitors}
              rows={selectedRows}
              onClear={() => setView({ ...current, selected: new Set() })}
            />
          ) : null
        }
      >
        {content}
      </PageFrame>
    </div>
  );
}
