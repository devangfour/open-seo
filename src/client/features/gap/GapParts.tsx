import type { ComponentType, ReactNode } from "react";
import {
  fmtInt,
  Favicon,
  Pager,
  Panel,
  SectionMessage,
  StartSteps,
} from "@/client/components/optic";

/** First visit: what the page does, in the shape every first run shares. */
export function GapFirstRun({
  icon,
  title,
  body,
  steps,
}: {
  icon: ComponentType<{ "aria-hidden"?: boolean }>;
  title: string;
  body: string;
  steps: readonly { title: string; body: ReactNode }[];
}) {
  return (
    <Panel>
      <SectionMessage size="page" icon={icon} title={title}>
        {body}
      </SectionMessage>
      <StartSteps steps={steps} />
    </Panel>
  );
}

/** The sites compared and the two or three numbers that matter. */
export function GapSummary({
  domain,
  competitors,
  metrics,
}: {
  domain: string;
  competitors: string[];
  metrics: { label: string; value: number; unit?: string }[];
}) {
  return (
    <section
      className="o-panel o-thick o-cast o-dom-summary"
      aria-label="Summary"
    >
      <div className="o-ov-head">
        <Favicon domain={domain} />
        <h2 title={domain}>
          {domain}
          <span className="o-count"> vs {competitors.join(", ")}</span>
        </h2>
      </div>
      <dl className="o-metrics">
        {metrics.map((metric) => (
          <div key={metric.label} className="o-metric">
            <dt>{metric.label}</dt>
            <dd>
              <span className="o-v">{fmtInt(metric.value)}</span>
              {metric.unit ? <span className="o-u">{metric.unit}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Under a client-paged table: which rows these are, and previous / next. */
export function GapFoot({
  noun,
  total,
  page,
  pageSize,
  onPage,
}: {
  noun: { one: string; many: string };
  total: number;
  page: number;
  pageSize: number;
  onPage: (page: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  return (
    <footer className="o-res-foot">
      <span className="o-tnum">
        {pageCount === 1
          ? `${fmtInt(total)} ${total === 1 ? noun.one : noun.many}`
          : `${fmtInt(start)}–${fmtInt(end)} of ${fmtInt(total)} ${noun.many}`}
      </span>
      <div className="o-right">
        <Pager page={page} pageCount={pageCount} onPage={onPage} />
      </div>
    </footer>
  );
}
