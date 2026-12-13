import standardTemplate from "./templates/standard.html?raw";
import { AppError } from "@/server/lib/errors";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import type {
  ClientReportInput,
  ClientReportResult,
} from "@/types/schemas/client-report";
import {
  collectRankings,
  collectSearch,
  collectSiteHealth,
  getReportPeriod,
  type SkippedSection,
} from "./collectReportData";
import { htmlToPdf } from "./gotenberg";
import { logoToDataUri } from "./logo";
import { buildNotesSection, formatDate } from "./reportViewModel";
import { renderTemplate } from "./renderTemplate";
import { reportFontFaceCss } from "./templates/fonts";

// One render per project at a time: a PDF takes a few seconds of Chromium.
const inFlight = new Set<string>();

function filenameSlug(name: string) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "client";
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

async function isConfigured() {
  return Boolean(await getOptionalEnvValue("GOTENBERG_URL"));
}

async function generate(
  input: ClientReportInput,
  project: { id: string; name: string; domain: string | null },
  now = new Date(),
): Promise<ClientReportResult> {
  const gotenbergUrl = await getOptionalEnvValue("GOTENBERG_URL");
  if (!gotenbergUrl) return { ok: false, reason: "not_configured" };

  // Validate the upload before any data is fetched.
  const logo = input.logoBase64 ? logoToDataUri(input.logoBase64) : "";

  if (inFlight.has(project.id))
    throw new AppError("RATE_LIMITED", "A report is already being generated");
  inFlight.add(project.id);
  try {
    const period = getReportPeriod(input.periodDays, now);
    const [search, rankings, health] = await Promise.all([
      input.sections.search ? collectSearch(project.id, period) : null,
      input.sections.rankings
        ? collectRankings(project.id, input.periodDays)
        : null,
      input.sections.siteHealth ? collectSiteHealth(project.id) : null,
    ]);
    const skipped = [search, rankings, health].flatMap(
      (part): SkippedSection[] => (part?.skipped ? [part.skipped] : []),
    );

    const html = renderTemplate(standardTemplate, {
      fontFaceCss: reportFontFaceCss,
      footerText: cssString(
        `${input.agencyName} · SEO report for ${input.clientName}`,
      ),
      brandColor: input.brandColor,
      logo,
      agencyName: input.agencyName,
      clientName: input.clientName,
      domain: project.domain ?? project.name,
      periodName: `Last ${input.periodDays} days`,
      periodRange: `${formatDate(period.range.startDate)} – ${formatDate(period.range.endDate)}`,
      generatedDate: formatDate(now),
      search: search?.data,
      rankings: rankings?.data,
      health: health?.data,
      notes: buildNotesSection(input.notes),
    });
    const pdf = await htmlToPdf(gotenbergUrl, html);
    return {
      ok: true,
      filename: `${filenameSlug(input.clientName)}-seo-report-${now.toISOString().slice(0, 10)}.pdf`,
      pdfBase64: toBase64(pdf),
      skipped,
    };
  } finally {
    inFlight.delete(project.id);
  }
}

// A quoted CSS string for the page footer. It goes into <style> raw, so every
// character that could end the string or the style element is escaped.
function cssString(text: string): string {
  const escaped = text.replace(
    /[^\p{L}\p{N} .,·&'()-]/gu,
    (char) => `\\${char.codePointAt(0)?.toString(16)} `,
  );
  return `"${escaped}"`;
}

export const ClientReportService = { generate, isConfigured } as const;
