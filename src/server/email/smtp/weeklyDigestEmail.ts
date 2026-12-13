import type { WeeklyReportEventProperties } from "@/server/features/weekly-report/weeklyReportContent";
import {
  button,
  EMAIL_COLORS,
  escapeHtml,
  renderEmailShell,
  sectionHeading,
} from "./emailLayout";

type Change = { up: string; down: string };
type Mover = { name: string; gain: string; drop: string };

const SLOTS = [1, 2, 3, 4, 5, 6] as const;

// The report keeps movers in numbered slots (a Loops constraint); unused
// slots are empty strings.
function readMovers(
  report: WeeklyReportEventProperties,
  kind: "query" | "page",
): Mover[] {
  return SLOTS.map((index) => ({
    name: report[`${kind}${index}Name`],
    gain: report[`${kind}${index}Gain`],
    drop: report[`${kind}${index}Drop`],
  })).filter((mover) => mover.name !== "");
}

function changeText(change: Change) {
  return change.up || change.down;
}

function changeHtml(change: Change) {
  const text = changeText(change);
  if (!text) return "";
  const color = change.down ? EMAIL_COLORS.down : EMAIL_COLORS.up;
  return `<span style="color:${color};font-size:13px;">${escapeHtml(text)}</span>`;
}

function metricCell(label: string, value: string, change: Change) {
  return `<td width="25%" valign="top" style="padding:0 8px 0 0;"><div style="font-size:12px;color:${EMAIL_COLORS.muted};">${escapeHtml(label)}</div><div style="font-size:20px;font-weight:bold;padding:2px 0;">${escapeHtml(value)}</div>${changeHtml(change)}</td>`;
}

function moversRows(label: string, movers: Mover[]) {
  if (movers.length === 0) return "";
  const rows = movers
    .map((mover) => {
      const change = { up: mover.gain, down: mover.drop };
      return `<tr><td style="padding:6px 12px 6px 0;font-size:14px;word-break:break-all;border-bottom:1px solid ${EMAIL_COLORS.border};">${escapeHtml(mover.name)}</td><td align="right" style="padding:6px 0;white-space:nowrap;border-bottom:1px solid ${EMAIL_COLORS.border};">${changeHtml(change)}</td></tr>`;
    })
    .join("");
  return `${sectionHeading(label)}<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr>`;
}

function summaryRow(label: string, lines: string[]) {
  const content = lines.filter(Boolean).map(escapeHtml).join("<br>");
  return `${sectionHeading(label)}<tr><td style="font-size:14px;line-height:1.5;">${content}</td></tr>`;
}

function textMovers(label: string, movers: Mover[]) {
  if (movers.length === 0) return [];
  return [
    "",
    label,
    ...movers.map((mover) => `- ${mover.name}: ${mover.gain || mover.drop}`),
  ];
}

/** The weekly digest as an HTML and plain-text email, from the same report the
 *  hosted Loops email is built from. */
export function renderWeeklyDigestEmail(report: WeeklyReportEventProperties) {
  const queries = readMovers(report, "query");
  const pages = readMovers(report, "page");
  const hasRankTracking = report.rankTrackingTotal !== "";
  const hasAudit = report.siteAuditIssues !== "";
  const title = `Weekly report: ${report.projectName}`;
  const subtitle = `${report.siteName} · ${report.dateRange}`;

  const rows = [
    `<tr><td style="padding-top:20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${metricCell("Clicks", report.clicks, { up: report.clicksUp, down: report.clicksDown })}${metricCell("Impressions", report.impressions, { up: report.impressionsUp, down: report.impressionsDown })}${metricCell("CTR", report.ctr, { up: report.ctrUp, down: report.ctrDown })}${metricCell("Avg. position", report.position, { up: report.positionUp, down: report.positionDown })}</tr></table></td></tr>`,
    moversRows("Top queries", queries),
    moversRows("Top pages", pages),
    hasRankTracking
      ? summaryRow("Rank tracking", [
          `${report.rankTrackingUp} · ${report.rankTrackingDown}`,
          report.rankTrackingTotal,
        ])
      : "",
    hasAudit
      ? summaryRow("Site audit", [
          report.siteAuditIssues,
          report.siteAuditDetail,
        ])
      : "",
    button("Open in Rankora", report.reportUrl),
  ].join("\n");

  const html = renderEmailShell({
    preheader: `${report.clicks} clicks (${changeText({ up: report.clicksUp, down: report.clicksDown })}) and ${report.impressions} impressions last week.`,
    title,
    subtitle,
    rows,
    footer: `You get this because you can open ${escapeHtml(report.projectName)} in Rankora. Weekly reports are sent to everyone with access to a project.`,
  });

  const text = [
    title,
    subtitle,
    "",
    `Clicks: ${report.clicks} ${changeText({ up: report.clicksUp, down: report.clicksDown })}`,
    `Impressions: ${report.impressions} ${changeText({ up: report.impressionsUp, down: report.impressionsDown })}`,
    `CTR: ${report.ctr} ${changeText({ up: report.ctrUp, down: report.ctrDown })}`,
    `Avg. position: ${report.position} ${changeText({ up: report.positionUp, down: report.positionDown })}`,
    ...textMovers("Top queries", queries),
    ...textMovers("Top pages", pages),
    ...(hasRankTracking
      ? [
          "",
          "Rank tracking",
          `${report.rankTrackingUp}, ${report.rankTrackingDown} (${report.rankTrackingTotal})`,
        ]
      : []),
    ...(hasAudit
      ? [
          "",
          "Site audit",
          `${report.siteAuditIssues} (${report.siteAuditDetail})`,
        ]
      : []),
    "",
    `Open in Rankora: ${report.reportUrl}`,
  ]
    .map((line) => line.trimEnd())
    .join("\n");

  return { subject: `${title} (${report.dateRange})`, html, text };
}
