import { useEffect } from "react";
import { useForm, useStore } from "@tanstack/react-form";
import { InfoIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import { getFieldError } from "@/client/lib/forms";
import { LabsCountryChip } from "@/client/features/domain/components/LabsCountryChip";
import {
  getGapValidationErrors,
  toGapSearch,
} from "@/client/features/gap/gapDomains";

type Props = {
  /** Current values from the URL; the own domain falls back to the project's. */
  domain: string;
  competitors: string[];
  /** Keyword Gap picks a country; Backlink Gap is global and leaves it out. */
  locationCode?: number;
  onSearch: (search: {
    domain: string;
    competitors: string[];
    locationCode?: number;
  }) => void;
};

/**
 * The lookup bar for both gap pages: your domain, then up to three
 * competitors, then Search. Same thick glass as Domain Overview.
 */
export function GapSearchBar({
  domain,
  competitors,
  locationCode,
  onSearch,
}: Props) {
  const competitorsText = competitors.join(", ");
  const form = useForm({
    defaultValues: { domain, competitors: competitorsText, locationCode },
    validators: {
      onSubmit: ({ value }) => getGapValidationErrors(value),
    },
    onSubmit: ({ value }) =>
      onSearch({ ...toGapSearch(value), locationCode: value.locationCode }),
  });

  useEffect(() => {
    form.reset({ domain, competitors: competitorsText, locationCode });
  }, [form, domain, competitorsText, locationCode]);

  const errors = useStore(form.store, (state) => ({
    domain: getFieldError(state.fieldMeta.domain?.errors ?? []),
    competitors: getFieldError(state.fieldMeta.competitors?.errors ?? []),
  }));
  const error = errors.domain ?? errors.competitors;

  return (
    <form
      noValidate
      role="search"
      aria-label="Gap lookup"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <div
        className="o-search o-lens o-thick o-cast"
        data-glass="search"
        data-invalid={error ? "" : undefined}
      >
        <label className="o-q">
          <MagnifyingGlassIcon aria-hidden />
          <form.Field name="domain">
            {(field) => (
              <input
                value={field.state.value}
                placeholder="Your domain"
                aria-label="Your domain"
                aria-invalid={errors.domain ? true : undefined}
                inputMode="url"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            )}
          </form.Field>
        </label>
        <div className="o-search-tools">
          <span className="o-vsep" aria-hidden />
        </div>
        <label className="o-q">
          <form.Field name="competitors">
            {(field) => (
              <input
                value={field.state.value}
                placeholder="Up to 3 competitors, separated by commas"
                aria-label="Competitor domains"
                aria-invalid={errors.competitors ? true : undefined}
                inputMode="url"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            )}
          </form.Field>
        </label>
        <div className="o-search-tools">
          {locationCode != null ? (
            <>
              <span className="o-vsep" aria-hidden />
              <div className="o-market">
                <form.Field name="locationCode">
                  {(field) => (
                    <LabsCountryChip
                      value={field.state.value ?? locationCode}
                      onChange={(code) => field.handleChange(code)}
                    />
                  )}
                </form.Field>
              </div>
            </>
          ) : null}
          <button type="submit" className="o-btn o-btn-primary">
            Compare
          </button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="o-search-note o-bad">
          <InfoIcon aria-hidden />
          {error}
        </p>
      ) : null}
    </form>
  );
}
