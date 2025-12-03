import { Injectable, Logger } from '@nestjs/common';
import { GreenhouseScraperService } from './greenhouse-scraper.service';
import { LeverScraperService } from './lever-scraper.service';
import { AshbyScraperService } from './ashby-scraper.service';
import { DiscoveryAgentService } from './discovery-agent.service';
import { PatternCacheService } from './pattern-cache.service';

@Injectable()
export class UniversalScraperService {
  private readonly logger = new Logger(UniversalScraperService.name);

  constructor(
    private greenhouse: GreenhouseScraperService,
    private lever: LeverScraperService,
    private ashby: AshbyScraperService,
    private discovery: DiscoveryAgentService,
    private patterns: PatternCacheService,
  ) {}

  /**
   * Simple orchestrator: run known board scrapers, then return a summary.
   * Placeholder for AI-driven scraping; pattern cache is wired for future use.
   */
  async scrapeAll(): Promise<{
    greenhouse: number;
    lever: number;
    ashby: number;
  }> {
    const greenhouseCount = await this.greenhouse.scrapeBoards();
    const leverCount = await this.lever.scrapeCompanies();
    const ashbyCount = await this.ashby.scrapeCompanies();

    this.logger.log(
      `Universal scrape complete. Greenhouse=${greenhouseCount}, Lever=${leverCount}, Ashby=${ashbyCount}`,
    );

    return {
      greenhouse: greenhouseCount,
      lever: leverCount,
      ashby: ashbyCount,
    };
  }

  /**
   * Stub for future AI-based discovery + pattern scraping.
   */
  async scrapeCompanyByDiscovery(name: string) {
    const careerUrl = await this.discovery.findCareerPage(name);
    if (!careerUrl) {
      this.logger.warn(`No career page found for ${name}`);
      return 0;
    }

    // For now, just log and return. Later we can call AI/pattern-based scraping here.
    this.logger.log(`(stub) Would scrape ${name} at ${careerUrl}`);
    await this.patterns.invalidate(name); // ensure future refreshes
    return 0;
  }
}
