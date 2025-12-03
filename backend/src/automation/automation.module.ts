import { Module } from '@nestjs/common';
import { AutomationService } from './automation.service';
import { PuppeteerService } from './puppeteer.service';
import { AIAgentService } from './ai-agent.service';
import { FormInspectorService } from './form-inspector.service';
import { ApplicationOrchestratorService } from './application-orchestrator.service';
import { PrismaModule } from '../prisma/prisma.module';
import { OpenAIModule } from '../openai/openai.module';
import { AtsDetectorService } from '../job/ats-detector.service';
import { OrchestratorAgentService } from './orchestrator-agent.service';

@Module({
  imports: [PrismaModule, OpenAIModule],
  providers: [
    AutomationService,
    PuppeteerService,
    AIAgentService,
    FormInspectorService,
    ApplicationOrchestratorService,
    AtsDetectorService,
    OrchestratorAgentService,
  ],
  exports: [
    AutomationService,
    PuppeteerService,
    AIAgentService,
    FormInspectorService,
    ApplicationOrchestratorService,
    OrchestratorAgentService,
  ],
})
export class AutomationModule {}
