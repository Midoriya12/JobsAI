/**
 * ATS-Specific Form Handlers
 * 
 * Each ATS platform has its own form structure, field naming conventions, and behaviors.
 * These handlers provide:
 * 
 * 1. Known field selectors for common fields (name, email, phone, etc.)
 * 2. Field type detection heuristics specific to the ATS
 * 3. Special handling for multi-step forms, file uploads, etc.
 * 
 * The handlers are used by:
 * - FormInspectorService (backend): To improve field detection during form inspection
 * - Browser Extension (client): To fill forms with known-good selectors
 */

import { AtsType } from '@prisma/client';

/**
 * Standard field keys used across all ATS handlers.
 * These are the canonical names for common application fields.
 */
export const STANDARD_FIELD_KEYS = {
  FULL_NAME: 'full_name',
  FIRST_NAME: 'first_name',
  LAST_NAME: 'last_name',
  EMAIL: 'email',
  PHONE: 'phone',
  LOCATION: 'location',
  LINKEDIN: 'linkedin',
  GITHUB: 'github',
  PORTFOLIO: 'portfolio',
  WEBSITE: 'website',
  RESUME: 'resume',
  COVER_LETTER: 'cover_letter',
  WORK_AUTHORIZATION: 'work_authorization',
  VISA_SPONSORSHIP: 'visa_sponsorship',
  SALARY_EXPECTATION: 'salary_expectation',
  START_DATE: 'start_date',
  REFERRAL: 'referral',
  HOW_DID_YOU_HEAR: 'how_did_you_hear',
} as const;

export type StandardFieldKey = typeof STANDARD_FIELD_KEYS[keyof typeof STANDARD_FIELD_KEYS];

/**
 * A field selector definition for an ATS.
 */
export interface AtsFieldSelector {
  fieldKey: StandardFieldKey | string;
  selectors: string[];  // CSS selectors to try, in order of preference
  type: 'text' | 'email' | 'tel' | 'textarea' | 'select' | 'radio' | 'checkbox' | 'file' | 'url';
  labelPatterns?: RegExp[];  // Patterns to match field labels
  required?: boolean;
}

/**
 * Configuration for an ATS handler.
 */
export interface AtsHandlerConfig {
  atsType: AtsType;
  name: string;
  
  // Known field selectors for this ATS
  fieldSelectors: AtsFieldSelector[];
  
  // Selectors for the submit button
  submitButtonSelectors: string[];
  
  // Selectors for the "Apply" button that opens the form (if separate from submit)
  applyButtonSelectors?: string[];
  
  // Whether this ATS typically has multi-step forms
  hasMultiStepForm: boolean;
  
  // Selector for the "Next" button in multi-step forms
  nextButtonSelectors?: string[];
  
  // Selector for file upload inputs
  fileUploadSelectors?: string[];
  
  // Special handling notes
  notes?: string;
}

// Import individual handlers
import { greenhouseHandler } from './greenhouse.handler';
import { leverHandler } from './lever.handler';
import { workdayHandler } from './workday.handler';
import { ashbyHandler } from './ashby.handler';
import { smartrecruitersHandler } from './smartrecruiters.handler';
import { genericHandler } from './generic.handler';

/**
 * Map of ATS type to handler configuration.
 */
export const ATS_HANDLERS: Record<AtsType, AtsHandlerConfig> = {
  [AtsType.GREENHOUSE]: greenhouseHandler,
  [AtsType.LEVER]: leverHandler,
  [AtsType.WORKDAY]: workdayHandler,
  [AtsType.ASHBY]: ashbyHandler,
  [AtsType.SMARTRECRUITERS]: smartrecruitersHandler,
  [AtsType.BAMBOOHR]: genericHandler,  // TODO: Add specific handler
  [AtsType.TALEO]: genericHandler,     // TODO: Add specific handler
  [AtsType.ICIMS]: genericHandler,     // TODO: Add specific handler
  [AtsType.JOBVITE]: genericHandler,   // TODO: Add specific handler
  [AtsType.UNKNOWN]: genericHandler,
};

/**
 * Get the handler configuration for an ATS type.
 */
export function getAtsHandler(atsType: AtsType): AtsHandlerConfig {
  return ATS_HANDLERS[atsType] || genericHandler;
}

/**
 * Get all field selectors for an ATS, merged with generic fallbacks.
 */
export function getFieldSelectorsForAts(atsType: AtsType): AtsFieldSelector[] {
  const handler = getAtsHandler(atsType);
  const generic = genericHandler.fieldSelectors;
  
  // Merge: ATS-specific selectors take precedence
  const merged = new Map<string, AtsFieldSelector>();
  
  // Add generic first
  for (const selector of generic) {
    merged.set(selector.fieldKey, selector);
  }
  
  // Override with ATS-specific
  for (const selector of handler.fieldSelectors) {
    merged.set(selector.fieldKey, selector);
  }
  
  return Array.from(merged.values());
}

export { greenhouseHandler, leverHandler, workdayHandler, ashbyHandler, smartrecruitersHandler, genericHandler };

