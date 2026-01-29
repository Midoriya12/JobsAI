import { Injectable, Logger } from '@nestjs/common';
import { AtsType } from '@prisma/client';
import {
  RECOMMENDED_COMPANY_MAP,
  normalizeCompanyName,
} from './company.recommendations';

/**
 * ATS Detection Service
 *
 * Detects the Applicant Tracking System (ATS) used by a job posting.
 * This is critical for the autofill system because different ATS platforms
 * have different form structures, field naming conventions, and behaviors.
 *
 * Detection is done in layers:
 * 1. URL pattern matching (most reliable)
 * 2. HTML signature detection (fallback)
 * 3. Company name lookup (for known companies)
 */
@Injectable()
export class AtsDetectorService {
  private readonly logger = new Logger(AtsDetectorService.name);

  /**
   * Detect ATS type from URL and optional HTML content.
   * URL patterns are checked first (most reliable), then HTML signatures.
   */
  detect(url: string, html?: string): AtsType {
    const normalized = (url || '').toLowerCase();

    // ========== URL-based detection (most reliable) ==========

    // Greenhouse
    if (
      normalized.includes('boards.greenhouse.io') ||
      normalized.includes('greenhouse.io/embed') ||
      normalized.includes('job-boards.greenhouse.io')
    ) {
      return AtsType.GREENHOUSE;
    }

    // Lever
    if (
      normalized.includes('jobs.lever.co') ||
      normalized.includes('lever.co/') && normalized.includes('/apply')
    ) {
      return AtsType.LEVER;
    }

    // Workday
    if (
      normalized.includes('myworkdayjobs.com') ||
      normalized.includes('wd1.myworkdaysite.com') ||
      normalized.includes('wd3.myworkdaysite.com') ||
      normalized.includes('wd5.myworkdaysite.com')
    ) {
      return AtsType.WORKDAY;
    }

    // Ashby
    if (
      normalized.includes('ashbyhq.com') ||
      normalized.includes('jobs.ashby.com')
    ) {
      return AtsType.ASHBY;
    }

    // SmartRecruiters
    if (
      normalized.includes('smartrecruiters.com') ||
      normalized.includes('jobs.smartrecruiters.com')
    ) {
      return AtsType.SMARTRECRUITERS;
    }

    // BambooHR
    if (normalized.includes('bamboohr.com')) {
      return AtsType.BAMBOOHR;
    }

    // Taleo (Oracle)
    if (
      normalized.includes('taleo.net') ||
      normalized.includes('taleo.com') ||
      normalized.includes('oracle.com/careers') ||
      normalized.includes('oraclecloud.com/hcmUI')
    ) {
      return AtsType.TALEO;
    }

    // iCIMS
    if (
      normalized.includes('icims.com') ||
      normalized.includes('careers-') && normalized.includes('.icims.com')
    ) {
      return AtsType.ICIMS;
    }

    // Jobvite
    if (
      normalized.includes('jobvite.com') ||
      normalized.includes('jobs.jobvite.com')
    ) {
      return AtsType.JOBVITE;
    }

    // ========== HTML signature detection (fallback) ==========
    if (html) {
      const detected = this.detectFromHtml(html);
      if (detected !== AtsType.UNKNOWN) {
        return detected;
      }
    }

    return AtsType.UNKNOWN;
  }

  /**
   * Detect ATS from HTML content signatures.
   * Used when URL patterns don't match (e.g., embedded forms, custom domains).
   */
  private detectFromHtml(html: string): AtsType {
    const lowerHtml = html.toLowerCase();

    // Greenhouse signatures
    if (
      lowerHtml.includes('greenhouse') && lowerHtml.includes('application') ||
      lowerHtml.includes('data-greenhouse') ||
      lowerHtml.includes('greenhouse-job-board') ||
      lowerHtml.includes('grnhse_app')
    ) {
      return AtsType.GREENHOUSE;
    }

    // Lever signatures
    if (
      lowerHtml.includes('lever-jobs') ||
      lowerHtml.includes('lever-application') ||
      lowerHtml.includes('data-lever') ||
      lowerHtml.includes('lever.co/embed')
    ) {
      return AtsType.LEVER;
    }

    // Workday signatures
    if (
      lowerHtml.includes('workday') && lowerHtml.includes('wd') ||
      lowerHtml.includes('workdaycdn') ||
      lowerHtml.includes('wday.io') ||
      lowerHtml.includes('data-automation-id="jobPostingPage"')
    ) {
      return AtsType.WORKDAY;
    }

    // Ashby signatures
    if (
      lowerHtml.includes('ashbyhq') ||
      lowerHtml.includes('ashby-job') ||
      lowerHtml.includes('data-ashby')
    ) {
      return AtsType.ASHBY;
    }

    // SmartRecruiters signatures
    if (
      lowerHtml.includes('smartrecruiters') ||
      lowerHtml.includes('smrtr.io')
    ) {
      return AtsType.SMARTRECRUITERS;
    }

    // BambooHR signatures
    if (
      lowerHtml.includes('bamboohr') ||
      lowerHtml.includes('bamboo-hr')
    ) {
      return AtsType.BAMBOOHR;
    }

    // Taleo signatures
    if (
      lowerHtml.includes('taleo') ||
      lowerHtml.includes('oracle recruiting') ||
      lowerHtml.includes('oraclecloud') && lowerHtml.includes('hcm')
    ) {
      return AtsType.TALEO;
    }

    // iCIMS signatures
    if (
      lowerHtml.includes('icims') ||
      lowerHtml.includes('data-icims')
    ) {
      return AtsType.ICIMS;
    }

    // Jobvite signatures
    if (
      lowerHtml.includes('jobvite') ||
      lowerHtml.includes('jvi.io')
    ) {
      return AtsType.JOBVITE;
    }

    return AtsType.UNKNOWN;
  }

