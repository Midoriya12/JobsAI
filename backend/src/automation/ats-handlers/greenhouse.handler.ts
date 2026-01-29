/**
 * Greenhouse ATS Handler
 * 
 * Greenhouse is one of the most common ATS platforms. Forms are typically:
 * - Single page with all fields visible
 * - Standard HTML form elements
 * - Resume upload via file input
 * - Custom questions at the bottom
 */

import { AtsType } from '@prisma/client';
import { AtsHandlerConfig, STANDARD_FIELD_KEYS } from './index';

export const greenhouseHandler: AtsHandlerConfig = {
  atsType: AtsType.GREENHOUSE,
  name: 'Greenhouse',
  
  fieldSelectors: [
    {
      fieldKey: STANDARD_FIELD_KEYS.FIRST_NAME,
      selectors: [
        '#first_name',
        'input[name="job_application[first_name]"]',
        'input[autocomplete="given-name"]',
        'input[data-field="first_name"]',
      ],
      type: 'text',
      labelPatterns: [/first\s*name/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LAST_NAME,
      selectors: [
        '#last_name',
        'input[name="job_application[last_name]"]',
        'input[autocomplete="family-name"]',
        'input[data-field="last_name"]',
      ],
      type: 'text',
      labelPatterns: [/last\s*name/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.EMAIL,
      selectors: [
        '#email',
        'input[name="job_application[email]"]',
        'input[type="email"]',
        'input[autocomplete="email"]',
      ],
      type: 'email',
      labelPatterns: [/email/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.PHONE,
      selectors: [
        '#phone',
        'input[name="job_application[phone]"]',
        'input[type="tel"]',
        'input[autocomplete="tel"]',
      ],
      type: 'tel',
      labelPatterns: [/phone|mobile|cell/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.RESUME,
      selectors: [
        '#resume',
        'input[name="job_application[resume]"]',
        'input[type="file"][accept*="pdf"]',
        '.resume-upload input[type="file"]',
        'input[data-field="resume"]',
      ],
      type: 'file',
      labelPatterns: [/resume|cv/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.COVER_LETTER,
      selectors: [
        '#cover_letter',
        'textarea[name="job_application[cover_letter]"]',
        'input[name="job_application[cover_letter]"]',
        'textarea[data-field="cover_letter"]',
      ],
      type: 'textarea',
      labelPatterns: [/cover\s*letter/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LINKEDIN,
      selectors: [
        'input[name*="linkedin"]',
        'input[placeholder*="linkedin"]',
        'input[data-field*="linkedin"]',
      ],
      type: 'url',
      labelPatterns: [/linkedin/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.WEBSITE,
      selectors: [
        'input[name*="website"]',
        'input[name*="portfolio"]',
        'input[placeholder*="website"]',
      ],
      type: 'url',
      labelPatterns: [/website|portfolio/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LOCATION,
      selectors: [
        'input[name*="location"]',
        'input[name*="city"]',
        'input[autocomplete="address-level2"]',
      ],
      type: 'text',
      labelPatterns: [/location|city|address/i],
    },
  ],
  
  submitButtonSelectors: [
    '#submit_app',
    'button[type="submit"]',
    'input[type="submit"]',
    'button[data-action="submit"]',
    '.application-submit button',
  ],
  
  applyButtonSelectors: [
    'a[href*="apply"]',
    'button:contains("Apply")',
    '.apply-button',
  ],
  
  hasMultiStepForm: false,
  
  fileUploadSelectors: [
    '#resume',
    'input[name="job_application[resume]"]',
    '.resume-upload input[type="file"]',
  ],
  
  notes: 'Greenhouse forms are typically single-page. Custom questions appear at the bottom.',
};

