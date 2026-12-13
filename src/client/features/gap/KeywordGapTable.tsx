import {
  DataGrid,
  Difficulty,
  fmtInt,
  IntentLabel,
  type GridColumn,
} from "@/client/components/optic";
import { cpcHelp, formatUsd, type Money } from "@/client/lib/money";
import type { KeywordGapRow } from "@/server/features/keyword-gap/services/KeywordGapService";

export type KeywordGapSortField = "volume" | "difficulty" | "cpc";
export type KeywordGapSort = {
  field: KeywordGapSortField;
  dir: "asc" | "desc";
};

export function sortValue(row: KeywordGapRow, field: KeywordGapSortField) {
  if (field === "volume") return row.searchVolume;
  if (field === "difficulty") return row.keywordDifficulty;
  return row.cpc;
}

function position(value: number | null) {
  return value == null ? <span className="o-nil">–</span> : String(value);
}

/** Keywords with their metrics, your position and one position per competitor. */
export function KeywordGapTable({
  rows,
  domain,
  competitors,
  money,
  sort,
  onSort,
  selection,
}: {
  rows: KeywordGapRow[];
  domain: string;
  competitors: string[];
  money: Money;
  sort: KeywordGapSort;
  onSort: (field: KeywordGapSortField) => void;
  selection: {
    selected: Set<string>;
    onChange: (next: Set<string>) => void;
  };
}) {
  const columns: GridColumn<KeywordGapRow>[] = [
    {
      id: "keyword",
      header: "Keyword",
      width: "minmax(180px, 1.5fr)",
      cell: (row) => (
        <span className="o-kw" title={row.keyword}>
          <span>{row.keyword}</span>
        </span>
      ),
    },
    {
      id: "volume",
      header: "Volume",
      width: "96px",
      align: "end",
      sortable: true,
      help: "Average monthly searches",
      cell: (row) =>
        row.searchVolume == null ? (
          <span className="o-nil">–</span>
        ) : (
          fmtInt(row.searchVolume)
        ),
    },
    {
      id: "difficulty",
      header: "Difficulty",
      width: "112px",
      align: "end",
      sortable: true,
      help: "Organic ranking difficulty, 0–100. Higher means harder to reach Google's top 10.",
      hideBelow: 760,
      cell: (row) => <Difficulty value={row.keywordDifficulty} />,
    },
    {
      id: "cpc",
      header: "CPC",
      width: "84px",
      align: "end",
      sortable: true,
      help: cpcHelp(money),
      hideBelow: 900,
      cell: (row) =>
        row.cpc == null ? (
          <span className="o-nil">–</span>
        ) : (
          formatUsd(row.cpc, money)
        ),
    },
    {
      id: "intent",
      header: "Intent",
      width: "130px",
      hideBelow: 1040,
      cell: (row) =>
        row.intent === "unknown" ? (
          <span className="o-nil">–</span>
        ) : (
          <IntentLabel intent={row.intent} />
        ),
    },
    {
      id: "you",
      header: <span title={domain}>You</span>,
      width: "72px",
      align: "end",
      help: `Where ${domain} ranks in Google`,
      cell: (row) => position(row.yourPosition),
    },
    ...competitors.map((competitor, index) => ({
      id: `competitor-${index}`,
      header: <span className="truncate">{competitor}</span>,
      width: "minmax(72px, 120px)",
      align: "end" as const,
      help: `Where ${competitor} ranks in Google`,
      cell: (row: KeywordGapRow) => position(row.competitorPositions[index]),
    })),
  ];

  return (
    <DataGrid
      label="Keyword gap"
      columns={columns}
      rows={rows}
      getRowId={(row) => row.keyword}
      sort={{ field: sort.field, dir: sort.dir }}
      onSort={(field) => {
        if (field === "volume" || field === "difficulty" || field === "cpc")
          onSort(field);
      }}
      selection={selection}
    />
  );
}
