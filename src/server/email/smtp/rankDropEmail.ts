import {
  button,
  EMAIL_COLORS,
  escapeHtml,
  renderEmailShell,
} from "./emailLayout";

export type RankDrop = {
  keyword: string;
  device: "desktop" | "mobile";
  /** Position in the previous check. */
  from: number;
  /** Position now, or null when the keyword fell out of the tracked range. */
  to: number | null;
};

const MAX_ROWS = 25;

const change = (drop: RankDrop) =>
  drop.to === null ? "Dropped out" : `-${drop.to - drop.from}`;

/** The rank-drop alert for one tracker check, as HTML and plain text. `drops`
 *  is already sorted worst first; at most 25 rows are listed. */
export function renderRankDropEmail(input: {
  projectName: string;
  domain: string;
  serpDepth: number;
  drops: RankDrop[];
  trackerUrl: string;
}) {
  const { drops, serpDepth } = input;
  const listed = drops.slice(0, MAX_ROWS);
  const more = drops.length - listed.length;
  const now = (drop: RankDrop) =>
    drop.to === null ? `Not in top ${serpDepth}` : `#${drop.to}`;
  const count = `${drops.length} keyword ranking${drops.length === 1 ? "" : "s"}`;
  const title = `Rank drops for ${input.domain}`;
  const subtitle = `${count} dropped since the previous check (${input.projectName})`;

  const cell = `padding:6px 8px 6px 0;font-size:14px;border-bottom:1px solid ${EMAIL_COLORS.border};`;
  const head = `padding:6px 8px 6px 0;font-size:12px;color:${EMAIL_COLORS.muted};text-align:left;`;
  const tableRows = listed
    .map(
      (drop) =>
        `<tr><td style="${cell}word-break:break-word;">${escapeHtml(drop.keyword)}</td><td style="${cell}">${drop.device}</td><td style="${cell}">#${drop.from}</td><td style="${cell}">${escapeHtml(now(drop))}</td><td style="${cell}color:${EMAIL_COLORS.down};font-weight:bold;">${escapeHtml(change(drop))}</td></tr>`,
    )
    .join("");
  const rows = [
    `<tr><td style="padding-top:20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><th style="${head}">Keyword</th><th style="${head}">Device</th><th style="${head}">Was</th><th style="${head}">Now</th><th style="${head}">Change</th></tr>${tableRows}</table></td></tr>`,
    more > 0
      ? `<tr><td style="padding-top:12px;font-size:13px;color:${EMAIL_COLORS.muted};">and ${more} more in Rankora.</td></tr>`
      : "",
    button("Open rank tracker", input.trackerUrl),
  ].join("\n");

  const html = renderEmailShell({
    preheader: `${count} dropped 3 or more positions or left the top ${serpDepth}.`,
    title,
    subtitle,
    rows,
    footer: `You get this because you can open ${escapeHtml(input.projectName)} in Rankora. Alerts list keywords that lost 3 or more positions, or left the top ${serpDepth}, between two scheduled checks.`,
  });
  const text = [
    title,
    subtitle,
    "",
    ...listed.map(
      (drop) =>
        `- ${drop.keyword} (${drop.device}): #${drop.from} -> ${now(drop)}`,
    ),
    ...(more > 0 ? [`...and ${more} more in Rankora.`] : []),
    "",
    `Open rank tracker: ${input.trackerUrl}`,
  ].join("\n");

  return {
    subject: `Rank drops for ${input.domain}: ${count}`,
    html,
    text,
  };
}
