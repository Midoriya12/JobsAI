import { Controller, Post, Body, Query, Get } from '@nestjs/common';
import { ScraperService } from './scraper.service';
import { IndeedScraperService } from './indeed-scraper.service';
import { IndeedPuppeteerScraperService } from './indeed-puppeteer-scraper.service';
import { JobScraperSchedulerService } from './job-scraper-scheduler.service';
import { UniversalScraperService } from './universal-scraper.service';
import { CompanyService } from './company.service';
import type { UpsertCompanyDto } from './company.service';
import { AtsJobCrawlerService } from './ats-job-crawler.service';

// Controller for managing job scraping operations
@Controller('scraper')
export class ScraperController {
  constructor(
    private readonly scraperService: ScraperService,
    private readonly indeedScraperService: IndeedScraperService,
    private readonly indeedPuppeteerScraperService: IndeedPuppeteerScraperService,
    private readonly schedulerService: JobScraperSchedulerService,
    private readonly universalScraper: UniversalScraperService,
    private readonly companyService: CompanyService,
    private readonly atsCrawler: AtsJobCrawlerService,
  ) {}

  @Post('seed')
  async seedJobs() {
    const count = await this.scraperService.seedSampleJobs();
    return { message: `Seeded ${count} sample jobs` };
  }

  @Post('scrape/yc')
  async scrapeYC() {
    const count = await this.scraperService.scrapeYCombinatorJobs();
    return { message: `Scraped ${count} jobs from Y Combinator` };
  }

  @Post('scrape/indeed')
  async scrapeIndeed(
    @Query('query') query?: string,
    @Query('location') location?: string,
    @Query('pages') pages?: string,
  ) {
    const count = await this.indeedScraperService.scrapeIndeedJobs(
      query || 'software engineer',
      location || 'Remote',
      pages ? parseInt(pages) : 5,
    );
    return {
      message: `Scraped ${count} jobs from Indeed (basic scraper - may be blocked)`,
      query: query || 'software engineer',
      location: location || 'Remote',
      pages: pages ? parseInt(pages) : 5,
    };
  }

  @Post('scrape/indeed/puppeteer')
  async scrapeIndeedPuppeteer(
    @Query('query') query?: string,
    @Query('location') location?: string,
    @Query('pages') pages?: string,
  ) {
    const count = await this.indeedPuppeteerScraperService.scrapeIndeedJobs(
      query || 'software engineer',
      location || 'Remote',
      pages ? parseInt(pages) : 3,
    );
    return {
      message: `Scraped ${count} jobs from Indeed using Puppeteer`,
      query: query || 'software engineer',
      location: location || 'Remote',
      pages: pages ? parseInt(pages) : 3,
    };
  }

  @Post('scrape/indeed/all')
  async scrapeIndeedMultiple() {
    const count = await this.indeedScraperService.scrapeMultipleCategories();
    return {
      message: `Scraped ${count} total jobs from Indeed across multiple categories`,
    };
  }

  @Post('scrape/indeed/puppeteer/all')
  async scrapeIndeedPuppeteerMultiple() {
    const count =
      await this.indeedPuppeteerScraperService.scrapeMultipleCategories();
    return {
      message: `Scraped ${count} total jobs from Indeed using Puppeteer across multiple categories`,
    };
  }

  @Post('scrape/universal')
  async scrapeUniversal() {
    const result = await this.universalScraper.scrapeAll();
    return { message: 'Universal scrape complete', ...result };
  }

  @Post('scrape/ats')
  async scrapeAtsCompanies() {
    const result = await this.atsCrawler.crawlActiveCompanies();
    return { message: 'ATS scrape complete', ...result };
  }

  @Get('companies/recommended')
  getRecommendedCompanies() {
    return this.companyService.getRecommendedCompanies();
  }

  @Post('companies/apply-defaults')
  async applyDefaultMappings() {
    const result = await this.companyService.applyRecommendedMappings();
    return { message: 'Applied recommended ATS mappings', ...result };
  }

  @Post('schedule/trigger')
  async triggerScheduledScraping() {
    await this.schedulerService.triggerManualScraping();
    return { message: 'Manual scraping triggered. Check logs for progress.' };
  }

  @Get('schedule/status')
  async getScheduleStatus() {
    return this.schedulerService.getScrapingStatus();
  }

  // Seed or update a company entry with ATS metadata (careers_url + ats_type)
  @Post('company')
  async upsertCompany(@Body() body: UpsertCompanyDto) {
    const company = await this.companyService.upsertCompany(body);
    return { message: 'Company saved', company };
  }

  @Get('companies')
  async listCompanies() {
    return this.companyService.listCompanies();
  }
}
