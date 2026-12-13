const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}

export const EMAIL_COLORS = {
  text: "#111827",
  muted: "#6b7280",
  border: "#e5e7eb",
  up: "#15803d",
  down: "#b91c1c",
} as const;

/** A heading row for a section of the email body. */
export function sectionHeading(label: string) {
  return `<tr><td style="padding:24px 0 8px;font-size:12px;font-weight:bold;letter-spacing:0.06em;text-transform:uppercase;color:${EMAIL_COLORS.muted};">${escapeHtml(label)}</td></tr>`;
}

export function button(label: string, href: string) {
  return `<tr><td style="padding:28px 0 8px;"><a href="${escapeHtml(href)}" style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:10px 18px;border-radius:6px;">${escapeHtml(label)}</a></td></tr>`;
}

/** Wraps rows (each a `<tr>`) in a centered 600px table with the Rankora
 *  header. Inline styles and tables only, so mail clients render it alike. */
export function renderEmailShell(input: {
  preheader: string;
  title: string;
  subtitle: string;
  rows: string;
  footer: string;
}) {
  const { text, muted, border } = EMAIL_COLORS;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(input.title)}</title></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:${text};">
<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(input.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid ${border};border-radius:8px;"><tr><td style="padding:28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="font-size:14px;font-weight:bold;color:${muted};">Rankora</td></tr>
<tr><td style="padding-top:8px;font-size:22px;font-weight:bold;color:${text};">${escapeHtml(input.title)}</td></tr>
<tr><td style="padding-top:4px;font-size:14px;color:${muted};">${escapeHtml(input.subtitle)}</td></tr>
${input.rows}
<tr><td style="padding-top:28px;border-top:1px solid ${border};font-size:12px;color:${muted};">${input.footer}</td></tr>
</table>
</td></tr></table>
</td></tr></table>
</body></html>`;
}
