import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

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

  constructor(private prisma: PrismaService) {}

  async scrapeCompanies(): Promise<number> {
    let total = 0;
    for (const company of this.companies) {
      try {
        const url = `https://api.lever.co/v0/postings/${company}?mode=json`;
        this.logger.log(`Fetching Lever board for ${company}: ${url}`);
        const resp = await fetch(url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
        });
        if (!resp.ok) {
          this.logger.warn(`Lever fetch failed for ${company}: ${resp.status}`);
          continue;
        }
        const jobs = (await resp.json()) as LeverJob[];
        for (const job of jobs) {
          try {
            await this.prisma.job.upsert({
              where: {
                source_externalId: {
                  source: 'lever',
                  externalId: `${company}-${job.id}`,
                },
              },
              update: {
                title: job.text,
                company: job.company || company,
                location: job.categories?.location || 'Remote',
                description:
                  job.descriptionPlain ||
                  `${job.text} at ${job.company || company}. View posting for details.`,
                url: job.hostedUrl,
              },
              create: {
                title: job.text,
                company: job.company || company,
                location: job.categories?.location || 'Remote',
                description:
                  job.descriptionPlain ||
                  `${job.text} at ${job.company || company}. View posting for details.`,
                url: job.hostedUrl,
                source: 'lever',
                externalId: `${company}-${job.id}`,
              },
            });
            total += 1;
          } catch (error: any) {
            this.logger.warn(`Failed to save Lever job ${company}-${job.id}: ${error.message}`);
          }
        }
      } catch (error: any) {
        this.logger.error(`Error scraping Lever for ${company}: ${error.message}`);
      }
    }
    this.logger.log(`Lever scraping completed: ${total} jobs saved`);
    return total;
  }
}
