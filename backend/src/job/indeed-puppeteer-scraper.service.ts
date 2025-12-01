import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import type { Browser, Page } from 'puppeteer';

// Add stealth plugin to avoid detection
puppeteer.use(StealthPlugin());

@Injectable()
export class IndeedPuppeteerScraperService {
    private readonly logger = new Logger(IndeedPuppeteerScraperService.name);
    private readonly baseUrl = 'https://www.indeed.com';
    private browser: Browser | null = null;

    constructor(private prisma: PrismaService) { }

    /**
     * Initialize headless browser
     */
    private async initBrowser(): Promise<Browser> {
        if (!this.browser || !this.browser.isConnected()) {
            this.logger.log('Initializing Puppeteer browser with stealth mode...');
            const proxyServer = process.env.PROXY_SERVER;
            this.browser = await puppeteer.launch({
                headless: true,
                args: [
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-blink-features=AutomationControlled',
                    '--disable-features=IsolateOrigins,site-per-process',
                    ...(proxyServer ? [`--proxy-server=${proxyServer}`] : []),
                ],
            });
        }
        return this.browser;
    }

    /**
     * Scrape jobs from Indeed using Puppeteer
     */
    async scrapeIndeedJobs(
        query: string = 'software engineer',
        location: string = 'Remote',
        pages: number = 3
    ): Promise<number> {
        this.logger.log(`Starting Puppeteer-based Indeed scraping for "${query}" in "${location}"...`);
        let totalJobsScraped = 0;

        try {
            const browser = await this.initBrowser();
            const page = await browser.newPage();

            // Set realistic viewport and user agent
            await page.setViewport({ width: 1920, height: 1080 });
            await page.setUserAgent(
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            );

            for (let pageNum = 0; pageNum < pages; pageNum++) {
                const start = pageNum * 10;
                const searchUrl = `${this.baseUrl}/jobs?q=${encodeURIComponent(query)}&l=${encodeURIComponent(location)}&start=${start}`;

                this.logger.log(`Scraping page ${pageNum + 1}/${pages}: ${searchUrl}`);

                try {
                    // Navigate to search results
                    await page.goto(searchUrl, {
                        waitUntil: 'networkidle2',
                        timeout: 30000,
                    });

                    // Wait for job cards to load
                    await page.waitForSelector('.job_seen_beacon, .resultContent, div[data-jk]', {
                        timeout: 10000,
                    }).catch(() => {
                        this.logger.warn('Job cards selector not found');
                    });

                    // Extract job data
                    const jobs = await page.evaluate(() => {
                        const jobCards = document.querySelectorAll('.job_seen_beacon, .resultContent, div[data-jk]');
                        const extractedJobs: any[] = [];

                        jobCards.forEach((card) => {
                            try {
                                const jobKey =
                                    card.getAttribute('data-jk') ||
                                    card.closest('[data-jk]')?.getAttribute('data-jk');

                                if (!jobKey) return;

                                // Try multiple selectors for each field
                                const titleEl =
                                    card.querySelector('h2.jobTitle span[title]') ||
                                    card.querySelector('.jobTitle span') ||
                                    card.querySelector('h2 span');

                                const companyEl =
                                    card.querySelector('span[data-testid="company-name"]') ||
                                    card.querySelector('.companyName');

                                const locationEl =
                                    card.querySelector('div[data-testid="text-location"]') ||
                                    card.querySelector('.companyLocation');

                                const snippetEl =
                                    card.querySelector('.job-snippet') ||
                                    card.querySelector('div[data-testid="job-snippet"]');

                                const title = titleEl?.textContent?.trim();
                                const company = companyEl?.textContent?.trim();
                                const location = locationEl?.textContent?.trim();
                                const snippet = snippetEl?.textContent?.trim();

                                if (title && company && jobKey) {
                                    extractedJobs.push({
                                        title,
                                        company,
                                        location: location || 'Not specified',
                                        description: snippet || `${title} position at ${company}. View on Indeed for full details.`,
                                        url: `https://www.indeed.com/viewjob?jk=${jobKey}`,
                                        jobKey,
                                    });
                                }
                            } catch (e) {
                                // Skip problematic job cards
                            }
                        });

                        return extractedJobs;
                    });

                    this.logger.log(`Page ${pageNum + 1}: Found ${jobs.length} jobs`);

                    // Save jobs to database
                    for (const job of jobs) {
                        try {
                            await this.prisma.job.upsert({
                                where: {
                                    source_externalId: {
                                        source: 'indeed',
                                        externalId: job.jobKey,
                                    },
                                },
                                update: {
                                    title: job.title,
                                    company: job.company,
                                    location: job.location,
                                    description: job.description,
                                    url: job.url,
                                },
                                create: {
                                    title: job.title,
                                    company: job.company,
                                    location: job.location,
                                    description: job.description,
                                    url: job.url,
                                    source: 'indeed',
                                    externalId: job.jobKey,
                                },
                            });
                            totalJobsScraped++;
                        } catch (error) {
                            this.logger.warn(`Failed to save job ${job.jobKey}:`, error.message);
                        }
                    }

                    // Random delay between pages to avoid rate limiting
                    if (pageNum < pages - 1) {
                        const delay = 3000 + Math.random() * 3000; // 3-6 seconds
                        this.logger.log(`Waiting ${Math.round(delay / 1000)}s before next page...`);
                        await new Promise(resolve => setTimeout(resolve, delay));
                    }
                } catch (error) {
                    this.logger.error(`Error scraping page ${pageNum + 1}:`, error.message);
                }
            }

            await page.close();
            this.logger.log(`Indeed scraping completed: ${totalJobsScraped} jobs scraped`);
            return totalJobsScraped;
        } catch (error) {
            this.logger.error('Error in Indeed Puppeteer scraping:', error);
            throw error;
        }
    }

    /**
     * Scrape multiple job categories
     */
    async scrapeMultipleCategories(): Promise<number> {
        this.logger.log('Starting multi-category Indeed Puppeteer scraping...');

        const categories = [
            { query: 'software engineer', location: 'Remote' },
            { query: 'frontend developer', location: 'San Francisco, CA' },
            { query: 'backend engineer', location: 'New York, NY' },
            { query: 'full stack developer', location: 'Remote' },
            { query: 'data scientist', location: 'Remote' },
        ];

        let totalJobs = 0;

        for (const category of categories) {
            try {
                const count = await this.scrapeIndeedJobs(category.query, category.location, 2);
                totalJobs += count;

                // Delay between categories
                const delay = 5000 + Math.random() * 5000; // 5-10 seconds
                this.logger.log(`Waiting ${Math.round(delay / 1000)}s before next category...`);
                await new Promise(resolve => setTimeout(resolve, delay));
            } catch (error) {
                this.logger.error(`Failed to scrape category ${category.query}:`, error.message);
            }
        }

        this.logger.log(`Multi-category scraping completed: ${totalJobs} total jobs`);
        return totalJobs;
    }

    /**
     * Clean up browser instance
     */
    async onModuleDestroy() {
        if (this.browser) {
            await this.browser.close();
            this.logger.log('Browser closed');
        }
    }
}
