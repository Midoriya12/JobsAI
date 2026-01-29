/**
 * Lever ATS Handler
 * 
 * Lever forms are typically:
 * - Clean, modern design
 * - Single page with sections
 * - Resume upload via drag-and-drop or file input
 * - Custom questions in expandable sections
 */

import { AtsType } from '@prisma/client';
import { AtsHandlerConfig, STANDARD_FIELD_KEYS } from './index';

export const leverHandler: AtsHandlerConfig = {
  atsType: AtsType.LEVER,
  name: 'Lever',
  
  fieldSelectors: [
    {
      fieldKey: STANDARD_FIELD_KEYS.FULL_NAME,
      selectors: [
        'input[name="name"]',
        'input[name="fullName"]',
        '#name',
        'input[placeholder*="Full name"]',
        '.application-name input',
      ],
      type: 'text',
      labelPatterns: [/full\s*name|name/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.EMAIL,
      selectors: [
        'input[name="email"]',
        '#email',
        'input[type="email"]',
        '.application-email input',
      ],
      type: 'email',
      labelPatterns: [/email/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.PHONE,
      selectors: [
        'input[name="phone"]',
        '#phone',
        'input[type="tel"]',
        '.application-phone input',
      ],
      type: 'tel',
      labelPatterns: [/phone|mobile/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LOCATION,
      selectors: [
        'input[name="location"]',
        'input[name="org"]',
        '#location',
        '.application-location input',
      ],
      type: 'text',
      labelPatterns: [/location|current\s*company|organization/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.RESUME,
      selectors: [
        'input[name="resume"]',
        '.resume-upload input[type="file"]',
        '.application-resume input[type="file"]',
        'input[type="file"][accept*="pdf"]',
        '[data-qa="resume-input"]',
      ],
      type: 'file',
      labelPatterns: [/resume|cv/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LINKEDIN,
      selectors: [
        'input[name="urls[LinkedIn]"]',
        'input[name*="linkedin"]',
        'input[placeholder*="linkedin"]',
      ],
      type: 'url',
      labelPatterns: [/linkedin/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.GITHUB,
      selectors: [
        'input[name="urls[GitHub]"]',
        'input[name*="github"]',
        'input[placeholder*="github"]',
      ],
      type: 'url',
      labelPatterns: [/github/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.PORTFOLIO,
      selectors: [
        'input[name="urls[Portfolio]"]',
        'input[name*="portfolio"]',
        'input[name*="website"]',
      ],
      type: 'url',
      labelPatterns: [/portfolio|website|personal\s*site/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.COVER_LETTER,
      selectors: [
        'textarea[name="comments"]',
        'textarea[name="coverLetter"]',
        '.application-comments textarea',
        '#comments',
      ],
      type: 'textarea',
      labelPatterns: [/cover\s*letter|additional\s*info|comments/i],
    },
  ],
  
  submitButtonSelectors: [
    'button[type="submit"]',
    '.application-submit button',
    'button[data-qa="submit-application"]',
    '.postings-btn-submit',
  ],
  
  applyButtonSelectors: [
    '.postings-btn-apply',
    'a[href*="apply"]',
    'button:contains("Apply")',
  ],
  
  hasMultiStepForm: false,
  
  fileUploadSelectors: [
    'input[name="resume"]',
    '.resume-upload input[type="file"]',
    '[data-qa="resume-input"]',
  ],
  
  notes: 'Lever forms are single-page. URLs section may have multiple link fields.',
};

