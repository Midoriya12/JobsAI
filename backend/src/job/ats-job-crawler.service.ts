import { Injectable, Logger } from '@nestjs/common';
import { AtsType, Company } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GreenhouseScraperService } from './greenhouse-scraper.service';
import { LeverScraperService } from './lever-scraper.service';
import { WorkdayScraperService } from './workday-scraper.service';
import { AshbyScraperService } from './ashby-scraper.service';
import { AtsDetectorService } from './ats-detector.service';

@Injectable()
export class AtsJobCrawlerService {
  private readonly logger = new Logger(AtsJobCrawlerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly greenhouse: GreenhouseScraperService,
    private readonly lever: LeverScraperService,
    private readonly workday: WorkdayScraperService,
    private readonly ashby: AshbyScraperService,
    private readonly atsDetector: AtsDetectorService,
  ) {}

  async crawlActiveCompanies() {
    const companies = await this.prisma.company.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });

    let total = 0;
    const perAts: Record<string, number> = {};

    for (const company of companies) {
      const ats = this.resolveAtsType(company);
      let count = 0;

      try {
        const metadata =
          this.atsDetector.getMetadataFromCompanyName(company.name) || {};
        const hydratedCompany: Company = {
          ...company,
          atsType: metadata.atsType ?? company.atsType,
          greenhouseBoard: metadata.greenhouseBoard ?? company.greenhouseBoard,
          leverSite: metadata.leverSite ?? company.leverSite,
          workdayTenant: metadata.workdayTenant ?? company.workdayTenant,
          ashbyOrgId: metadata.ashbyOrgId ?? company.ashbyOrgId,
          careersUrl: metadata.careersUrl ?? company.careersUrl,
        };
        const effectiveAts =
          hydratedCompany.atsType && hydratedCompany.atsType !== AtsType.UNKNOWN
            ? hydratedCompany.atsType
            : ats;
        if (metadata.atsType && metadata.atsType !== company.atsType) {
          await this.prisma.company.update({
            where: { id: company.id },
            data: { atsType: metadata.atsType },
          });
        }
        if (metadata.greenhouseBoard && !company.greenhouseBoard) {
          await this.prisma.company.update({
            where: { id: company.id },
            data: { greenhouseBoard: metadata.greenhouseBoard },
          });
        }
        if (metadata.leverSite && !company.leverSite) {
          await this.prisma.company.update({
            where: { id: company.id },
            data: { leverSite: metadata.leverSite },
          });
        }
        if (metadata.workdayTenant && !company.workdayTenant) {
          await this.prisma.company.update({
            where: { id: company.id },
            data: { workdayTenant: metadata.workdayTenant },
          });
        }
        if (metadata.careersUrl && !company.careersUrl) {
          await this.prisma.company.update({
            where: { id: company.id },
            data: { careersUrl: metadata.careersUrl },
          });
        }
        if (metadata.ashbyOrgId && !company.ashbyOrgId) {
          await this.prisma.company.update({
            where: { id: company.id },
            data: { ashbyOrgId: metadata.ashbyOrgId },
          });
        }

        switch (effectiveAts) {
          case AtsType.GREENHOUSE:
            count = await this.greenhouse.scrapeCompany(hydratedCompany);
            break;
          case AtsType.LEVER:
            count = await this.lever.scrapeCompany(hydratedCompany);
            break;
          case AtsType.WORKDAY:
            count = await this.workday.scrapeCompany(hydratedCompany);
            break;
          case AtsType.ASHBY:
            count = await this.ashby.scrapeCompany(hydratedCompany);
            break;
          default:
            this.logger.warn(
              `Skipping ${company.name} - unsupported ATS (${effectiveAts})`,
            );
            break;
        }
      } catch (error: any) {
        this.logger.error(
          `ATS crawl failed for ${company.name} (${ats}): ${error.message}`,
        );
        await this.prisma.company.update({
          where: { id: company.id },
          data: { scrapeErrors: { increment: 1 } },
        });
      }

      total += count;
      perAts[ats] = (perAts[ats] || 0) + count;
    }

    this.logger.log(
      `ATS crawl finished: ${total} jobs across ${companies.length} companies (${JSON.stringify(perAts)})`,
    );

    return { total, perAts, companyCount: companies.length };
  }

  private resolveAtsType(company: Company): AtsType {
    if (company.atsType && company.atsType !== AtsType.UNKNOWN) {
      return company.atsType;
    }
    const detectedFromUrl = this.atsDetector.detect(company.careersUrl);
    if (detectedFromUrl && detectedFromUrl !== AtsType.UNKNOWN) {
      this.prisma.company
        .update({
          where: { id: company.id },
          data: { atsType: detectedFromUrl },
        })
        .catch(() => null);
      return detectedFromUrl;
    }

    const detectedFromName = this.atsDetector.detectByCompanyName(company.name);
    if (detectedFromName && detectedFromName !== AtsType.UNKNOWN) {
      this.prisma.company
        .update({
          where: { id: company.id },
          data: { atsType: detectedFromName },
        })
        .catch(() => null);
      return detectedFromName;
    }

    return AtsType.UNKNOWN;
  }
}
