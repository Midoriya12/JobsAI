import { NestFactory } from '@nestjs/core';
import { AppModule } from './src/app.module';
import { AtsJobCrawlerService } from './src/job/ats-job-crawler.service';

(async () => {
  console.log('Starting crawl at', new Date().toISOString());
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['log','error','warn'] });
  const crawler = app.get(AtsJobCrawlerService);
  const result = await crawler.crawlActiveCompanies();
  console.log('Crawl completed at', new Date().toISOString());
  console.log(JSON.stringify(result, null, 2));
  await app.close();
})();
