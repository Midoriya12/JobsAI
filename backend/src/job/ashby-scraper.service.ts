import { Injectable, Logger } from '@nestjs/common';
import { Company } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

interface AshbyJob {
  id: string;
  title: string;
  employmentType?: string;
  location?: { name?: string };
  absoluteUrl?: string;
}

@Injectable()
export class AshbyScraperService {
  private readonly logger = new Logger(AshbyScraperService.name);
  // Add company slugs that use Ashby
  private readonly companies = [
    'anthropic',
    'mercury',
    'figma',
    'ramp',
    'stripe', // stripe sometimes uses Ashby postings
    'notion',
    'retool',
    'whatnot',
    'opencore',
    'openai',
  ];

  constructor(private prisma: PrismaService) {}

  async scrapeCompany(company: Company): Promise<number> {
    const orgId =
      company.ashbyOrgId ||
      company.name.toLowerCase().replace(/\s+/g, '');

    if (!orgId) {
      throw new Error(`No Ashby org ID configured for ${company.name}`);
    }

    this.logger.log(`Fetching Ashby board for ${company.name}: ${orgId}`);
    const resp = await fetch('https://jobs.ashbyhq.com/api/non-user-graphql', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      body: JSON.stringify({
        operationName: 'JobBoard',
        variables: {
          organizationSlug: orgId,
          includeUnlisted: false,
          limit: 500,
        },
        query:
          'query JobBoard($organizationSlug: String!, $includeUnlisted: Boolean, $limit: Int) { jobBoard: jobBoardWithTeams(organizationSlug: $organizationSlug, includeUnlisted: $includeUnlisted, limit: $limit) { teams { name jobs { id title employmentType location { name } absoluteUrl } } } }',
      }),
    });

    if (!resp.ok) {
      this.logger.warn(
        `Ashby fetch failed for ${company.name}: ${resp.status}`,
      );
      await this.prisma.company.update({
        where: { id: company.id },
        data: { scrapeErrors: { increment: 1 } },
      });
      return 0;
    }

    const json = await resp.json();
    const teams = json?.data?.jobBoard?.teams || [];
    const scrapedIds = new Set<string>();

    for (const team of teams) {
      for (const job of (team.jobs as AshbyJob[]) || []) {
        try {
          const externalId = `${orgId}-${job.id}`;
          const location = job.location?.name || 'Remote/Various';
          const description =
            `${job.title} at ${company.name}. ${job.employmentType || ''}`.trim();

          await this.prisma.job.upsert({
            where: {
              source_externalId: {
                source: 'ashby',
                externalId,
              },
            },
            update: {
              title: job.title,
              company: company.name,
              companyId: company.id,
              location,
              normalizedLocation: location,
              description,
              url:
                job.absoluteUrl || `https://jobs.ashbyhq.com/${orgId}/${job.id}`,
              atsType: 'ASHBY',
              externalId,
              externalJobId: job.id,
              source: 'ashby',
              isActive: true,
              lastSeenAt: new Date(),
            },
            create: {
              title: job.title,
              company: company.name,
              companyId: company.id,
              location,
              normalizedLocation: location,
              description,
              url:
                job.absoluteUrl || `https://jobs.ashbyhq.com/${orgId}/${job.id}`,
              source: 'ashby',
              externalId,
              externalJobId: job.id,
              atsType: 'ASHBY',
              isActive: true,
              lastSeenAt: new Date(),
            },
          });
          scrapedIds.add(externalId);
        } catch (error: any) {
          this.logger.warn(
            `Failed to save Ashby job ${company.name}-${job.id}: ${error.message}`,
          );
        }
      }
    }

    // Mark jobs not seen in this scrape as inactive
    await this.prisma.job.updateMany({
      where: {
        companyId: company.id,
        source: 'ashby',
        externalId: { notIn: Array.from(scrapedIds) },
      },
      data: { isActive: false },
    });

    await this.prisma.company.update({
      where: { id: company.id },
      data: {
        atsType: 'ASHBY',
        ashbyOrgId: orgId,
        jobCount: scrapedIds.size,
        lastScrapedAt: new Date(),
        scrapeErrors: 0,
      },
    });

    this.logger.log(
      `Ashby scraping completed for ${company.name}: ${scrapedIds.size} jobs saved`,
    );
    return scrapedIds.size;
  }

  async scrapeCompanies(): Promise<number> {
    let total = 0;
    for (const company of this.companies) {
      try {
        // Public Ashby GraphQL endpoint used by their boards
        const resp = await fetch(
          'https://jobs.ashbyhq.com/api/non-user-graphql',
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'user-agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
            body: JSON.stringify({
              operationName: 'JobBoard',
              variables: {
                organizationSlug: company,
                includeUnlisted: false,
                limit: 200,
              },
              query:
                'query JobBoard($organizationSlug: String!, $includeUnlisted: Boolean, $limit: Int) { jobBoard: jobBoardWithTeams(organizationSlug: $organizationSlug, includeUnlisted: $includeUnlisted, limit: $limit) { teams { name jobs { id title employmentType location { name } absoluteUrl } } } }',
            }),
          },
        );
        if (!resp.ok) {
          this.logger.warn(`Ashby fetch failed for ${company}: ${resp.status}`);
          continue;
        }
        const json = await resp.json();
        const teams = json?.data?.jobBoard?.teams || [];
        for (const team of teams) {
          for (const job of (team.jobs as AshbyJob[]) || []) {
            try {
              await this.prisma.job.upsert({
                where: {
                  source_externalId: {
                    source: 'ashby',
                    externalId: `${company}-${job.id}`,
                  },
                },
                update: {
                  title: job.title,
                  company,
                  location: job.location?.name || 'Remote/Various',
                  description:
                    `${job.title} at ${company}. ${job.employmentType || ''}`.trim(),
                  url:
                    job.absoluteUrl ||
                    `https://jobs.ashbyhq.com/${company}/${job.id}`,
                },
                create: {
                  title: job.title,
                  company,
                  location: job.location?.name || 'Remote/Various',
                  description:
                    `${job.title} at ${company}. ${job.employmentType || ''}`.trim(),
                  url:
                    job.absoluteUrl ||
                    `https://jobs.ashbyhq.com/${company}/${job.id}`,
                  source: 'ashby',
                  externalId: `${company}-${job.id}`,
                },
              });
              total += 1;
            } catch (error: any) {
              this.logger.warn(
                `Failed to save Ashby job ${company}-${job.id}: ${error.message}`,
              );
            }
          }
        }
      } catch (error: any) {
        this.logger.error(
          `Error scraping Ashby for ${company}: ${error.message}`,
        );
      }
    }
    this.logger.log(`Ashby scraping completed: ${total} jobs saved`);
    return total;
  }
}
