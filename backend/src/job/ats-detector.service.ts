import { Injectable } from '@nestjs/common';
import { AtsType } from '@prisma/client';
import {
  RECOMMENDED_COMPANY_MAP,
  normalizeCompanyName,
} from './company.recommendations';

@Injectable()
export class AtsDetectorService {
  detect(url: string, html?: string): AtsType {
    const normalized = (url || '').toLowerCase();
    if (
      normalized.includes('boards.greenhouse.io') ||
      normalized.includes('greenhouse.io')
    ) {
      return AtsType.GREENHOUSE;
    }
    if (
      normalized.includes('jobs.lever.co') ||
      normalized.includes('lever.co')
    ) {
      return AtsType.LEVER;
    }
    if (normalized.includes('myworkdayjobs.com')) {
      return AtsType.WORKDAY;
    }
    if (normalized.includes('ashbyhq.com')) {
      return AtsType.ASHBY;
    }
    if (normalized.includes('smartrecruiters.com')) {
      return AtsType.SMARTRECRUITERS;
    }
    if (normalized.includes('bamboohr.com')) {
      return AtsType.BAMBOOHR;
    }

    const lowerHtml = (html || '').toLowerCase();
    if (lowerHtml.includes('greenhouse') && lowerHtml.includes('apply')) {
      return AtsType.GREENHOUSE;
    }
    if (lowerHtml.includes('lever-jobs')) {
      return AtsType.LEVER;
    }
    if (lowerHtml.includes('workday') && lowerHtml.includes('wd')) {
      return AtsType.WORKDAY;
    }
    if (lowerHtml.includes('ashbyhq')) {
      return AtsType.ASHBY;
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
}
