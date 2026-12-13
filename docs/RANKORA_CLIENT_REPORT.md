# Rankora Client Report

A white-label PDF for your clients. Open a project, choose **Client Report**
in the sidebar, fill in your agency and client names, brand color and logo,
pick the period (last 7, 28 or 90 days) and the sections, and click
**Generate PDF**. The file downloads as `<client>-seo-report-<date>.pdf`.

The report uses only data Rankora already has, so generating it costs no
DataForSEO credits:

- **Search performance**: Search Console clicks, impressions, CTR and average
  position against the previous period, plus the top 10 queries and pages.
- **Rankings**: tracked keywords, biggest gains and drops, and current
  positions (up to 25).
- **Site health**: pages crawled and issues from the latest completed audit.
- **Notes and next steps**: your own text.

A section with no data (Search Console not connected, no tracker, no audit) is
left out and the page tells you why. Your branding is remembered per project in
this browser only (localStorage), logo included.

## Setup

PDFs are rendered by [Gotenberg](https://gotenberg.dev) (headless Chromium).

- The Rankora Compose file (`deploy/rankora/compose.yaml`) already runs a
  `gotenberg` service and sets `GOTENBERG_URL=http://gotenberg:3000` for the
  app. Nothing else to do.
- Elsewhere, run Gotenberg 8 and set `GOTENBERG_URL` to its address. Without
  it, the page shows "PDF service not configured".

## Replace the template with a Doop design

The layout is `src/server/features/client-report/templates/standard.html`.

1. Design the report in Doop (A4 portrait frames: a cover, then content
   pages). Inline fonts and images, or leave them out: the renderer loads no
   remote files.
2. Export the frame HTML from Doop.
3. Put the placeholders from
   `src/server/features/client-report/templates/README.md` where the data
   belongs (`{{clientName}}`, `{{#queries}}...{{/queries}}` rows, and so on).
   Keep `--brand` driven by `{{brandColor}}`, and keep the `@page` rules for
   A4 size, margins and page numbers.
4. Replace `standard.html`, then generate a report and check the PDF.

## Security notes

- The Gotenberg container has no published port and is reachable only on the
  Compose network. Chromium is locked down: it may load `data:` URIs and the
  document itself, nothing else (no remote or internal URLs), and JavaScript
  is off. LibreOffice, the PDF tools, download-from and webhooks are disabled.
- Logos are checked on the server. The file type comes from the bytes (PNG,
  JPG, WebP or SVG), the size is capped at 500 KB, and an SVG with scripts,
  event handlers or links to other files is rejected. The logo is embedded as
  a `data:` URI.
- Everything typed into the form is HTML-escaped. The brand color must be
  `#rrggbb`.
- Generating is limited to one report at a time per project.
