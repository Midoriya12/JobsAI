/**
 * Client-side autofill helper to run inside the user's browser (content script / webview).
 * Fetches the prepared application draft and fills the live DOM without any backend form filling.
 */
export interface AutofillField {
  name: string;      // CRITICAL: Must match backend FormField.name
  label?: string;
  selector: string;
  type: string;
  required?: boolean;
  placeholder?: string;
  hint?: string;
  options?: Array<{ value: string; label: string }>;
}

export interface ApplicationDraftResponse {
  form_schema?: { fields: AutofillField[] };
  formSchema?: { fields: AutofillField[] };
  field_values?: Record<string, string>;
  fieldValues?: Record<string, string>;
}

export async function autofillApplication(
  applicationId: string,
  options: { backendBaseUrl?: string } = {},
) {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('autofillApplication must run in a browser/content-script context.');
  }
  const browserOrigin =
    typeof window !== 'undefined'
      ? window.location.origin.replace(/\/$/, '')
      : '';
  const backendBaseUrl =
    options.backendBaseUrl ||
    (typeof process !== 'undefined' ? process.env?.NEXT_PUBLIC_API_URL : undefined) ||
    browserOrigin;

  const draftUrl = `${backendBaseUrl}/jobs/applications/${applicationId}/draft`;
  console.info('[JobsAI autofill] Fetching draft from', draftUrl);

  const res = await fetch(draftUrl, { credentials: 'include' });
  if (!res.ok) {
    console.error('[JobsAI autofill] Failed to load draft', res.status, res.statusText);
    return;
  }

  const draft = (await res.json()) as ApplicationDraftResponse;
  const schema = draft.form_schema || draft.formSchema;
  const values = draft.field_values || draft.fieldValues || {};

  if (!schema?.fields?.length) {
    console.warn('[JobsAI autofill] Draft has no fields to fill');
    return;
  }

  let filledCount = 0;
  const skipped: string[] = [];
  const missing: string[] = [];

  for (const field of schema.fields) {
    // CRITICAL: Use field.name to match orchestrator's getKeyForField()
    const value = values[field.name] ?? values[field.selector] ?? '';
    if (!value || value === '__NEEDS_USER_INPUT__') {
      skipped.push(field.label || field.name);
      continue;
    }

    const el = document.querySelector(field.selector) as
      | HTMLInputElement
      | HTMLTextAreaElement
      | HTMLSelectElement
      | null;

    if (!el) {
      missing.push(`${field.label || field.name} -> ${field.selector}`);
      continue;
    }

    try {
      if (field.type === 'file') {
        // File inputs cannot be programmatically set for security reasons
        // Highlight the input to draw user attention
        el.style.border = '3px solid #10b981';
        el.style.backgroundColor = '#d1fae5';
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        console.warn(`[JobsAI autofill] Please upload your resume to: ${field.label || field.name}`);
        skipped.push(`${field.label || field.name} (file upload - please attach manually)`);
        continue;
      } else if (field.type === 'checkbox') {
        const shouldCheck =
          value.toLowerCase() === 'true' ||
          value.toLowerCase() === 'yes' ||
          value === '1';
        (el as HTMLInputElement).checked = shouldCheck;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      } else if (field.type === 'radio') {
        const name = el.getAttribute('name');
        if (name) {
          const radios = document.querySelectorAll(
            `input[type="radio"][name="${name}"]`,
          ) as NodeListOf<HTMLInputElement>;
          radios.forEach((radio) => {
            radio.checked = radio.value === value;
            radio.dispatchEvent(new Event('change', { bubbles: true }));
          });
        }
      } else if (field.type === 'select') {
        // Try to match the value or label
        const select = el as HTMLSelectElement;
        let matched = false;

        // First try exact value match
        for (const option of Array.from(select.options)) {
          if (option.value === value) {
            select.value = value;
            matched = true;
            break;
          }
        }

        // If no exact match, try case-insensitive label match
        if (!matched) {
          const valueLower = value.toLowerCase();
          for (const option of Array.from(select.options)) {
            if (option.text.trim().toLowerCase() === valueLower) {
              select.value = option.value;
              matched = true;
              break;
            }
          }
        }

        if (matched) {
          el.dispatchEvent(new Event('change', { bubbles: true }));
        } else {
          console.warn(`[JobsAI autofill] Could not find matching option for "${field.label}": ${value}`);
        }
      } else {
        // Text inputs, textarea, email, etc.
        el.focus();
        (el as HTMLInputElement).value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      filledCount += 1;
    } catch (err) {
      console.warn(
        `[JobsAI autofill] Failed to fill ${field.label || field.name}:`,
        err,
      );
    }
  }

  window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });

  console.info(
    `[JobsAI autofill] Done. Filled ${filledCount} fields. Skipped (needs user): ${skipped.length}. Missing selectors: ${missing.length}.`,
  );
  if (missing.length) {
    console.debug('[JobsAI autofill] Missing selectors', missing);
  }
}
