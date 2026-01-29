import { Test, TestingModule } from '@nestjs/testing';
import { AtsDetectorService } from './ats-detector.service';
import { AtsType } from '@prisma/client';

describe('AtsDetectorService', () => {
  let service: AtsDetectorService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [AtsDetectorService],
    }).compile();

    service = module.get<AtsDetectorService>(AtsDetectorService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('detect - URL patterns', () => {
    it('should detect Greenhouse from URL', () => {
      expect(service.detect('https://boards.greenhouse.io/company/jobs/123')).toBe(AtsType.GREENHOUSE);
      expect(service.detect('https://job-boards.greenhouse.io/company')).toBe(AtsType.GREENHOUSE);
    });

    it('should detect Lever from URL', () => {
      expect(service.detect('https://jobs.lever.co/company/123')).toBe(AtsType.LEVER);
    });

    it('should detect Workday from URL', () => {
      expect(service.detect('https://company.myworkdayjobs.com/en-US/careers')).toBe(AtsType.WORKDAY);
      expect(service.detect('https://wd1.myworkdaysite.com/recruiting/company')).toBe(AtsType.WORKDAY);
    });

    it('should detect Ashby from URL', () => {
      expect(service.detect('https://jobs.ashbyhq.com/company')).toBe(AtsType.ASHBY);
    });

    it('should detect SmartRecruiters from URL', () => {
      expect(service.detect('https://jobs.smartrecruiters.com/company')).toBe(AtsType.SMARTRECRUITERS);
    });

    it('should detect BambooHR from URL', () => {
      expect(service.detect('https://company.bamboohr.com/careers')).toBe(AtsType.BAMBOOHR);
    });

    it('should detect Taleo from URL', () => {
      expect(service.detect('https://company.taleo.net/careersection')).toBe(AtsType.TALEO);
      expect(service.detect('https://oracle.com/careers/job/123')).toBe(AtsType.TALEO);
    });

    it('should detect iCIMS from URL', () => {
      expect(service.detect('https://careers-company.icims.com/jobs')).toBe(AtsType.ICIMS);
    });

    it('should detect Jobvite from URL', () => {
      expect(service.detect('https://jobs.jobvite.com/company')).toBe(AtsType.JOBVITE);
    });

    it('should return UNKNOWN for unrecognized URLs', () => {
      expect(service.detect('https://company.com/careers')).toBe(AtsType.UNKNOWN);
      expect(service.detect('https://linkedin.com/jobs/123')).toBe(AtsType.UNKNOWN);
    });
  });

  describe('detect - HTML signatures', () => {
    it('should detect Greenhouse from HTML', () => {
      const html = '<div data-greenhouse="true">Application</div>';
      expect(service.detect('https://company.com/apply', html)).toBe(AtsType.GREENHOUSE);
    });

    it('should detect Lever from HTML', () => {
      const html = '<div class="lever-jobs">Jobs</div>';
      expect(service.detect('https://company.com/apply', html)).toBe(AtsType.LEVER);
    });

    it('should detect Workday from HTML', () => {
      // Workday detection requires both 'workday' and 'wd' in HTML
      const html = '<div class="workday-app wd-container">Job</div>';
      expect(service.detect('https://company.com/apply', html)).toBe(AtsType.WORKDAY);
    });
  });

  describe('extractDomain', () => {
    it('should extract domain from URL', () => {
      expect(service.extractDomain('https://example.com/path')).toBe('example.com');
    });

    it('should include company slug for Lever', () => {
      expect(service.extractDomain('https://jobs.lever.co/stripe/123')).toBe('jobs.lever.co/stripe');
    });

    it('should include board name for Greenhouse', () => {
      expect(service.extractDomain('https://boards.greenhouse.io/stripe/jobs/123')).toBe('boards.greenhouse.io/stripe');
    });

    it('should handle invalid URLs gracefully', () => {
      expect(service.extractDomain('not-a-url')).toBe('not-a-url');
    });
  });

  describe('getAtsDisplayName', () => {
    it('should return human-readable names', () => {
      expect(service.getAtsDisplayName(AtsType.GREENHOUSE)).toBe('Greenhouse');
      expect(service.getAtsDisplayName(AtsType.LEVER)).toBe('Lever');
      expect(service.getAtsDisplayName(AtsType.WORKDAY)).toBe('Workday');
      expect(service.getAtsDisplayName(AtsType.UNKNOWN)).toBe('Unknown');
    });
  });

  describe('getGreenhouseBoard', () => {
    it('should extract board name from Greenhouse URL', () => {
      expect(service.getGreenhouseBoard('https://boards.greenhouse.io/stripe')).toBe('stripe');
      expect(service.getGreenhouseBoard('https://boards.greenhouse.io/stripe/jobs/123')).toBe('stripe');
    });

    it('should return null for non-Greenhouse URLs', () => {
      expect(service.getGreenhouseBoard('https://example.com')).toBeNull();
    });
  });

  describe('getLeverSite', () => {
    it('should extract site from Lever URL', () => {
      expect(service.getLeverSite('https://jobs.lever.co/stripe')).toBe('stripe');
      expect(service.getLeverSite('https://jobs.lever.co/stripe/123')).toBe('stripe');
    });

    it('should return null for non-Lever URLs', () => {
      expect(service.getLeverSite('https://example.com')).toBeNull();
    });
  });

  describe('getWorkdayTenant', () => {
    it('should extract tenant and site from Workday URL', () => {
      const result = service.getWorkdayTenant('https://stripe.myworkdayjobs.com/en-US/careers');
      expect(result).toEqual({ tenant: 'stripe', site: 'en-US' });
    });

    it('should return null for non-Workday URLs', () => {
      expect(service.getWorkdayTenant('https://example.com')).toBeNull();
    });
  });
});

