/**
 * Ashby ATS Handler
 * 
 * Ashby is a modern ATS with:
 * - Clean, React-based forms
 * - Single page applications
 * - Good accessibility attributes
 * - Consistent field naming
 */

import { AtsType } from '@prisma/client';
import { AtsHandlerConfig, STANDARD_FIELD_KEYS } from './index';

export const ashbyHandler: AtsHandlerConfig = {
  atsType: AtsType.ASHBY,
  name: 'Ashby',
  
  fieldSelectors: [
    {
      fieldKey: STANDARD_FIELD_KEYS.FIRST_NAME,
      selectors: [
        'input[name="firstName"]',
        'input[name="_systemfield_firstName"]',
        'input[data-testid="firstName"]',
        '#firstName',
      ],
      type: 'text',
      labelPatterns: [/first\s*name/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LAST_NAME,
      selectors: [
        'input[name="lastName"]',
        'input[name="_systemfield_lastName"]',
        'input[data-testid="lastName"]',
        '#lastName',
      ],
      type: 'text',
      labelPatterns: [/last\s*name/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.EMAIL,
      selectors: [
        'input[name="email"]',
        'input[name="_systemfield_email"]',
        'input[type="email"]',
        'input[data-testid="email"]',
      ],
      type: 'email',
      labelPatterns: [/email/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.PHONE,
      selectors: [
        'input[name="phone"]',
        'input[name="_systemfield_phone"]',
        'input[type="tel"]',
        'input[data-testid="phone"]',
      ],
      type: 'tel',
      labelPatterns: [/phone|mobile/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LOCATION,
      selectors: [
        'input[name="location"]',
        'input[name="_systemfield_location"]',
        'input[data-testid="location"]',
      ],
      type: 'text',
      labelPatterns: [/location|city/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.RESUME,
      selectors: [
        'input[name="resume"]',
        'input[type="file"][accept*="pdf"]',
        '[data-testid="resume-upload"] input[type="file"]',
        '.resume-upload input[type="file"]',
      ],
      type: 'file',
      labelPatterns: [/resume|cv/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LINKEDIN,
      selectors: [
        'input[name="linkedIn"]',
        'input[name*="linkedin"]',
        'input[placeholder*="linkedin"]',
      ],
      type: 'url',
      labelPatterns: [/linkedin/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.GITHUB,
      selectors: [
        'input[name="github"]',
        'input[name*="github"]',
        'input[placeholder*="github"]',
      ],
      type: 'url',
      labelPatterns: [/github/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.PORTFOLIO,
      selectors: [
        'input[name="portfolio"]',
        'input[name="website"]',
        'input[name*="portfolio"]',
      ],
      type: 'url',
      labelPatterns: [/portfolio|website/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.COVER_LETTER,
      selectors: [
        'textarea[name="coverLetter"]',
        'textarea[name*="cover"]',
        '[data-testid="coverLetter"] textarea',
      ],
      type: 'textarea',
      labelPatterns: [/cover\s*letter/i],
    },
  ],
  
  submitButtonSelectors: [
    'button[type="submit"]',
    'button[data-testid="submit"]',
    '.submit-button',
    'button:contains("Submit")',
  ],
  
  applyButtonSelectors: [
    'a[href*="apply"]',
    'button:contains("Apply")',
    '[data-testid="apply-button"]',
  ],
  
  hasMultiStepForm: false,
  
  fileUploadSelectors: [
    'input[name="resume"]',
    '[data-testid="resume-upload"] input[type="file"]',
  ],
  
  notes: 'Ashby forms are typically single-page with good accessibility.',
};

