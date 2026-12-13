import { createServerFn } from "@tanstack/react-start";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { ClientReportService } from "@/server/features/client-report/ClientReportService";
import {
  clientReportInputSchema,
  clientReportStatusInputSchema,
} from "@/types/schemas/client-report";

export const getClientReportStatus = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(clientReportStatusInputSchema)
  .handler(async () => ({
    configured: await ClientReportService.isConfigured(),
  }));

export const generateClientReport = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(clientReportInputSchema)
  .handler(({ data, context }) =>
    ClientReportService.generate(data, context.project),
  );
