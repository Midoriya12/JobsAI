import { Injectable, Logger } from '@nestjs/common';
import { Company } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AtsDetectorService } from './ats-detector.service';

interface WorkdayJobPosting {
  jobPostingId: string;
  title: string;
  locations?: string[];
  externalPath?: string;
  workerSubType?: string;
  timeType?: string;
}

@Injectable()
export class WorkdayScraperService {
  private readonly logger = new Logger(WorkdayScraperService.name);

  // Known site path overrides for tenants that return 400 on the default "careers" site
  private readonly siteHints: Record<string, string[]> = {
    airbnb: ['airbnb', 'Careers', 'external'],
    amazon: ['Amazon', 'main', 'External', 'careers'],
    apple: ['Apple', 'Careers', 'External'],
    doordash: ['DoorDash', 'careers', 'External'],
    google: ['GoogleCareers', 'careers', 'External'],
    meta: ['FacebookCareers', 'Careers', 'External'],
    microsoft: ['MSFT', 'Microsoft', 'Careers', 'External'],
    netflix: ['Netflix', 'jobs', 'External'],
    uber: ['uber', 'Careers', 'External'],
  };
  private readonly hostHints = ['wd5', 'wd1', 'wd3', 'wd2'];

  constructor(
    private readonly prisma: PrismaService,
    private readonly atsDetector: AtsDetectorService,
  ) {}

  async scrapeCompany(company: Company): Promise<number> {
    const tenantInfo =
      (company.workdayTenant
        ? { tenant: company.workdayTenant, site: 'careers' }
        : this.atsDetector.getWorkdayTenant(company.careersUrl)) || null;

    if (!tenantInfo) {
      this.logger.warn(`Workday tenant not found for ${company.name}`);
      return 0;
    }

    const sites = [
      tenantInfo.site || 'careers',
      ...(this.siteHints[tenantInfo.tenant] || []),
      'careers',
      'external',
      tenantInfo.tenant,
    ].filter((v, idx, arr) => v && arr.indexOf(v) === idx);

    let jobs: WorkdayJobPosting[] = [];
    let usedSite: string | null = null;
    let usedHost: string | null = null;

    for (const host of this.hostHints) {
      for (const site of sites) {
        const apiUrl = `https://${tenantInfo.tenant}.${host}.myworkdayjobs.com/wday/cxs/${tenantInfo.tenant}/${site}/jobs?limit=200`;
        this.logger.log(`Fetching Workday jobs for ${company.name}: ${apiUrl}`);

        try {
          const resp = await fetch(apiUrl, {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
              accept: 'application/json',
            },
          });
          if (!resp.ok) {
            this.logger.warn(
              `Workday fetch failed for ${company.name} (${host}/${site}): ${resp.status}`,
            );
            continue;
          }
          const data = await resp.json();
          jobs = data?.jobPostings || data?.data?.jobPostings || [];
          usedSite = site;
          usedHost = host;
          break;
        } catch (error: any) {
          this.logger.warn(
            `Workday fetch error for ${company.name} (${host}/${site}): ${error?.message}`,
          );
          continue;
        }
      }
      if (jobs.length) break;
    }

    if (!jobs.length) {
      this.logger.warn(
        `No Workday jobs retrieved for ${company.name} after trying sites: ${sites.join(', ')}`,
      );
      await this.prisma.company.update({
        where: { id: company.id },
        data: { scrapeErrors: { increment: 1 } },
      });
      return 0;
    }

    const scrapedIds = new Set<string>();

    for (const job of jobs) {
      const externalId = `${tenantInfo.tenant}-${job.jobPostingId}`;
      const location = job.locations?.[0] || 'Remote/Various';
      const url = job.externalPath
        ? `https://${tenantInfo.tenant}.${usedHost || 'wd5'}.myworkdayjobs.com/${usedSite || tenantInfo.site}/job/${job.externalPath}`
        : company.careersUrl;

      try {
        await this.prisma.job.upsert({
          where: {
            source_externalId: {
              source: 'workday',
              externalId,
            },
          },
          update: {
            title: job.title,
            company: company.name,
            companyId: company.id,
            location,
            normalizedLocation: location,
            description: job.title,
            url,
            atsType: 'WORKDAY',
            externalId,
            externalJobId: job.jobPostingId,
            source: 'workday',
            isActive: true,
            lastSeenAt: new Date(),
            employmentType: job.timeType,
          },
          create: {
            title: job.title,
            company: company.name,
            companyId: company.id,
            location,
            normalizedLocation: location,
            description: job.title,
            url,
            source: 'workday',
            externalId,
            externalJobId: job.jobPostingId,
            atsType: 'WORKDAY',
            isActive: true,
            lastSeenAt: new Date(),
            employmentType: job.timeType,
          },
        });
        scrapedIds.add(externalId);
      } catch (error: any) {
        this.logger.warn(
          `Failed to save Workday job ${company.name}-${externalId}: ${error.message}`,
        );
      }
    }

    await this.prisma.job.updateMany({
      where: {
        companyId: company.id,
        source: 'workday',
        externalId: { notIn: Array.from(scrapedIds) },
      },
      data: { isActive: false },
    });

    await this.prisma.company.update({
      where: { id: company.id },
      data: {
        atsType: 'WORKDAY',
        workdayTenant: tenantInfo.tenant,
        jobCount: scrapedIds.size,
        lastScrapedAt: new Date(),
        scrapeErrors: 0,
      },
    });

    this.logger.log(
      `Workday scraping completed for ${company.name}: ${scrapedIds.size} jobs saved`,
    );
    return scrapedIds.size;
  }
}
