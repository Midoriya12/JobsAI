/**
 * SmartRecruiters ATS Handler
 * 
 * SmartRecruiters forms typically have:
 * - Multi-step application process
 * - Account creation option
 * - LinkedIn import option
 * - Standard form fields with data-test attributes
 */

import { AtsType } from '@prisma/client';
import { AtsHandlerConfig, STANDARD_FIELD_KEYS } from './index';

export const smartrecruitersHandler: AtsHandlerConfig = {
  atsType: AtsType.SMARTRECRUITERS,
  name: 'SmartRecruiters',
  
  fieldSelectors: [
    {
      fieldKey: STANDARD_FIELD_KEYS.FIRST_NAME,
      selectors: [
        'input[name="firstName"]',
        'input[data-test="firstName"]',
        '#firstName',
        'input[autocomplete="given-name"]',
      ],
      type: 'text',
      labelPatterns: [/first\s*name/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LAST_NAME,
      selectors: [
        'input[name="lastName"]',
        'input[data-test="lastName"]',
        '#lastName',
        'input[autocomplete="family-name"]',
      ],
      type: 'text',
      labelPatterns: [/last\s*name/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.EMAIL,
      selectors: [
        'input[name="email"]',
        'input[data-test="email"]',
        'input[type="email"]',
        '#email',
      ],
      type: 'email',
      labelPatterns: [/email/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.PHONE,
      selectors: [
        'input[name="phoneNumber"]',
        'input[name="phone"]',
        'input[data-test="phone"]',
        'input[type="tel"]',
      ],
      type: 'tel',
      labelPatterns: [/phone|mobile/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LOCATION,
      selectors: [
        'input[name="location"]',
        'input[name="city"]',
        'input[data-test="location"]',
      ],
      type: 'text',
      labelPatterns: [/location|city/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.RESUME,
      selectors: [
        'input[name="resume"]',
        'input[data-test="resume-upload"]',
        'input[type="file"][accept*="pdf"]',
        '.resume-upload input[type="file"]',
      ],
      type: 'file',
      labelPatterns: [/resume|cv/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LINKEDIN,
      selectors: [
        'input[name="linkedin"]',
        'input[data-test="linkedin"]',
        'input[placeholder*="linkedin"]',
      ],
      type: 'url',
      labelPatterns: [/linkedin/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.COVER_LETTER,
      selectors: [
        'textarea[name="coverLetter"]',
        'textarea[data-test="coverLetter"]',
        '#coverLetter',
      ],
      type: 'textarea',
      labelPatterns: [/cover\s*letter/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.WORK_AUTHORIZATION,
      selectors: [
        'select[name="workAuthorization"]',
        '[data-test="workAuthorization"]',
        'select[name*="authorization"]',
      ],
      type: 'select',
      labelPatterns: [/work\s*authorization|legally\s*authorized/i],
    },
  ],
  
  submitButtonSelectors: [
    'button[type="submit"]',
    'button[data-test="submit"]',
    '.submit-application button',
    'button:contains("Submit")',
  ],
  
  applyButtonSelectors: [
    'a[href*="apply"]',
    'button[data-test="apply"]',
    '.apply-button',
  ],
  
  hasMultiStepForm: true,
  
  nextButtonSelectors: [
    'button[data-test="next"]',
    'button:contains("Next")',
    'button:contains("Continue")',
  ],
  
  fileUploadSelectors: [
    'input[name="resume"]',
    'input[data-test="resume-upload"]',
  ],
  
  notes: 'SmartRecruiters may have multi-step forms. Often offers LinkedIn import.',
};

