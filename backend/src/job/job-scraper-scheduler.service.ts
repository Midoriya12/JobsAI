import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { IndeedPuppeteerScraperService } from './indeed-puppeteer-scraper.service';
import { IndeedScraperService } from './indeed-scraper.service';
import { AshbyScraperService } from './ashby-scraper.service';
import { PrismaService } from '../prisma/prisma.service';
import { AtsJobCrawlerService } from './ats-job-crawler.service';

@Injectable()
export class JobScraperSchedulerService {
  private readonly logger = new Logger(JobScraperSchedulerService.name);
  private isRunning = false;

  constructor(
    private readonly indeedScraperService: IndeedPuppeteerScraperService,
    private readonly indeedHtmlScraper: IndeedScraperService,
    private readonly ashbyScraper: AshbyScraperService,
    private readonly prisma: PrismaService,
    private readonly atsCrawler: AtsJobCrawlerService,
  ) {}

  /**
   * Scheduled job that runs every 6 hours
   * Scrapes Indeed for multiple job categories automatically
   */
  @Cron('0 */6 * * *', {
    name: 'scrape-indeed-jobs',
    timeZone: 'America/New_York',
  })
  async scheduledIndeedScraping() {
    if (this.isRunning) {
      this.logger.warn('Scraping already in progress, skipping this run');
      return;
    }

    this.isRunning = true;
    const startTime = Date.now();

    this.logger.log(
      'Starting scheduled Indeed job scraping (HTML + Puppeteer)...',
    );

    try {
      const htmlCount = await this.indeedHtmlScraper.scrapeMultipleCategories();
      const puppeteerCount =
        await this.indeedScraperService.scrapeMultipleCategories();
      const ashbyCount = await this.ashbyScraper.scrapeCompanies();
      const atsCounts = await this.atsCrawler.crawlActiveCompanies();
      const totalJobs =
        htmlCount + puppeteerCount + ashbyCount + (atsCounts?.total || 0);

      const duration = ((Date.now() - startTime) / 1000 / 60).toFixed(2);
      this.logger.log(
        `Scheduled scraping completed: ${totalJobs} jobs scraped in ${duration} minutes (html=${htmlCount}, headless=${puppeteerCount}, ashby=${ashbyCount}, ats=${atsCounts?.total || 0})`,
      );

      await this.logScrapingStats({
        source: 'indeed',
        jobsScraped: totalJobs,
        durationMinutes: parseFloat(duration),
        success: true,
      });
      return {
        htmlCount,
        puppeteerCount,
        ashbyCount,
        atsCount: atsCounts?.total || 0,
        perAts: atsCounts?.perAts,
        totalJobs,
        durationMinutes: parseFloat(duration),
      };
    } catch (error: any) {
      const duration = ((Date.now() - startTime) / 1000 / 60).toFixed(2);
      this.logger.error(
        `Scheduled scraping failed after ${duration} minutes:`,
        error,
      );

      await this.logScrapingStats({
        source: 'indeed',
        jobsScraped: 0,
        durationMinutes: parseFloat(duration),
        success: false,
        errorMessage: error?.message,
      });
      return {
        htmlCount: 0,
        puppeteerCount: 0,
        atsCount: 0,
        perAts: {},
        totalJobs: 0,
        durationMinutes: parseFloat(duration),
        error: error?.message,
      };
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Run at startup to get initial job data
   */
  async onModuleInit() {
    const jobCount = await this.prisma.job.count();

    if (jobCount === 0) {
      this.logger.log('No jobs found in database. Running initial scraping...');
      await this.scheduledIndeedScraping();
    } else {
      this.logger.log(
        `Database has ${jobCount} jobs. Scheduled scraping will run every 6 hours.`,
      );
    }
  }

  /**
   * Manual trigger for testing
   */
  async triggerManualScraping() {
    this.logger.log('Manual scraping triggered');
    return await this.scheduledIndeedScraping();
  }

  /**
   * Log scraping statistics to database for monitoring
   */
  private async logScrapingStats(stats: {
    source: string;
    jobsScraped: number;
    durationMinutes: number;
    success: boolean;
    errorMessage?: string;
  }) {
    try {
      this.logger.log(`Scraping stats: ${JSON.stringify(stats)}`);
      // TODO: Persist stats in scraping_logs table
    } catch (error) {
      this.logger.error('Failed to log scraping stats:', error);
    }
  }

  /**
   * Get current scraping status
   */
  getScrapingStatus() {
    return {
      isRunning: this.isRunning,
      nextRun: 'Every 6 hours (0 */6 * * *)',
    };
  }
}
