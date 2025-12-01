import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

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

  constructor(private prisma: PrismaService) {}

  async scrapeBoards(): Promise<number> {
    let total = 0;
    for (const board of this.boards) {
      try {
        const url = `https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`;
        this.logger.log(`Fetching Greenhouse board: ${url}`);
        const resp = await fetch(url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
        });
        if (!resp.ok) {
          this.logger.warn(`Greenhouse fetch failed for ${board}: ${resp.status}`);
          continue;
        }
        const json = (await resp.json()) as { jobs: GreenhouseJob[] };
        for (const job of json.jobs || []) {
          try {
            // Clean HTML content and extract text
            const description = this.cleanDescription(job.content || job.title);

            await this.prisma.job.upsert({
              where: {
                source_externalId: {
                  source: 'greenhouse',
                  externalId: `${board}-${job.id}`,
                },
              },
              update: {
                title: job.title,
                company: board,
                location: job.location?.name || 'Remote/Various',
                description,
                url: job.absolute_url,
              },
              create: {
                title: job.title,
                company: board,
                location: job.location?.name || 'Remote/Various',
                description,
                url: job.absolute_url,
                source: 'greenhouse',
                externalId: `${board}-${job.id}`,
              },
            });
            total += 1;
          } catch (error: any) {
            this.logger.warn(`Failed to save Greenhouse job ${board}-${job.id}: ${error.message}`);
          }
        }
      } catch (error: any) {
        this.logger.error(`Error scraping Greenhouse board ${board}: ${error.message}`);
      }
    }
    this.logger.log(`Greenhouse scraping completed: ${total} jobs saved`);
    return total;
  }

  private cleanDescription(html: string): string {
    if (!html) return 'No description available';

    // Remove HTML tags and decode entities
    let text = html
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
