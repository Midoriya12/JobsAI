import { Module } from '@nestjs/common';
import { AutomationService } from './automation.service';
import { PuppeteerService } from './puppeteer.service';
import { AIAgentService } from './ai-agent.service';
import { IntelligentPuppeteerService } from './intelligent-puppeteer.service';
import { PrismaModule } from '../prisma/prisma.module';
import { OpenAIModule } from '../openai/openai.module';

@Module({
  imports: [PrismaModule, OpenAIModule],
  providers: [
    AutomationService,
    PuppeteerService,
    AIAgentService,
    IntelligentPuppeteerService,
  ],
  exports: [AutomationService, AIAgentService, IntelligentPuppeteerService],
})
export class AutomationModule {}
