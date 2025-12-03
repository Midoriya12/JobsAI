import { Injectable, Logger } from '@nestjs/common';
import { Company } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AtsDetectorService } from './ats-detector.service';

interface GreenhouseJob {
  id: number;
  title: string;
  absolute_url: string;
  location?: { name?: string };
  content?: string;
  departments?: Array<{ name: string }>;
}

@Injectable()
export class GreenhouseScraperService {
  private readonly logger = new Logger(GreenhouseScraperService.name);

  private async fetchWithRetry(url: string, attempts = 3, delayMs = 1500): Promise<any | null> {
    for (let i = 0; i < attempts; i++) {
      try {
        const resp = await fetch(url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
        });
        if (resp.ok) {
          return resp.json();
        }
        this.logger.warn(`Greenhouse fetch failed (${resp.status}) for ${url}`);
      } catch (error: any) {
        this.logger.warn(`Greenhouse fetch error for ${url}: ${error?.message}`);
      }
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
    return null;
  }
  // Add more slugs as needed
  private readonly boards = [
    'openai',
    'databricks',
    'stripe',
    'datadog',
    'discord',
    'plaid',
    'coinbase',
    'robinhood',
    'notion',
    'rippling',
    'asana',
    'brex',
    'atlassian',
    'ramp',
    'mercury',
    'doordash',
  ];

  constructor(
    private prisma: PrismaService,
    private readonly atsDetector: AtsDetectorService,
  ) {}

  /**
   * Scrape a single company using its Greenhouse board slug or by inferring
   * the slug from the careers URL. This returns the number of active jobs found.
   */
  async scrapeCompany(company: Company): Promise<number> {
    const board =
      company.greenhouseBoard ||
      this.atsDetector.getGreenhouseBoard(company.careersUrl) ||
      company.name.toLowerCase().replace(/\s+/g, '');

    if (!board) {
      throw new Error(`No Greenhouse board configured for ${company.name}`);
    }

    const url = `https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`;
    this.logger.log(`Fetching Greenhouse board for ${company.name}: ${url}`);

    const resp = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });

    if (!resp.ok) {
      this.logger.warn(
        `Greenhouse fetch failed for ${company.name}: ${resp.status}`,
      );
      await this.prisma.company.update({
        where: { id: company.id },
        data: { scrapeErrors: { increment: 1 } },
      });
      return 0;
    }

    const json = (await resp.json()) as { jobs: GreenhouseJob[] };
    const scrapedIds = new Set<string>();

    for (const job of json.jobs || []) {
      try {
        const externalId = `${board}-${job.id}`;
        const description = this.cleanDescription(job.content || job.title);
        const location = job.location?.name || 'Remote/Various';

        await this.prisma.job.upsert({
          where: {
            source_externalId: {
              source: 'greenhouse',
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
            url: job.absolute_url,
            atsType: 'GREENHOUSE',
            externalId,
            externalJobId: String(job.id),
            source: 'greenhouse',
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
            url: job.absolute_url,
            source: 'greenhouse',
            externalId,
            externalJobId: String(job.id),
            atsType: 'GREENHOUSE',
            isActive: true,
            lastSeenAt: new Date(),
          },
        });
        scrapedIds.add(externalId);
      } catch (error: any) {
        this.logger.warn(
          `Failed to save Greenhouse job ${company.name}-${job.id}: ${error.message}`,
        );
      }
    }

    // Mark stale jobs as inactive
    await this.prisma.job.updateMany({
      where: {
        companyId: company.id,
        source: 'greenhouse',
        externalId: { notIn: Array.from(scrapedIds) },
      },
      data: { isActive: false },
    });

    await this.prisma.company.update({
      where: { id: company.id },
      data: {
        atsType: 'GREENHOUSE',
        greenhouseBoard: board,
        jobCount: scrapedIds.size,
        lastScrapedAt: new Date(),
        scrapeErrors: 0,
      },
    });

    this.logger.log(
      `Greenhouse scraping completed for ${company.name}: ${scrapedIds.size} jobs saved`,
    );
    return scrapedIds.size;
  }

  async scrapeBoards(): Promise<number> {
    let total = 0;
    // Reuse scrapeCompany for legacy static boards to keep backward compatibility
    for (const board of this.boards) {
      const company = await this.prisma.company.upsert({
        where: { name: board },
        update: {
          name: board,
          careersUrl: `https://boards.greenhouse.io/${board}`,
          atsType: 'GREENHOUSE',
        },
        create: {
          name: board,
          careersUrl: `https://boards.greenhouse.io/${board}`,
          atsType: 'GREENHOUSE',
          greenhouseBoard: board,
        },
      });
      total += await this.scrapeCompany(company);
    }
    this.logger.log(
      `Greenhouse scraping completed for static boards: ${total} jobs saved`,
    );
    return total;
  }

  private cleanDescription(html: string): string {
    if (!html) return 'No description available';

    // Remove HTML tags and decode entities
    const text = html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/?(p|div|h[1-6]|li|ul|ol)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\n\s*\n\s*\n/g, '\n\n') // Remove excessive newlines
      .trim();

    return text || 'No description available';
  }
}
