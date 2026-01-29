import { Injectable, Logger } from '@nestjs/common';
import { Page } from 'puppeteer';
import { AIAgentService } from './ai-agent.service';
import {
  PuppeteerService,
  ApplicationData,
  ApplicationResult,
} from './puppeteer.service';

/**
 * ==================================================================================
 * @deprecated ENTIRE SERVICE IS DEPRECATED
 * ==================================================================================
 *
 * This service previously attempted to fill and submit job application forms from
 * the backend using a headless browser. This approach is fundamentally flawed because:
 *
 * 1. Session mismatch: Backend browser session ≠ user's browser session
 * 2. CSRF tokens: Backend cannot access user's CSRF tokens
 * 3. Captcha: Cannot bypass captcha from headless browser
 * 4. Cookie sync: Cannot reliably transfer cookies between headless and real browser
 *
 * The correct architecture is:
 * - Backend: Inspect forms + prepare drafts (form_schema + field_values)
 * - Browser Extension: Fill forms in user's actual browser session
 * - User: Review, attach resume, solve captcha, submit
 *
 * USE INSTEAD:
 * - OrchestratorAgentService.prepareDraft() - Prepares application drafts
 * - Browser Extension (/extension/) - Fills forms client-side
 *
 * This service is kept only for backward compatibility with module imports.
 * All methods throw deprecation errors immediately.
 * ==================================================================================
 */

@Injectable()
export class IntelligentPuppeteerService {
  private readonly logger = new Logger(IntelligentPuppeteerService.name);

  constructor(
    private readonly aiAgent: AIAgentService,
    private readonly puppeteerService: PuppeteerService,
  ) {
    this.logger.warn(
      'IntelligentPuppeteerService is DEPRECATED. Use OrchestratorAgentService instead.',
    );
  }

  /**
   * @deprecated Backend form submission is disabled. Use client-side autofill instead.
   * @throws Error Always throws - this method should not be called.
   */
  async submitApplicationIntelligently(
    _page: Page,
    _data: ApplicationData,
  ): Promise<ApplicationResult> {
    throw new Error(
      'DEPRECATED: Backend form submission is disabled. ' +
        'The JobsAI system now uses client-side autofill via browser extension. ' +
        "Use OrchestratorAgentService.prepareDraft() to prepare drafts, then " +
        "use the browser extension to fill forms in the user's browser.",
    );
  }
}
