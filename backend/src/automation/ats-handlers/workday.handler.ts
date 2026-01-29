/**
 * Workday ATS Handler
 * 
 * Workday is a complex enterprise ATS with:
 * - Multi-step application process
 * - Dynamic form loading (React-based)
 * - Account creation often required
 * - Complex field naming with data-automation-id attributes
 */

import { AtsType } from '@prisma/client';
import { AtsHandlerConfig, STANDARD_FIELD_KEYS } from './index';

export const workdayHandler: AtsHandlerConfig = {
  atsType: AtsType.WORKDAY,
  name: 'Workday',
  
  fieldSelectors: [
    {
      fieldKey: STANDARD_FIELD_KEYS.FIRST_NAME,
      selectors: [
        '[data-automation-id="legalNameSection_firstName"]',
        'input[data-automation-id*="firstName"]',
        'input[name*="firstName"]',
        '#input-1', // Workday often uses generic IDs
      ],
      type: 'text',
      labelPatterns: [/first\s*name/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LAST_NAME,
      selectors: [
        '[data-automation-id="legalNameSection_lastName"]',
        'input[data-automation-id*="lastName"]',
        'input[name*="lastName"]',
      ],
      type: 'text',
      labelPatterns: [/last\s*name/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.EMAIL,
      selectors: [
        '[data-automation-id="email"]',
        'input[data-automation-id*="email"]',
        'input[type="email"]',
        'input[name*="email"]',
      ],
      type: 'email',
      labelPatterns: [/email/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.PHONE,
      selectors: [
        '[data-automation-id="phone-number"]',
        'input[data-automation-id*="phone"]',
        'input[type="tel"]',
        'input[name*="phone"]',
      ],
      type: 'tel',
      labelPatterns: [/phone|mobile/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LOCATION,
      selectors: [
        '[data-automation-id="addressSection_city"]',
        'input[data-automation-id*="city"]',
        'input[data-automation-id*="location"]',
      ],
      type: 'text',
      labelPatterns: [/city|location/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.RESUME,
      selectors: [
        '[data-automation-id="file-upload-input-ref"]',
        'input[type="file"][data-automation-id*="resume"]',
        '.file-upload input[type="file"]',
        'input[type="file"]',
      ],
      type: 'file',
      labelPatterns: [/resume|cv|upload/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LINKEDIN,
      selectors: [
        'input[data-automation-id*="linkedin"]',
        'input[name*="linkedin"]',
        'input[placeholder*="linkedin"]',
      ],
      type: 'url',
      labelPatterns: [/linkedin/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.WORK_AUTHORIZATION,
      selectors: [
        '[data-automation-id*="workAuthorization"]',
        'select[data-automation-id*="authorization"]',
        '[data-automation-id*="legallyAuthorized"]',
      ],
      type: 'select',
      labelPatterns: [/work\s*authorization|legally\s*authorized/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.VISA_SPONSORSHIP,
      selectors: [
        '[data-automation-id*="sponsorship"]',
        '[data-automation-id*="visa"]',
        'select[data-automation-id*="sponsorship"]',
      ],
      type: 'select',
      labelPatterns: [/visa|sponsorship/i],
    },
  ],
  
  submitButtonSelectors: [
    '[data-automation-id="bottom-navigation-next-button"]',
    '[data-automation-id="submit"]',
    'button[data-automation-id*="submit"]',
    'button[type="submit"]',
  ],
  
  applyButtonSelectors: [
    '[data-automation-id="jobPostingApplyButton"]',
    'a[data-automation-id*="apply"]',
    'button[data-automation-id*="apply"]',
  ],
  
  hasMultiStepForm: true,
  
  nextButtonSelectors: [
    '[data-automation-id="bottom-navigation-next-button"]',
    'button[data-automation-id*="next"]',
    'button:contains("Next")',
    'button:contains("Continue")',
  ],
  
  fileUploadSelectors: [
    '[data-automation-id="file-upload-input-ref"]',
    'input[type="file"]',
  ],
  
  notes: 'Workday has multi-step forms. May require account creation. Uses data-automation-id attributes.',
};

