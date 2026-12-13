import { AppError } from "@/server/lib/errors";

const PDF_TIMEOUT_MS = 60_000;
// A4 in inches, which is what Gotenberg's paper fields take.
const A4_WIDTH_IN = "8.27";
const A4_HEIGHT_IN = "11.69";

/** Renders a complete HTML document to an A4 PDF with Gotenberg's Chromium
 *  route. Page size and margins come from the document's own `@page` rule. */
export async function htmlToPdf(
  gotenbergUrl: string,
  html: string,
): Promise<Uint8Array> {
  const form = new FormData();
  form.append("files", new Blob([html], { type: "text/html" }), "index.html");
  form.append("paperWidth", A4_WIDTH_IN);
  form.append("paperHeight", A4_HEIGHT_IN);
  form.append("printBackground", "true");
  form.append("preferCssPageSize", "true");

  let response: Response;
  try {
    response = await fetch(
      new URL("/forms/chromium/convert/html", gotenbergUrl),
      {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(PDF_TIMEOUT_MS),
      },
    );
  } catch (error) {
    console.warn("[client-report] PDF service unreachable", { error });
    throw new AppError("UPSTREAM_UNAVAILABLE", "PDF service unreachable");
  }
  if (!response.ok) {
    console.warn("[client-report] PDF service error", {
      status: response.status,
      body: (await response.text()).slice(0, 300),
    });
    throw new AppError("UPSTREAM_UNAVAILABLE", "PDF service failed");
  }
  return new Uint8Array(await response.arrayBuffer());
}
