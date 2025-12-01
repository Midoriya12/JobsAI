import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as cheerio from 'cheerio';
import { sampleJobs } from './seed-data';

@Injectable()
export class ScraperService {
    private readonly logger = new Logger(ScraperService.name);

    constructor(private prisma: PrismaService) { }

    async scrapeYCombinatorJobs() {
        this.logger.log('Starting Y Combinator job scraping...');

        try {
            // Fetch the Y Combinator jobs page
            const response = await fetch('https://www.ycombinator.com/jobs');
            const html = await response.text();
            const $ = cheerio.load(html);

            const jobs: any[] = [];

            // Parse job listings (this is a simplified example - actual selectors may vary)
            $('.job-listing').each((i, elem) => {
                const title = $(elem).find('.job-title').text().trim();
                const company = $(elem).find('.company-name').text().trim();
                const location = $(elem).find('.location').text().trim();
                const url = $(elem).find('a').attr('href');

                if (title && company && url) {
                    jobs.push({
                        title,
                        company,
                        location: location || 'Remote',
                        description: '', // Would need to fetch individual job page
                        url: url?.startsWith('http') ? url : `https://www.ycombinator.com${url}`,
                        source: 'ycombinator',
                        externalId: url,
                    });
                }
            });

            // Save to database
            for (const job of jobs) {
                await this.prisma.job.upsert({
                    where: {
                        source_externalId: {
                            source: job.source,
                            externalId: job.externalId || job.url,
                        }
                    },
                    update: job,
                    create: job,
                });
            }

            this.logger.log(`Scraped ${jobs.length} jobs from Y Combinator`);
            return jobs.length;
        } catch (error) {
            this.logger.error('Error scraping Y Combinator jobs:', error);
            throw error;
        }
    }

    async seedSampleJobs() {
        this.logger.log('Seeding sample jobs...');

        for (const job of sampleJobs) {
            await this.prisma.job.upsert({
                where: {
                    source_externalId: {
                        source: job.source,
                        externalId: job.externalId,
                    },
                },
                update: job,
                create: job,
            });
        }

        this.logger.log(`Seeded ${sampleJobs.length} sample jobs`);
        return sampleJobs.length;
    }
}
