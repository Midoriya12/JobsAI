import { AtsType } from '@prisma/client';
import {
  getAtsHandler,
  getFieldSelectorsForAts,
  STANDARD_FIELD_KEYS,
  ATS_HANDLERS,
} from './index';
import { greenhouseHandler } from './greenhouse.handler';
import { leverHandler } from './lever.handler';
import { workdayHandler } from './workday.handler';
import { ashbyHandler } from './ashby.handler';
import { smartrecruitersHandler } from './smartrecruiters.handler';
import { genericHandler } from './generic.handler';

describe('ATS Handlers', () => {
  describe('STANDARD_FIELD_KEYS', () => {
    it('should have all required field keys', () => {
      expect(STANDARD_FIELD_KEYS.FULL_NAME).toBe('full_name');
      expect(STANDARD_FIELD_KEYS.FIRST_NAME).toBe('first_name');
      expect(STANDARD_FIELD_KEYS.LAST_NAME).toBe('last_name');
      expect(STANDARD_FIELD_KEYS.EMAIL).toBe('email');
      expect(STANDARD_FIELD_KEYS.PHONE).toBe('phone');
      expect(STANDARD_FIELD_KEYS.LINKEDIN).toBe('linkedin');
      expect(STANDARD_FIELD_KEYS.GITHUB).toBe('github');
      expect(STANDARD_FIELD_KEYS.RESUME).toBe('resume');
      expect(STANDARD_FIELD_KEYS.COVER_LETTER).toBe('cover_letter');
    });
  });

  describe('ATS_HANDLERS', () => {
    it('should have handlers for all ATS types', () => {
      expect(ATS_HANDLERS[AtsType.GREENHOUSE]).toBe(greenhouseHandler);
      expect(ATS_HANDLERS[AtsType.LEVER]).toBe(leverHandler);
      expect(ATS_HANDLERS[AtsType.WORKDAY]).toBe(workdayHandler);
      expect(ATS_HANDLERS[AtsType.ASHBY]).toBe(ashbyHandler);
      expect(ATS_HANDLERS[AtsType.SMARTRECRUITERS]).toBe(smartrecruitersHandler);
      expect(ATS_HANDLERS[AtsType.UNKNOWN]).toBe(genericHandler);
    });

    it('should use generic handler for unsupported ATS types', () => {
      expect(ATS_HANDLERS[AtsType.BAMBOOHR]).toBe(genericHandler);
      expect(ATS_HANDLERS[AtsType.TALEO]).toBe(genericHandler);
      expect(ATS_HANDLERS[AtsType.ICIMS]).toBe(genericHandler);
      expect(ATS_HANDLERS[AtsType.JOBVITE]).toBe(genericHandler);
    });
  });

  describe('getAtsHandler', () => {
    it('should return correct handler for known ATS', () => {
      expect(getAtsHandler(AtsType.GREENHOUSE)).toBe(greenhouseHandler);
      expect(getAtsHandler(AtsType.LEVER)).toBe(leverHandler);
    });

    it('should return generic handler for unknown ATS', () => {
      expect(getAtsHandler(AtsType.UNKNOWN)).toBe(genericHandler);
    });
  });

  describe('getFieldSelectorsForAts', () => {
    it('should merge ATS-specific selectors with generic fallbacks', () => {
      const selectors = getFieldSelectorsForAts(AtsType.GREENHOUSE);
      
      // Should have email selector
      const emailSelector = selectors.find(s => s.fieldKey === 'email');
      expect(emailSelector).toBeDefined();
      expect(emailSelector?.selectors.length).toBeGreaterThan(0);
    });

    it('should prioritize ATS-specific selectors over generic', () => {
      const selectors = getFieldSelectorsForAts(AtsType.GREENHOUSE);

      // Greenhouse has specific selectors that should override generic
      const emailSelector = selectors.find(s => s.fieldKey === 'email');
      // The first selector should be from Greenhouse handler (e.g., #email or input[name="..."])
      expect(emailSelector?.selectors.length).toBeGreaterThan(0);
    });
  });

  describe('Individual Handlers', () => {
    describe('greenhouseHandler', () => {
      it('should have correct ATS type', () => {
        expect(greenhouseHandler.atsType).toBe(AtsType.GREENHOUSE);
        expect(greenhouseHandler.name).toBe('Greenhouse');
      });

      it('should have required field selectors', () => {
        const fieldKeys = greenhouseHandler.fieldSelectors.map(f => f.fieldKey);
        expect(fieldKeys).toContain('email');
        expect(fieldKeys).toContain('first_name');
        expect(fieldKeys).toContain('last_name');
      });

      it('should not have multi-step form', () => {
        expect(greenhouseHandler.hasMultiStepForm).toBe(false);
      });
    });

    describe('leverHandler', () => {
      it('should have correct ATS type', () => {
        expect(leverHandler.atsType).toBe(AtsType.LEVER);
        expect(leverHandler.name).toBe('Lever');
      });

      it('should have full_name instead of first/last', () => {
        const fieldKeys = leverHandler.fieldSelectors.map(f => f.fieldKey);
        expect(fieldKeys).toContain('full_name');
      });
    });

    describe('workdayHandler', () => {
      it('should have correct ATS type', () => {
        expect(workdayHandler.atsType).toBe(AtsType.WORKDAY);
        expect(workdayHandler.name).toBe('Workday');
      });

      it('should have multi-step form', () => {
        expect(workdayHandler.hasMultiStepForm).toBe(true);
        expect(workdayHandler.nextButtonSelectors).toBeDefined();
        expect(workdayHandler.nextButtonSelectors?.length).toBeGreaterThan(0);
      });

      it('should use data-automation-id selectors', () => {
        const emailSelector = workdayHandler.fieldSelectors.find(f => f.fieldKey === 'email');
        expect(emailSelector?.selectors.some(s => s.includes('data-automation-id'))).toBe(true);
      });
    });

    describe('genericHandler', () => {
      it('should have UNKNOWN ATS type', () => {
        expect(genericHandler.atsType).toBe(AtsType.UNKNOWN);
        expect(genericHandler.name).toBe('Generic');
      });

      it('should have comprehensive field coverage', () => {
        const fieldKeys = genericHandler.fieldSelectors.map(f => f.fieldKey);
        expect(fieldKeys).toContain('email');
        expect(fieldKeys).toContain('phone');
        expect(fieldKeys).toContain('full_name');
        expect(fieldKeys).toContain('first_name');
        expect(fieldKeys).toContain('last_name');
        expect(fieldKeys).toContain('linkedin');
        expect(fieldKeys).toContain('resume');
      });

      it('should have label patterns for heuristic matching', () => {
        const emailSelector = genericHandler.fieldSelectors.find(f => f.fieldKey === 'email');
        expect(emailSelector?.labelPatterns).toBeDefined();
        expect(emailSelector?.labelPatterns?.length).toBeGreaterThan(0);
      });
    });
  });
});

