import { useQueryClient } from "@tanstack/react-query";
import { BookmarkSimpleIcon, CopyIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  copyLines,
  ExportMenu,
  fmtInt,
  SelectionDock,
  Spinner,
} from "@/client/components/optic";
import { useSaveKeywordsMutation } from "@/client/features/domain/mutations";
import { keywordGapToTable } from "@/client/features/gap/keywordGapExport";
import { exportRows } from "@/client/lib/exportRows";
import { captureClientEvent } from "@/client/lib/posthog";
import { useMoney } from "@/client/lib/useMoney";
import type { KeywordGapRow } from "@/server/features/keyword-gap/services/KeywordGapService";

/** The selection bar: save the chosen keywords, export or copy them. */
export function KeywordGapDock({
  projectId,
  locationCode,
  domain,
  competitors,
  rows,
  onClear,
}: {
  projectId: string;
  locationCode: number;
  domain: string;
  competitors: string[];
  rows: KeywordGapRow[];
  onClear: () => void;
}) {
  const saveMutation = useSaveKeywordsMutation({
    projectId,
    queryClient: useQueryClient(),
  });
  const money = useMoney();
  const count = rows.length;

  return (
    <SelectionDock count={count} total={count} onClear={onClear}>
      <button
        type="button"
        className="o-btn o-btn-quiet"
        disabled={saveMutation.isPending}
        onClick={() =>
          saveMutation.mutate(
            {
              projectId,
              keywords: rows.map((row) => row.keyword),
              locationCode,
              metrics: rows.map((row) => ({
                keyword: row.keyword,
                searchVolume: row.searchVolume,
                cpc: row.cpc,
                keywordDifficulty: row.keywordDifficulty,
              })),
            },
            {
              onSuccess: () => {
                captureClientEvent("keyword:save", {
                  source_feature: "keyword_gap",
                  keyword_count: count,
                });
                toast.success(`Saved ${count} keywords`);
              },
            },
          )
        }
      >
        {saveMutation.isPending ? (
          <Spinner size="xs" />
        ) : (
          <BookmarkSimpleIcon aria-hidden />
        )}
        <span className="o-t">Save</span>
      </button>
      <ExportMenu
        trigger="dock"
        label={`Export ${fmtInt(count)} selected ${count === 1 ? "keyword" : "keywords"}`}
        onExport={(format) =>
          void exportRows({
            format,
            feature: "keyword_gap",
            ...keywordGapToTable(rows, domain, competitors, money),
            filename: `${domain}-keyword-gap-selected`,
            scope: "selection",
          })
        }
      />
      <button
        type="button"
        className="o-btn o-btn-quiet"
        onClick={() => void copyLines(rows.map((row) => row.keyword))}
      >
        <CopyIcon aria-hidden />
        <span className="o-t">Copy</span>
      </button>
    </SelectionDock>
  );
}
