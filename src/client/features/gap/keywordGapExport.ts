import { fromUsd, type Money } from "@/client/lib/money";
import type { KeywordGapRow } from "@/server/features/keyword-gap/services/KeywordGapService";

export function keywordGapToTable(
  rows: KeywordGapRow[],
  domain: string,
  competitors: string[],
  money: Money,
) {
  return {
    headers: [
      "Keyword",
      "Volume",
      "Difficulty",
      "CPC",
      "Intent",
      domain,
      ...competitors,
    ],
    rows: rows.map((row) => [
      row.keyword,
      row.searchVolume,
      row.keywordDifficulty,
      row.cpc == null ? null : fromUsd(row.cpc, money),
      row.intent === "unknown" ? null : row.intent,
      row.yourPosition,
      ...competitors.map((_, index) => row.competitorPositions[index]),
    ]),
  };
}
