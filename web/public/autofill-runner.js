/**
 * JobsAI Autofill Runner
 * This script is loaded on the job application page to automatically fill the form
 */
(async function() {
  'use strict';

  console.log('[JobsAI] Autofill runner loaded');

  // Check if we're in the right context
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    console.error('[JobsAI] Must run in browser context');
    return;
  }

  // Get the application ID from localStorage
  const applicationId = localStorage.getItem('jobsai_pending_autofill');
  const timestamp = localStorage.getItem('jobsai_autofill_timestamp');

  if (!applicationId) {
    console.warn('[JobsAI] No pending autofill found. Please click "Apply Now" from the JobsAI dashboard first.');
    alert('No pending autofill found. Please click "Apply Now" from the JobsAI dashboard first.');
    return;
  }

  // Check if timestamp is recent (within 5 minutes)
  const fiveMinutesAgo = Date.now() - (5 * 60 * 1000);
  if (timestamp && parseInt(timestamp) < fiveMinutesAgo) {
    console.warn('[JobsAI] Autofill data expired. Please restart from the JobsAI dashboard.');
    localStorage.removeItem('jobsai_pending_autofill');
    localStorage.removeItem('jobsai_autofill_timestamp');
    alert('Autofill data expired. Please restart from the JobsAI dashboard.');
    return;
  }

  console.log('[JobsAI] Fetching application draft...');

  // Get the backend URL (default to same origin or use environment variable)
  const backendUrl = 'http://localhost:3001'; // Change this in production

  try {
    // Fetch the draft from the backend
    const response = await fetch(`${backendUrl}/jobs/applications/${applicationId}/draft`, {
      credentials: 'include',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token')}`,
      }
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch draft: ${response.status} ${response.statusText}`);
    }

    const draft = await response.json();
    const formSchema = draft.formSchema || draft.form_schema || {};
    const fieldValues = draft.fieldValues || draft.field_values || {};

    if (!formSchema.fields || formSchema.fields.length === 0) {
      console.warn('[JobsAI] No fields to fill');
      alert('No form fields found in the draft. The AI may have failed to analyze this form.');
      return;
    }

    console.log(`[JobsAI] Found ${formSchema.fields.length} fields to fill`);

    // Fill the form
    let filledCount = 0;
    let skippedCount = 0;
    const errors = [];

    for (const field of formSchema.fields) {
      // CRITICAL: Use field.name to match backend orchestrator
      const value = fieldValues[field.name] || fieldValues[field.selector] || '';

      if (!value || value === '__NEEDS_USER_INPUT__') {
        skippedCount++;
        console.log(`[JobsAI] Skipping field "${field.label}" (needs user input)`);
        continue;
      }

      try {
        const element = document.querySelector(field.selector);

        if (!element) {
          errors.push(`Field not found: ${field.label} (${field.selector})`);
          console.warn(`[JobsAI] Element not found for "${field.label}": ${field.selector}`);
          continue;
        }

        // Scroll element into view
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });

        // Fill based on field type
        if (field.type === 'file') {
          // File inputs cannot be programmatically set for security reasons
          element.style.border = '3px solid #10b981';
          element.style.backgroundColor = '#d1fae5';
          console.warn(`[JobsAI] Please upload your resume to: ${field.label}`);
          skippedCount++;
          continue;
        } else if (field.type === 'checkbox') {
          const shouldCheck = value.toLowerCase() === 'true' ||
                             value.toLowerCase() === 'yes' ||
                             value === '1';
          element.checked = shouldCheck;
          element.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (field.type === 'radio') {
          const name = element.getAttribute('name');
          if (name) {
            const radios = document.querySelectorAll(`input[type="radio"][name="${name}"]`);
            radios.forEach((radio) => {
              if (radio.value === value) {
                radio.checked = true;
                radio.dispatchEvent(new Event('change', { bubbles: true }));
              }
            });
          }
        } else if (field.type === 'select') {
          // Try exact value match first
          let matched = false;
          for (const option of element.options) {
            if (option.value === value) {
              element.value = value;
              matched = true;
              break;
            }
          }

          // Try case-insensitive label match
          if (!matched) {
            const valueLower = value.toLowerCase();
            for (const option of element.options) {
              if (option.text.trim().toLowerCase() === valueLower) {
                element.value = option.value;
                matched = true;
                break;
              }
            }
          }

          if (matched) {
            element.dispatchEvent(new Event('change', { bubbles: true }));
          } else {
            console.warn(`[JobsAI] Could not find matching option for "${field.label}": ${value}`);
          }
        } else {
          // Text inputs, textarea, etc.
          element.focus();
          element.value = value;
          element.dispatchEvent(new Event('input', { bubbles: true }));
          element.dispatchEvent(new Event('change', { bubbles: true }));
          element.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
          element.blur();
        }

        filledCount++;
        console.log(`[JobsAI] Filled "${field.label}": ${value.substring(0, 50)}${value.length > 50 ? '...' : ''}`);

      } catch (error) {
        errors.push(`Error filling ${field.label}: ${error.message}`);
        console.error(`[JobsAI] Error filling "${field.label}":`, error);
      }
    }

    // Scroll to submit button
    setTimeout(() => {
      const submitButton = document.querySelector('button[type="submit"], input[type="submit"]');
      if (submitButton) {
        submitButton.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 1000);

    // Clean up localStorage
    localStorage.removeItem('jobsai_pending_autofill');

    // Show summary
    console.log('[JobsAI] Autofill complete!');
    console.log(`- Filled: ${filledCount} fields`);
    console.log(`- Skipped: ${skippedCount} fields (need user input)`);
    console.log(`- Errors: ${errors.length}`);

    if (errors.length > 0) {
      console.warn('[JobsAI] Errors encountered:', errors);
    }

    // Show user-friendly alert
    let message = `✅ JobsAI Autofill Complete!\n\n`;
    message += `Filled: ${filledCount} fields\n`;
    if (skippedCount > 0) {
      message += `Skipped: ${skippedCount} fields (please fill manually)\n`;
    }
    if (errors.length > 0) {
      message += `Errors: ${errors.length} (check console for details)\n`;
    }
    message += `\nPlease review the form, complete any CAPTCHA, and submit.`;

    alert(message);

  } catch (error) {
    console.error('[JobsAI] Autofill failed:', error);
    alert(`Failed to autofill: ${error.message}\n\nPlease check the console for details.`);
  }
})();
