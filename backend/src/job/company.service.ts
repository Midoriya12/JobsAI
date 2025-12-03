import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AtsDetectorService } from './ats-detector.service';
import { AtsType } from '@prisma/client';
import {
  CompanySeed,
  RECOMMENDED_COMPANIES,
  RECOMMENDED_COMPANY_MAP,
  normalizeCompanyName,
} from './company.recommendations';

export interface UpsertCompanyDto {
  name: string;
  careersUrl: string;
  atsType?: AtsType;
  isActive?: boolean;
  greenhouseBoard?: string | null;
  leverSite?: string | null;
  workdayTenant?: string | null;
}

@Injectable()
export class CompanyService {
  private readonly logger = new Logger(CompanyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly atsDetector: AtsDetectorService,
  ) {}

  async upsertCompany(payload: UpsertCompanyDto) {
    const atsType =
      payload.atsType || this.atsDetector.detect(payload.careersUrl);
    const data = {
      name: payload.name,
      careersUrl: payload.careersUrl,
      atsType,
      isActive: payload.isActive ?? true,
      greenhouseBoard:
        payload.greenhouseBoard ||
        this.atsDetector.getGreenhouseBoard(payload.careersUrl),
      leverSite:
        payload.leverSite || this.atsDetector.getLeverSite(payload.careersUrl),
      workdayTenant:
        payload.workdayTenant ||
        this.atsDetector.getWorkdayTenant(payload.careersUrl)?.tenant,
    };

    this.logger.log(`Upserting company ${payload.name} (${atsType})`);
    return this.prisma.company.upsert({
      where: { name: payload.name },
      update: data,
      create: data,
    });
  }

  async listCompanies() {
    return this.prisma.company.findMany({
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Helper to quickly seed an array of companies. See comments in seed-data.ts
   * for suggested targets (FAANG, YC, etc.).
   */
  async bulkSeed(companies: UpsertCompanyDto[]) {
    const results: Awaited<ReturnType<typeof this.upsertCompany>>[] = [];
    for (const company of companies) {
      results.push(await this.upsertCompany(company));
    }
    return results;
  }

  /**
   * Returns the curated recommendations to seed new companies quickly.
   */
  getRecommendedCompanies(): CompanySeed[] {
    return RECOMMENDED_COMPANIES;
  }

  /**
   * Applies recommended ATS metadata to existing companies where atsType is UNKNOWN
   * or where ATS-specific identifiers (board/site/tenant) are missing.
   */
  async applyRecommendedMappings() {
    const companies = await this.prisma.company.findMany();
    const updates: Array<{ name: string; atsType?: AtsType }> = [];

    for (const company of companies) {
      const seed = RECOMMENDED_COMPANY_MAP[normalizeCompanyName(company.name)];
      if (!seed) continue;

      const data: any = {};
      if (!company.atsType || company.atsType === AtsType.UNKNOWN) {
        data.atsType = seed.atsType;
      }
      if (!company.greenhouseBoard && seed.greenhouseBoard) {
        data.greenhouseBoard = seed.greenhouseBoard;
      }
      if (!company.leverSite && seed.leverSite) {
        data.leverSite = seed.leverSite;
      }
      if (!company.workdayTenant && seed.workdayTenant) {
        data.workdayTenant = seed.workdayTenant;
      }
      if (!company.careersUrl && seed.careersUrl) {
        data.careersUrl = seed.careersUrl;
      }

      if (Object.keys(data).length > 0) {
        await this.prisma.company.update({
          where: { id: company.id },
          data,
        });
        updates.push({
          name: company.name,
          atsType: data.atsType ?? company.atsType,
        });
      }
    }

    return { updated: updates.length, details: updates };
  }
}
