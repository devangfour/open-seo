import { createServerFn } from "@tanstack/react-start";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { backlinkGapInputSchema } from "@/types/schemas/competitor-gap";
import { BacklinkGapService } from "@/server/features/backlink-gap/services/BacklinkGapService";

export const getBacklinkGap = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(backlinkGapInputSchema)
  .handler(({ data, context }) =>
    BacklinkGapService.getGap(
      { ...data, projectId: context.projectId },
      context,
    ),
  );