  detectByCompanyName(name?: string | null): AtsType {
    if (!name) return AtsType.UNKNOWN;
    const seed = RECOMMENDED_COMPANY_MAP[normalizeCompanyName(name)];
    return seed?.atsType ?? AtsType.UNKNOWN;
  }

  getMetadataFromCompanyName(name?: string | null): {
    atsType?: AtsType;
    greenhouseBoard?: string;
    leverSite?: string;
    workdayTenant?: string;
    ashbyOrgId?: string;
    careersUrl?: string;
  } | null {
    if (!name) return null;
    const seed = RECOMMENDED_COMPANY_MAP[normalizeCompanyName(name)];
    if (!seed) return null;
    return {
      atsType: seed.atsType,
      greenhouseBoard: seed.greenhouseBoard,
      leverSite: seed.leverSite,
      workdayTenant: seed.workdayTenant,
      ashbyOrgId: seed.ashbyOrgId,
      careersUrl: seed.careersUrl,
    };
  }

  getGreenhouseBoard(careersUrl: string): string | null {
    try {
      const url = new URL(careersUrl);
      if (url.hostname.includes('boards.greenhouse.io')) {
        const parts = url.pathname.split('/').filter(Boolean);
        return parts[0] || null;
      }
      return null;
    } catch {
      return null;
    }
  }

  getLeverSite(careersUrl: string): string | null {
    try {
      const url = new URL(careersUrl);
      if (url.hostname.includes('lever.co')) {
        const parts = url.pathname.split('/').filter(Boolean);
        return parts[0] || null;
      }
      return null;
    } catch {
      return null;
    }
  }

  getWorkdayTenant(
    careersUrl: string,
  ): { tenant: string; site: string } | null {
    try {
      const url = new URL(careersUrl);
      if (!url.hostname.includes('myworkdayjobs.com')) return null;
      const tenant = url.hostname.split('.')[0];
      const parts = url.pathname.split('/').filter(Boolean);
      const site = parts[0] || 'careers';
      return { tenant, site };
    } catch {
      return null;
    }
  }

  /**
   * Extract domain from URL for use in DomainFieldMapping lookups.
   * Returns a normalized domain string.
   */
  extractDomain(url: string): string {
    try {
      const parsed = new URL(url);
      // For ATS platforms, include the path prefix for more specific matching
      // e.g., "jobs.lever.co/stripe" instead of just "jobs.lever.co"
      const hostname = parsed.hostname.toLowerCase();

      // For Lever, include the company slug
      if (hostname.includes('lever.co')) {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts.length > 0) {
          return `${hostname}/${parts[0]}`;
        }
      }

      // For Greenhouse, include the board name
      if (hostname.includes('greenhouse.io')) {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts.length > 0) {
          return `${hostname}/${parts[0]}`;
        }
      }

      return hostname;
    } catch {
      return url.toLowerCase();
    }
  }

  /**
   * Get human-readable name for an ATS type.
   */
  getAtsDisplayName(atsType: AtsType): string {
    const names: Record<AtsType, string> = {
      [AtsType.GREENHOUSE]: 'Greenhouse',
      [AtsType.LEVER]: 'Lever',
      [AtsType.WORKDAY]: 'Workday',
      [AtsType.ASHBY]: 'Ashby',
      [AtsType.SMARTRECRUITERS]: 'SmartRecruiters',
      [AtsType.BAMBOOHR]: 'BambooHR',
      [AtsType.TALEO]: 'Taleo (Oracle)',
      [AtsType.ICIMS]: 'iCIMS',
      [AtsType.JOBVITE]: 'Jobvite',
      [AtsType.UNKNOWN]: 'Unknown',
    };
    return names[atsType] || 'Unknown';
  }
}
