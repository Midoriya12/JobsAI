import { Injectable, Logger } from '@nestjs/common';
import { Company } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AtsDetectorService } from './ats-detector.service';

interface LeverJob {
  text: string;
  hostedUrl: string;
  categories: {
    location?: string;
  };
  id: string;
  company?: string;
  descriptionPlain?: string;
}

@Injectable()
export class LeverScraperService {
  private readonly logger = new Logger(LeverScraperService.name);
  private readonly companies = [
    'airtable',
    'figma',
    'vercel',
    'linear',
    'openai',
    'databricks',
    'brex',
    'notion',
    'ramp',
    'mercury',
    'zapier',
    'retool',
    'onboardiq',
    'lattice',
    'benchling',
  ];

  constructor(
    private prisma: PrismaService,
    private readonly atsDetector: AtsDetectorService,
  ) {}

  async scrapeCompany(company: Company): Promise<number> {
    const site =
      company.leverSite ||
      this.atsDetector.getLeverSite(company.careersUrl) ||
      company.name.toLowerCase().replace(/\s+/g, '');

    if (!site) {
      throw new Error(`No Lever site configured for ${company.name}`);
    }

    const url = `https://api.lever.co/v0/postings/${site}?mode=json`;
    this.logger.log(`Fetching Lever board for ${company.name}: ${url}`);
    const resp = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });
    if (!resp.ok) {
      this.logger.warn(
        `Lever fetch failed for ${company.name}: ${resp.status}`,
      );
      await this.prisma.company.update({
        where: { id: company.id },
        data: { scrapeErrors: { increment: 1 } },
      });
      return 0;
    }

    const jobs = (await resp.json()) as LeverJob[];
    const scrapedIds = new Set<string>();

    for (const job of jobs) {
      try {
        const externalId = `${site}-${job.id}`;
        const location = job.categories?.location || 'Remote';
        const description =
          job.descriptionPlain ||
          `${job.text} at ${job.company || company.name}. View posting for details.`;

        await this.prisma.job.upsert({
          where: {
            source_externalId: {
              source: 'lever',
              externalId,
            },
          },
          update: {
            title: job.text,
            company: company.name,
            companyId: company.id,
            location,
            normalizedLocation: location,
            description,
            url: job.hostedUrl,
            atsType: 'LEVER',
            externalId,
            externalJobId: job.id,
            source: 'lever',
            isActive: true,
            lastSeenAt: new Date(),
          },
          create: {
            title: job.text,
            company: company.name,
            companyId: company.id,
            location,
            normalizedLocation: location,
            description,
            url: job.hostedUrl,
            source: 'lever',
            externalId,
            externalJobId: job.id,
            atsType: 'LEVER',
            isActive: true,
            lastSeenAt: new Date(),
          },
        });
        scrapedIds.add(externalId);
      } catch (error: any) {
        this.logger.warn(
          `Failed to save Lever job ${company.name}-${job.id}: ${error.message}`,
        );
      }
    }

    await this.prisma.job.updateMany({
      where: {
        companyId: company.id,
        source: 'lever',
        externalId: { notIn: Array.from(scrapedIds) },
      },
      data: { isActive: false },
    });

    await this.prisma.company.update({
      where: { id: company.id },
      data: {
        atsType: 'LEVER',
        leverSite: site,
        jobCount: scrapedIds.size,
        lastScrapedAt: new Date(),
        scrapeErrors: 0,
      },
    });

    this.logger.log(
      `Lever scraping completed for ${company.name}: ${scrapedIds.size} jobs saved`,
    );
    return scrapedIds.size;
  }

  async scrapeCompanies(): Promise<number> {
    let total = 0;
    for (const company of this.companies) {
      try {
        const companyRecord = await this.prisma.company.upsert({
          where: { name: company },
          update: {
            careersUrl: `https://jobs.lever.co/${company}`,
            atsType: 'LEVER',
          },
          create: {
            name: company,
            careersUrl: `https://jobs.lever.co/${company}`,
            atsType: 'LEVER',
            leverSite: company,
          },
        });
        total += await this.scrapeCompany(companyRecord);
      } catch (error: any) {
        this.logger.error(
          `Error scraping Lever for ${company}: ${error.message}`,
        );
      }
    }
    this.logger.log(`Lever scraping completed: ${total} jobs saved`);
    return total;
  }
}
