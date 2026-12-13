import { z } from "zod";

/** The largest logo upload, in bytes. */
export const CLIENT_REPORT_MAX_LOGO_BYTES = 500 * 1024;
export const CLIENT_REPORT_MAX_NOTES_LENGTH = 4000;

export const brandColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a hex color like #2563eb");

export const clientReportInputSchema = z.object({
  projectId: z.string().uuid(),
  agencyName: z.string().trim().min(1).max(120),
  clientName: z.string().trim().min(1).max(120),
  brandColor: brandColorSchema,
  /** The uploaded logo, base64 without the data: prefix. The server checks the
   *  real file type and size; this only bounds the request. */
  logoBase64: z
    .string()
    .max(Math.ceil((CLIENT_REPORT_MAX_LOGO_BYTES * 4) / 3) + 8)
    .optional(),
  periodDays: z.union([z.literal(7), z.literal(28), z.literal(90)]),
  sections: z.object({
    search: z.boolean(),
    rankings: z.boolean(),
    siteHealth: z.boolean(),
  }),
  notes: z.string().max(CLIENT_REPORT_MAX_NOTES_LENGTH).optional(),
});

export type ClientReportInput = z.infer<typeof clientReportInputSchema>;

export const clientReportStatusInputSchema = z.object({
  projectId: z.string().uuid(),
});

export type ClientReportResult =
  | {
      ok: true;
      filename: string;
      pdfBase64: string;
      /** Sections left out of the PDF, with the reason to show the user. */
      skipped: { section: string; reason: string }[];
    }
  | { ok: false; reason: "not_configured" };
