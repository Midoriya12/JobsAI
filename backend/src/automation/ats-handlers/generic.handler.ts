/**
 * Generic Form Handler
 * 
 * Fallback handler for unknown ATS platforms or custom career pages.
 * Uses common field patterns and heuristics to detect form fields.
 * 
 * This handler is used when:
 * - ATS type is UNKNOWN
 * - No specific handler exists for the detected ATS
 * - As a fallback layer for ATS-specific handlers
 */

import { AtsType } from '@prisma/client';
import { AtsHandlerConfig, STANDARD_FIELD_KEYS } from './index';

export const genericHandler: AtsHandlerConfig = {
  atsType: AtsType.UNKNOWN,
  name: 'Generic',
  
  fieldSelectors: [
    // Name fields - try various common patterns
    {
      fieldKey: STANDARD_FIELD_KEYS.FULL_NAME,
      selectors: [
        'input[name="name"]',
        'input[name="fullName"]',
        'input[name="full_name"]',
        'input[id="name"]',
        'input[autocomplete="name"]',
        'input[placeholder*="name" i]',
      ],
      type: 'text',
      labelPatterns: [/^name$|full\s*name/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.FIRST_NAME,
      selectors: [
        'input[name="firstName"]',
        'input[name="first_name"]',
        'input[name="fname"]',
        'input[id="firstName"]',
        'input[autocomplete="given-name"]',
      ],
      type: 'text',
      labelPatterns: [/first\s*name/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.LAST_NAME,
      selectors: [
        'input[name="lastName"]',
        'input[name="last_name"]',
        'input[name="lname"]',
        'input[id="lastName"]',
        'input[autocomplete="family-name"]',
      ],
      type: 'text',
      labelPatterns: [/last\s*name|surname/i],
    },
    
    // Contact fields
    {
      fieldKey: STANDARD_FIELD_KEYS.EMAIL,
      selectors: [
        'input[type="email"]',
        'input[name="email"]',
        'input[name="e-mail"]',
        'input[id="email"]',
        'input[autocomplete="email"]',
        'input[placeholder*="email" i]',
      ],
      type: 'email',
      labelPatterns: [/e-?mail/i],
      required: true,
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.PHONE,
      selectors: [
        'input[type="tel"]',
        'input[name="phone"]',
        'input[name="phoneNumber"]',
        'input[name="phone_number"]',
        'input[name="mobile"]',
        'input[id="phone"]',
        'input[autocomplete="tel"]',
        'input[placeholder*="phone" i]',
      ],
      type: 'tel',
      labelPatterns: [/phone|mobile|cell|telephone/i],
    },
    
    // Location
    {
      fieldKey: STANDARD_FIELD_KEYS.LOCATION,
      selectors: [
        'input[name="location"]',
        'input[name="city"]',
        'input[name="address"]',
        'input[autocomplete="address-level2"]',
        'input[placeholder*="city" i]',
        'input[placeholder*="location" i]',
      ],
      type: 'text',
      labelPatterns: [/location|city|address/i],
    },
    
    // URLs
    {
      fieldKey: STANDARD_FIELD_KEYS.LINKEDIN,
      selectors: [
        'input[name*="linkedin" i]',
        'input[id*="linkedin" i]',
        'input[placeholder*="linkedin" i]',
      ],
      type: 'url',
      labelPatterns: [/linkedin/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.GITHUB,
      selectors: [
        'input[name*="github" i]',
        'input[id*="github" i]',
        'input[placeholder*="github" i]',
      ],
      type: 'url',
      labelPatterns: [/github/i],
    },
    {
      fieldKey: STANDARD_FIELD_KEYS.PORTFOLIO,
      selectors: [
        'input[name*="portfolio" i]',
        'input[name*="website" i]',
        'input[id*="portfolio" i]',
        'input[placeholder*="portfolio" i]',
        'input[placeholder*="website" i]',
      ],
      type: 'url',
      labelPatterns: [/portfolio|website|personal\s*site/i],
    },
    
    // Resume/CV
    {
      fieldKey: STANDARD_FIELD_KEYS.RESUME,
      selectors: [
        'input[type="file"][accept*="pdf"]',
        'input[type="file"][accept*="doc"]',
        'input[name*="resume" i]',
        'input[name*="cv" i]',
        'input[id*="resume" i]',
        '.resume-upload input[type="file"]',
        '.file-upload input[type="file"]',
      ],
      type: 'file',
      labelPatterns: [/resume|cv|curriculum/i],
    },
    
    // Cover letter
    {
      fieldKey: STANDARD_FIELD_KEYS.COVER_LETTER,
      selectors: [
        'textarea[name*="cover" i]',
        'textarea[name*="letter" i]',
        'textarea[id*="cover" i]',
        'input[name*="cover" i][type="file"]',
      ],
      type: 'textarea',
      labelPatterns: [/cover\s*letter/i],
    },
  ],
  
  submitButtonSelectors: [
    'button[type="submit"]',
    'input[type="submit"]',
    'button:contains("Submit")',
    'button:contains("Apply")',
    '.submit-button',
    '.apply-button',
  ],
  
  applyButtonSelectors: [
    'a[href*="apply"]',
    'button:contains("Apply")',
    '.apply-button',
    'a:contains("Apply")',
  ],
  
  hasMultiStepForm: false,
  
  fileUploadSelectors: [
    'input[type="file"]',
  ],
  
  notes: 'Generic handler uses common patterns. May need domain-specific mappings for best results.',
};

