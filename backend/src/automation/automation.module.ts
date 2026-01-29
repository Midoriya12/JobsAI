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
import { DomainFieldMappingService } from './domain-field-mapping.service';

/**
 * Automation Module
 *
 * Provides services for the "last-mile human" autofill system:
 *
 * - PuppeteerService: Headless browser for form INSPECTION only (not filling)
 * - FormInspectorService: Extracts form schema from job application pages
 * - ApplicationOrchestratorService: Prepares field values using LLM + heuristics
 * - OrchestratorAgentService: Coordinates the draft preparation pipeline
 * - DomainFieldMappingService: "Learn on first contact" selector storage
 * - AtsDetectorService: Detects which ATS platform a job uses
 * - AIAgentService: LLM integration for form analysis and answer generation
 *
 * The actual form filling happens in the browser extension (client-side).
 */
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
    DomainFieldMappingService,
  ],
  exports: [
    AutomationService,
    PuppeteerService,
    AIAgentService,
    FormInspectorService,
    ApplicationOrchestratorService,
    OrchestratorAgentService,
    DomainFieldMappingService,
    AtsDetectorService,
  ],
})
export class AutomationModule {}
