import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as cheerio from 'cheerio';

@Injectable()
export class IndeedScraperService {
    private readonly logger = new Logger(IndeedScraperService.name);
    private readonly baseUrl = 'https://www.indeed.com';

    constructor(private prisma: PrismaService) { }

    /**
     * Scrape jobs from Indeed based on search parameters
     * @param query - Job title or keywords (e.g., "software engineer", "data scientist")
     * @param location - Location (e.g., "San Francisco, CA", "Remote")
     * @param pages - Number of pages to scrape (default 5)
     */
    async scrapeIndeedJobs(
        query: string = 'software engineer',
        location: string = 'Remote',
        pages: number = 5
    ): Promise<number> {
        this.logger.log(`Starting Indeed scraping for "${query}" in "${location}"...`);
        let totalJobsScraped = 0;

        try {
            for (let page = 0; page < pages; page++) {
                const start = page * 10; // Indeed shows 10 results per page
                const searchUrl = this.buildSearchUrl(query, location, start);

                this.logger.log(`Scraping page ${page + 1}/${pages}: ${searchUrl}`);

                try {
                    // Fetch the search results page
                    const response = await fetch(searchUrl, {
                        headers: {
                            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                            'Accept-Language': 'en-US,en;q=0.5',
                        }
                    });

                    if (!response.ok) {
                        this.logger.warn(`Failed to fetch page ${page + 1}: HTTP ${response.status}`);
                        continue;
                    }

                    const html = await response.text();
                    const jobs = this.parseJobListings(html);

                    // Save jobs to database
                    for (const job of jobs) {
                        try {
                            await this.prisma.job.upsert({
                                where: {
                                    source_externalId: {
                                        source: 'indeed',
                                        externalId: job.externalId,
                                    }
                                },
                                update: {
                                    title: job.title,
                                    company: job.company,
                                    location: job.location,
                                    description: job.description,
                                    url: job.url,
                                },
                                create: job,
                            });
                            totalJobsScraped++;
                        } catch (error) {
                            this.logger.warn(`Failed to save job ${job.externalId}:`, error.message);
                        }
                    }

                    this.logger.log(`Page ${page + 1} completed: ${jobs.length} jobs found`);

                    // Add delay between requests to avoid rate limiting
                    if (page < pages - 1) {
                        await this.delay(2000 + Math.random() * 2000); // 2-4 seconds
                    }
                } catch (error) {
                    this.logger.error(`Error scraping page ${page + 1}:`, error.message);
                }
            }

            this.logger.log(`Indeed scraping completed: ${totalJobsScraped} jobs scraped`);
            return totalJobsScraped;
        } catch (error) {
            this.logger.error('Error in Indeed scraping process:', error);
            throw error;
        }
    }

    /**
     * Build Indeed search URL with query parameters
     */
    private buildSearchUrl(query: string, location: string, start: number): string {
        const params = new URLSearchParams({
            q: query,
            l: location,
            start: start.toString(),
            vjk: '', // Required parameter
        });

        return `${this.baseUrl}/jobs?${params.toString()}`;
    }

    /**
     * Parse job listings from Indeed HTML
     */
    private parseJobListings(html: string): any[] {
        const $ = cheerio.load(html);
        const jobs: any[] = [];

        // Indeed uses different selectors - try multiple patterns
        const jobCards = [
            ...Array.from($('.job_seen_beacon')),
            ...Array.from($('.resultContent')),
            ...Array.from($('div[data-jk]')),
        ];

        const uniqueJobs = new Set<string>();

        jobCards.forEach((elem) => {
            try {
                const $elem = $(elem);

                // Extract job key (unique identifier)
                const jobKey = $elem.attr('data-jk') ||
                              $elem.closest('[data-jk]').attr('data-jk') ||
                              $elem.find('[data-jk]').attr('data-jk');

                if (!jobKey || uniqueJobs.has(jobKey)) {
                    return; // Skip duplicates
                }

                // Extract job details using multiple selector strategies
                const title = this.extractText($, $elem, [
                    'h2.jobTitle span[title]',
                    '.jobTitle span',
                    'h2 span',
                    '.jobTitle'
                ]);

                const company = this.extractText($, $elem, [
                    'span[data-testid="company-name"]',
                    '.companyName',
                    'span.companyName',
                    '[data-testid="company-name"]'
                ]);

                const location = this.extractText($, $elem, [
                    'div[data-testid="text-location"]',
                    '.companyLocation',
                    'div.companyLocation',
                    '[data-testid="text-location"]'
                ]);

                const snippet = this.extractText($, $elem, [
                    'div.job-snippet',
                    '.job-snippet ul',
                    'div[data-testid="job-snippet"]',
                    'div.jobCardShelfContainer'
                ]);

                if (!title || !company || !jobKey) {
                    return; // Skip incomplete jobs
                }

                uniqueJobs.add(jobKey);

                jobs.push({
                    title: this.cleanText(title),
                    company: this.cleanText(company),
                    location: this.cleanText(location) || 'Not specified',
                    description: this.cleanText(snippet) || `${title} position at ${company}. Apply on Indeed for full details.`,
                    url: `${this.baseUrl}/viewjob?jk=${jobKey}`,
                    source: 'indeed',
                    externalId: jobKey,
                });
            } catch (error) {
                this.logger.warn('Error parsing job card:', error.message);
            }
        });

        return jobs;
    }

    /**
     * Extract text using multiple selector strategies
     */
    private extractText($: cheerio.CheerioAPI, $elem: cheerio.Cheerio<any>, selectors: string[]): string {
        for (const selector of selectors) {
            const text = $elem.find(selector).first().text().trim();
            if (text) return text;
        }
        return '';
    }

    /**
     * Clean extracted text
     */
    private cleanText(text: string): string {
        return text
            .replace(/\s+/g, ' ')
            .replace(/\n+/g, ' ')
            .trim();
    }

    /**
     * Delay helper for rate limiting
     */
    private delay(ms: number): Promise<void> {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Scrape multiple job categories in parallel
     */
    async scrapeMultipleCategories(): Promise<number> {
        this.logger.log('Starting multi-category Indeed scraping...');

        const categories = [
            { query: 'software engineer', location: 'Remote' },
            { query: 'frontend developer', location: 'San Francisco, CA' },
            { query: 'backend engineer', location: 'New York, NY' },
            { query: 'full stack developer', location: 'Remote' },
            { query: 'data scientist', location: 'Remote' },
            { query: 'machine learning engineer', location: 'San Francisco, CA' },
        ];

        let totalJobs = 0;

        // Scrape sequentially to avoid rate limiting
        for (const category of categories) {
            try {
                const count = await this.scrapeIndeedJobs(category.query, category.location, 2);
                totalJobs += count;

                // Delay between categories
                await this.delay(3000);
            } catch (error) {
                this.logger.error(`Failed to scrape category ${category.query}:`, error.message);
            }
        }

        this.logger.log(`Multi-category scraping completed: ${totalJobs} total jobs`);
        return totalJobs;
    }
}
