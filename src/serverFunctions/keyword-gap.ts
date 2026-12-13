import { createServerFn } from "@tanstack/react-start";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { keywordGapInputSchema } from "@/types/schemas/competitor-gap";
import { KeywordGapService } from "@/server/features/keyword-gap/services/KeywordGapService";
import { resolveLabsMarket } from "@/shared/keyword-locations";

export const getKeywordGap = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(keywordGapInputSchema)
  .handler(({ data, context }) =>
    KeywordGapService.getGap(
      {
        ...data,
        ...resolveLabsMarket(data, context.project),
        projectId: context.projectId,
      },
      context,
    ),
  );
