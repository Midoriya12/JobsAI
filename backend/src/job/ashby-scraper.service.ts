import { Injectable, Logger } from '@nestjs/common';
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
  ];

  constructor(private prisma: PrismaService) {}

  async scrapeCompanies(): Promise<number> {
    let total = 0;
    for (const company of this.companies) {
      try {
        // Public Ashby GraphQL endpoint used by their boards
        const resp = await fetch('https://jobs.ashbyhq.com/api/non-user-graphql', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'user-agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
          body: JSON.stringify({
            operationName: 'JobBoard',
            variables: { organizationSlug: company, includeUnlisted: false, limit: 200 },
            query:
              'query JobBoard($organizationSlug: String!, $includeUnlisted: Boolean, $limit: Int) { jobBoard: jobBoardWithTeams(organizationSlug: $organizationSlug, includeUnlisted: $includeUnlisted, limit: $limit) { teams { name jobs { id title employmentType location { name } absoluteUrl } } } }',
          }),
        });
        if (!resp.ok) {
          this.logger.warn(`Ashby fetch failed for ${company}: ${resp.status}`);
          continue;
        }
        const json = (await resp.json()) as any;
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
                  description: `${job.title} at ${company}. ${job.employmentType || ''}`.trim(),
                  url: job.absoluteUrl || `https://jobs.ashbyhq.com/${company}/${job.id}`,
                },
                create: {
                  title: job.title,
                  company,
                  location: job.location?.name || 'Remote/Various',
                  description: `${job.title} at ${company}. ${job.employmentType || ''}`.trim(),
                  url: job.absoluteUrl || `https://jobs.ashbyhq.com/${company}/${job.id}`,
                  source: 'ashby',
                  externalId: `${company}-${job.id}`,
                },
              });
              total += 1;
            } catch (error: any) {
              this.logger.warn(`Failed to save Ashby job ${company}-${job.id}: ${error.message}`);
            }
          }
        }
      } catch (error: any) {
        this.logger.error(`Error scraping Ashby for ${company}: ${error.message}`);
      }
    }
    this.logger.log(`Ashby scraping completed: ${total} jobs saved`);
    return total;
  }
}
