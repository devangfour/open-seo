import type { ClientReportInput } from "@/types/schemas/client-report";

/** The branding a project's last report used. It lives in this browser only
 *  (localStorage), never on the server. */
export type SavedBranding = {
  agencyName: string;
  clientName: string;
  brandColor: string;
  logo: { name: string; base64: string } | null;
  periodDays: ClientReportInput["periodDays"];
  sections: ClientReportInput["sections"];
  notes: string;
};

const key = (projectId: string) => `rankora:client-report:${projectId}`;

export function loadBranding(projectId: string): Partial<SavedBranding> {
  try {
    const raw = window.localStorage.getItem(key(projectId));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

export function saveBranding(projectId: string, branding: SavedBranding) {
  try {
    window.localStorage.setItem(key(projectId), JSON.stringify(branding));
  } catch {
    // Storage full or blocked: the report still downloads.
  }
}
