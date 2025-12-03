import { Module } from '@nestjs/common';
import { JobService } from './job.service';
import { JobController } from './job.controller';
import { ScraperService } from './scraper.service';
import { IndeedScraperService } from './indeed-scraper.service';
import { LeverScraperService } from './lever-scraper.service';
import { GreenhouseScraperService } from './greenhouse-scraper.service';
import { AshbyScraperService } from './ashby-scraper.service';
import { IndeedPuppeteerScraperService } from './indeed-puppeteer-scraper.service';
import { JobScraperSchedulerService } from './job-scraper-scheduler.service';
import { ScraperController } from './scraper.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AutomationModule } from '../automation/automation.module';
import { OpenAIModule } from '../openai/openai.module';
import { PatternCacheService } from './pattern-cache.service';
import { DiscoveryAgentService } from './discovery-agent.service';
import { UniversalScraperService } from './universal-scraper.service';
import { CompanyService } from './company.service';
import { AtsDetectorService } from './ats-detector.service';
import { WorkdayScraperService } from './workday-scraper.service';
import { AtsJobCrawlerService } from './ats-job-crawler.service';

@Module({
  imports: [PrismaModule, AutomationModule, OpenAIModule],
  providers: [
    JobService,
    ScraperService,
    IndeedScraperService,
    LeverScraperService,
    GreenhouseScraperService,
    AshbyScraperService,
    WorkdayScraperService,
    IndeedPuppeteerScraperService,
    JobScraperSchedulerService, // Scheduled scraping service
    PatternCacheService,
    DiscoveryAgentService,
    UniversalScraperService,
    CompanyService,
    AtsDetectorService,
    AtsJobCrawlerService,
  ],
  controllers: [JobController, ScraperController],
})
export class JobModule {}
