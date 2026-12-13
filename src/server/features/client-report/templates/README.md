# Client Report templates

`standard.html` is the Client Report's template: one complete, print-ready A4
HTML document. It is a provisional design. A designer can replace it with an
HTML export (for example from Doop) as long as every placeholder below keeps
its name. The app fills the file with `renderTemplate` (`../renderTemplate.ts`)
and Gotenberg's Chromium turns the result into a PDF.

## Placeholder syntax

| Syntax                  | Meaning                                                                                                                                      |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `{{name}}`              | HTML-escaped value. Dotted paths work (`{{a.b}}`). Missing renders nothing.                                                                  |
| `{{{name}}}`            | Raw value. Only for fragments the app builds itself (the logo `data:` URI).                                                                  |
| `{{#name}}...{{/name}}` | A list repeats once per item (`{{.}}` is a plain item). A truthy value or object renders once. Missing, false, `""` or `[]` omits the block. |
| `{{^name}}...{{/name}}` | The opposite: renders only when the value is missing or empty.                                                                               |

A name resolves in the innermost block first, then outward. There are no
helpers, partials or expressions.

## Top-level values

| Name            | Value                                                                  |
| --------------- | ---------------------------------------------------------------------- |
| `brandColor`    | Validated `#rrggbb`. Used in CSS as `--brand`.                         |
| `logo`          | Raw `data:` URI of the uploaded logo, or empty. Use `{{{logo}}}` only. |
| `agencyName`    | Agency name.                                                           |
| `clientName`    | Client name.                                                           |
| `domain`        | The project's domain (or its name when it has none).                   |
| `periodName`    | "Last 28 days".                                                        |
| `periodRange`   | "Nov 12, 2026 – Dec 9, 2026".                                          |
| `generatedDate` | "Dec 13, 2026".                                                        |

## Sections

Each section is omitted (so `{{#section}}` renders nothing) when it is switched
off or has no data. Never assume one exists.

`search`

- `metrics[]`: `label`, `value`, `change`, `trend` (`up`, `down` or `flat`).
  Four items: clicks, impressions, average CTR, average position.
- `queries[]` and `pages[]` (top 10 each): `name`, `clicks`, `impressions`,
  `ctr`, `position`, `change` (clicks versus the previous period), `trend`.

`rankings`

- `trackedCount`, `rankedCount`, `upCount`, `downCount`
- `moversUp[]` and `moversDown[]` (up to 5): `keyword`, `position`, `change`.
- `positions[]` (up to 25): `keyword`, `position`, `change`, `trend`, `volume`.
- `positionsCapped`: true when more keywords exist than the table shows.

`health`

- `pagesCrawled`, `auditDate`, `critical`, `warnings`, `info`
- `issues[]` (up to 8): `title`, `severity` ("Critical"), `severityClass`
  (`critical`, `warning` or `info`), `pages`.

`notes`

- `paragraphs[]`: plain strings, one per line the user typed.

All numbers arrive already formatted as strings.

## Print rules the template relies on

- `@page { size: A4; margin: ... }` sets the page. The app sends A4 and
  `preferCssPageSize=true`, so the CSS wins.
- `@page :first { margin: 0 }` makes the cover a full-bleed page.
- Page numbers come from a Chromium `@page` margin box
  (`counter(page)` and `counter(pages)`). No JavaScript runs.
- `break-inside: avoid` on cards and table rows, and a repeating
  `thead`, keep content from splitting badly.
- `print-color-adjust: exact` keeps background colors in the PDF.

## What a replacement must avoid

- Remote resources of any kind (images, fonts, CSS, scripts). The renderer
  refuses everything except `data:` URIs, so inline fonts and images as
  `data:` URIs. A Doop export that links hosted assets must have them inlined.
- JavaScript. It is disabled.
