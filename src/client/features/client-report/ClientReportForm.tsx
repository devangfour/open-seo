import { useId, useRef } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { FilePdfIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { Btn, Seg, Switch } from "@/client/components/optic";
import { Textarea } from "@/client/components/ui/textarea";
import {
  loadBranding,
  saveBranding,
  type SavedBranding,
} from "@/client/features/client-report/clientReportStorage";
import { Note, Row, Section } from "@/client/features/settings/optic/layout";
import { downloadBlob } from "@/client/lib/download";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { getFieldError } from "@/client/lib/forms";
import { generateClientReport } from "@/serverFunctions/client-report";
import {
  brandColorSchema,
  CLIENT_REPORT_MAX_LOGO_BYTES,
  CLIENT_REPORT_MAX_NOTES_LENGTH,
} from "@/types/schemas/client-report";

const FORM_ID = "client-report-form";
const DEFAULT_COLOR = "#2563eb";
const LOGO_TYPES = ["image/png", "image/jpeg", "image/svg+xml", "image/webp"];
const PERIODS = [
  { value: 7, label: "Last 7 days" },
  { value: 28, label: "Last 28 days" },
  { value: 90, label: "Last 90 days" },
] as const;

async function readBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function base64ToBlob(base64: string) {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  return new Blob([bytes], { type: "application/pdf" });
}

export function ReportForm({
  projectId,
  defaultClientName,
}: {
  projectId: string;
  defaultClientName: string;
}) {
  const ids = useId();
  const fileInput = useRef<HTMLInputElement>(null);

  const mutation = useMutation({
    mutationFn: (input: SavedBranding) =>
      generateClientReport({
        data: {
          projectId,
          agencyName: input.agencyName,
          clientName: input.clientName,
          brandColor: input.brandColor,
          logoBase64: input.logo?.base64,
          periodDays: input.periodDays,
          sections: input.sections,
          notes: input.notes || undefined,
        },
      }),
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error("The PDF service is not configured.");
        return;
      }
      downloadBlob(base64ToBlob(result.pdfBase64), result.filename);
      toast.success("Report downloaded.");
    },
    onError: (error) =>
      toast.error(
        getStandardErrorMessage(error, "Couldn't generate the report."),
      ),
  });

  const saved = loadBranding(projectId);
  const form = useForm({
    defaultValues: {
      agencyName: saved.agencyName ?? "",
      clientName: saved.clientName ?? defaultClientName,
      brandColor: saved.brandColor ?? DEFAULT_COLOR,
      logo: saved.logo ?? null,
      periodDays: saved.periodDays ?? 28,
      sections: saved.sections ?? {
        search: true,
        rankings: true,
        siteHealth: true,
      },
      notes: saved.notes ?? "",
    } satisfies SavedBranding,
    onSubmit: ({ value }) => {
      saveBranding(projectId, value);
      mutation.mutate(value);
    },
  });

  const skipped = mutation.data?.ok ? mutation.data.skipped : [];

  return (
    <form
      id={FORM_ID}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <Section
        title="Branding"
        description="Shown on the cover. Rankora remembers these for this project in this browser."
        actions={
          <Btn
            type="submit"
            form={FORM_ID}
            variant="primary"
            icon={<FilePdfIcon aria-hidden />}
            pending={mutation.isPending}
          >
            Generate PDF
          </Btn>
        }
      >
        <form.Field
          name="agencyName"
          validators={{
            onSubmit: ({ value }) =>
              value.trim() ? undefined : "Enter your agency name.",
          }}
        >
          {(field) => {
            const error = getFieldError(field.state.meta.errors);
            return (
              <Row
                field
                label="Agency name"
                htmlFor={`${ids}-agency`}
                error={error}
              >
                <input
                  id={`${ids}-agency`}
                  className="o-input"
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                  maxLength={120}
                  aria-invalid={error ? true : undefined}
                />
              </Row>
            );
          }}
        </form.Field>

        <form.Field
          name="clientName"
          validators={{
            onSubmit: ({ value }) =>
              value.trim() ? undefined : "Enter the client's name.",
          }}
        >
          {(field) => {
            const error = getFieldError(field.state.meta.errors);
            return (
              <Row
                field
                label="Client name"
                htmlFor={`${ids}-client`}
                error={error}
              >
                <input
                  id={`${ids}-client`}
                  className="o-input"
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                  maxLength={120}
                  aria-invalid={error ? true : undefined}
                />
              </Row>
            );
          }}
        </form.Field>

        <form.Field
          name="brandColor"
          validators={{
            onChange: ({ value }) =>
              brandColorSchema.safeParse(value).success
                ? undefined
                : "Use a hex color like #2563eb.",
          }}
        >
          {(field) => {
            const error = getFieldError(field.state.meta.errors);
            const valid = brandColorSchema.safeParse(field.state.value).success;
            return (
              <Row
                field
                label="Brand color"
                description="The cover band and accents."
                htmlFor={`${ids}-color`}
                error={error}
              >
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    type="color"
                    aria-label="Pick a brand color"
                    value={valid ? field.state.value : DEFAULT_COLOR}
                    onChange={(event) => field.handleChange(event.target.value)}
                    style={{ width: 32, height: 32, padding: 0 }}
                  />
                  <input
                    id={`${ids}-color`}
                    className="o-input"
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                    maxLength={7}
                    spellCheck={false}
                    aria-invalid={error ? true : undefined}
                  />
                </div>
              </Row>
            );
          }}
        </form.Field>

        <form.Field name="logo">
          {(field) => (
            <Row
              label={
                <>
                  Logo<span className="o-ws-opt">optional</span>
                </>
              }
              description="PNG, JPG, SVG or WebP, up to 500 KB."
              hint={field.state.value?.name}
            >
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input
                  ref={fileInput}
                  type="file"
                  accept={LOGO_TYPES.join(",")}
                  hidden
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    if (!LOGO_TYPES.includes(file.type)) {
                      toast.error("Use a PNG, JPG, SVG or WebP image.");
                      return;
                    }
                    if (file.size > CLIENT_REPORT_MAX_LOGO_BYTES) {
                      toast.error("The logo must be smaller than 500 KB.");
                      return;
                    }
                    void readBase64(file).then((base64) =>
                      field.handleChange({ name: file.name, base64 }),
                    );
                  }}
                />
                <Btn
                  icon={<UploadSimpleIcon aria-hidden />}
                  onClick={() => fileInput.current?.click()}
                >
                  {field.state.value ? "Replace logo" : "Upload logo"}
                </Btn>
                {field.state.value ? (
                  <Btn variant="quiet" onClick={() => field.handleChange(null)}>
                    Remove
                  </Btn>
                ) : null}
              </div>
            </Row>
          )}
        </form.Field>
      </Section>

      <Section title="Report">
        <form.Field name="periodDays">
          {(field) => (
            <Row
              label="Report period"
              description="Compared with the same-length period before it."
            >
              <Seg
                label="Report period"
                options={[...PERIODS]}
                value={field.state.value}
                onChange={(value) => field.handleChange(value)}
              />
            </Row>
          )}
        </form.Field>

        <form.Field name="sections">
          {(field) => (
            <>
              {(
                [
                  [
                    "search",
                    "Search performance",
                    "Search Console clicks, impressions, top queries and pages.",
                  ],
                  [
                    "rankings",
                    "Rankings",
                    "Tracked keywords, biggest movers and current positions.",
                  ],
                  [
                    "siteHealth",
                    "Site health",
                    "Pages crawled and issues from the latest audit.",
                  ],
                ] as const
              ).map(([name, label, description]) => (
                <Row key={name} label={label} description={description}>
                  <Switch
                    aria-label={`Include ${label}`}
                    checked={field.state.value[name]}
                    onCheckedChange={(checked) =>
                      field.handleChange({
                        ...field.state.value,
                        [name]: checked,
                      })
                    }
                  />
                </Row>
              ))}
            </>
          )}
        </form.Field>

        <form.Field name="notes">
          {(field) => (
            <Row
              field
              label={
                <>
                  Notes and next steps<span className="o-ws-opt">optional</span>
                </>
              }
              description="Each line becomes a paragraph at the end of the report."
              htmlFor={`${ids}-notes`}
            >
              <Textarea
                id={`${ids}-notes`}
                rows={5}
                value={field.state.value}
                maxLength={CLIENT_REPORT_MAX_NOTES_LENGTH}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Row>
          )}
        </form.Field>

        {skipped.length > 0 ? (
          <Note tone="warn">
            Left out of the last report:{" "}
            {skipped
              .map((item) => `${item.section} (${item.reason})`)
              .join(" ")}
          </Note>
        ) : null}
      </Section>
    </form>
  );
}
