import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AshbyScraperService } from './ashby-scraper.service';
import { PrismaService } from '../prisma/prisma.service';
import { AtsJobCrawlerService } from './ats-job-crawler.service';
import { ScraperService } from './scraper.service';

@Injectable()
export class JobScraperSchedulerService {
  private readonly logger = new Logger(JobScraperSchedulerService.name);
  private isRunning = false;

  constructor(
    private readonly ashbyScraper: AshbyScraperService,
    private readonly prisma: PrismaService,
    private readonly atsCrawler: AtsJobCrawlerService,
    private readonly scraperService: ScraperService,
  ) {}

  /**
   * Scheduled job that runs every 6 hours
   * Scrapes jobs from ATS platforms (Greenhouse, Lever, Workday, Ashby)
   * Indeed scraping is disabled due to blocking issues
   */
  @Cron('0 */6 * * *', {
    name: 'scrape-ats-jobs',
    timeZone: 'America/New_York',
  })
  async scheduledAtsScraping() {
    if (this.isRunning) {
      this.logger.warn('Scraping already in progress, skipping this run');
      return;
    }

    this.isRunning = true;
    const startTime = Date.now();

    this.logger.log('Starting scheduled ATS job scraping (Greenhouse, Lever, Workday, Ashby)...');

    try {
      // Scrape from ATS platforms only (Indeed is disabled due to 403 blocking)
      const ashbyCount = await this.ashbyScraper.scrapeCompanies();
      const atsCounts = await this.atsCrawler.crawlActiveCompanies();
      const totalJobs = ashbyCount + (atsCounts?.total || 0);

      const duration = ((Date.now() - startTime) / 1000 / 60).toFixed(2);
      this.logger.log(
        `Scheduled ATS scraping completed: ${totalJobs} jobs scraped in ${duration} minutes (ashby=${ashbyCount}, ats=${atsCounts?.total || 0})`,
      );

      await this.logScrapingStats({
        source: 'ats',
        jobsScraped: totalJobs,
        durationMinutes: parseFloat(duration),
        success: true,
      });
      return {
        ashbyCount,
        atsCount: atsCounts?.total || 0,
        perAts: atsCounts?.perAts,
        totalJobs,
        durationMinutes: parseFloat(duration),
      };
    } catch (error: any) {
      const duration = ((Date.now() - startTime) / 1000 / 60).toFixed(2);
      this.logger.error(
        `Scheduled ATS scraping failed after ${duration} minutes:`,
        error,
      );

      await this.logScrapingStats({
        source: 'ats',
        jobsScraped: 0,
        durationMinutes: parseFloat(duration),
        success: false,
        errorMessage: error?.message,
      });
      return {
        ashbyCount: 0,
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
   * Run at startup - seed sample jobs if database is empty
   * Does NOT auto-scrape to avoid slow startup times
   */
  async onModuleInit() {
    const jobCount = await this.prisma.job.count();

    if (jobCount === 0) {
      this.logger.log('No jobs found in database. Seeding sample jobs for testing...');
      try {
        const seedCount = await this.scraperService.seedSampleJobs();
        this.logger.log(`Seeded ${seedCount} sample jobs. Use POST /scraper/scrape/ats to fetch more from ATS platforms.`);
      } catch (error) {
        this.logger.error('Failed to seed sample jobs:', error);
      }
    } else {
      this.logger.log(
        `Database has ${jobCount} jobs. Scheduled ATS scraping will run every 6 hours.`,
      );
    }
  }

  /**
   * Manual trigger for ATS scraping
   */
  async triggerManualScraping() {
    this.logger.log('Manual ATS scraping triggered');
    return await this.scheduledAtsScraping();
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
