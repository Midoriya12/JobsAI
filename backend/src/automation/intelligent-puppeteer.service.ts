import { Injectable, Logger } from '@nestjs/common';
import { Page, Browser, Frame } from 'puppeteer';
import { AIAgentService, FormAnalysis, FormField } from './ai-agent.service';
import {
  PuppeteerService,
  ApplicationData,
  ApplicationResult,
} from './puppeteer.service';
import * as path from 'path';
import * as fs from 'fs';

@Injectable()
export class IntelligentPuppeteerService {
  private readonly logger = new Logger(IntelligentPuppeteerService.name);

  constructor(
    private aiAgent: AIAgentService,
    private puppeteerService: PuppeteerService,
  ) {}

  /**
   * @deprecated This service previously attempted full backend submissions. The product now
   * follows a draft-only backend and client-side autofill flow, so this class is no longer wired
   * into the Nest module graph and should not be used for new work.
   */

  /**
   * Submit application using AI-powered intelligent form filling
   * This is the main entry point that replaces the old submitApplication
   */
  async submitApplicationIntelligently(
    page: Page,
    data: ApplicationData,
  ): Promise<ApplicationResult> {
    this.logger.log(`Starting intelligent application for ${data.url}`);

    const startTime = Date.now();
    const screenshots: Array<{
      label: string;
      url: string;
      timestamp: number;
    }> = [];
    const agentLogs: Array<{
      timestamp: number;
      level: string;
      message: string;
    }> = [];
    const filledFields: Array<{
      fieldLabel: string;
      fieldType: string;
      filledValue: string;
    }> = [];
    const manualActionUrl = page.url();

    const log = (level: string, message: string) => {
      this.logger.log(message);
      agentLogs.push({ timestamp: Date.now(), level, message });
    };

    try {
      // Try to open the real application form (some pages have a landing view first)
      await this.openApplicationForm(page, log);

      // Wait for page to load
      await this.waitForPageReady(page);
      await this.randomDelay(2000, 4000);

      // Take initial screenshot
      log('info', 'Taking initial screenshot');
      const initialScreenshot = await this.takeScreenshot(page, 'initial-page');
      if (initialScreenshot) {
        screenshots.push({
          label: 'Initial Page',
          url: initialScreenshot,
          timestamp: Date.now(),
        });
      }

      // Use AI to analyze the form (with fallback)
      log('info', 'Analyzing form with AI...');
      let formAnalysis: FormAnalysis | null = null;
      try {
        formAnalysis = await this.aiAgent.analyzeForm(page);
        // If no fields were detected, try one more time after small scroll / retry to avoid blank reads
        if (formAnalysis.fields.length === 0) {
          log(
            'warn',
            'AI detected 0 fields, retrying form analysis after scroll',
          );
          await page.evaluate(() =>
            window.scrollTo({ top: 0, behavior: 'auto' }),
          );
          await this.randomDelay(1000, 2000);
          formAnalysis = await this.aiAgent.analyzeForm(page);
        }
      } catch (err: any) {
        log(
          'error',
          `AI analysis failed: ${err?.message || err}. Halting to avoid bad submission.`,
        );
        return {
          success: false,
          error: `AI form analysis failed: ${err?.message || err}`,
          manualActionUrl,
          formAnalysis: null,
          aiStrategy: null,
          screenshots,
          agentLogs,
          filledFields,
          processingTime: Date.now() - startTime,
        };
      }

      log(
        'info',
        `AI detected: ${formAnalysis.fields.length} fields, platform: ${formAnalysis.platform || 'unknown'}`,
      );

      // Generate application strategy
      log('info', 'Generating application strategy...');
      const strategy = await this.aiAgent.generateApplicationStrategy(
        formAnalysis,
        {
          userName: data.user.name,
          userEmail: data.user.email,
          hasResume: !!data.user.resumeUrl,
          coverLetter: data.coverLetter,
          userProfile: data.user,
        },
      );

      log(
        'info',
        `Strategy: ${strategy.approach}, estimated success: ${strategy.estimatedSuccess}%`,
      );

      if (strategy.warnings.length > 0) {
        log('warn', `Warnings: ${strategy.warnings.join(', ')}`);
      }

      // Check for CAPTCHA
      if (formAnalysis.requiresCaptcha) {
        log('warn', 'CAPTCHA detected - cannot proceed');
        return {
          success: false,
          error: 'CAPTCHA required - manual intervention needed',
          ats: formAnalysis.platform,
          manualActionUrl,
          formAnalysis,
          aiStrategy: strategy,
          screenshots,
          agentLogs,
          filledFields: [],
          processingTime: Date.now() - startTime,
        };
      }

      // Handle multi-step forms
      if (formAnalysis.isMultiStep) {
        return await this.handleMultiStepForm(page, data, formAnalysis);
      }

      // Fill all form fields intelligently
      log('info', 'Filling form fields...');
      const fillResult = await this.fillFormIntelligently(
        page,
        formAnalysis,
        data,
        filledFields,
        log,
      );

      if (!fillResult.success) {
        return {
          success: false,
          error: fillResult.error,
          ats: formAnalysis.platform,
          manualActionUrl,
          formAnalysis,
          aiStrategy: strategy,
          screenshots,
          agentLogs,
          filledFields,
          processingTime: Date.now() - startTime,
        };
      }

      // Take screenshot before submission
      log('info', 'Taking screenshot before submission');
      const beforeSubmitScreenshot = await this.takeScreenshot(
        page,
        'before-submit',
      );
      if (beforeSubmitScreenshot) {
        screenshots.push({
          label: 'Before Submit',
          url: beforeSubmitScreenshot,
          timestamp: Date.now(),
        });
      }

      // Submit the form
      log('info', 'Submitting application...');
      const submitResult = await this.submitForm(page, formAnalysis);

      if (submitResult.success) {
        // Wait for confirmation
        await this.randomDelay(3000, 5000);
        log('info', 'Taking confirmation screenshot');
        const confirmationScreenshot = await this.takeScreenshot(
          page,
          'confirmation',
        );
        if (confirmationScreenshot) {
          screenshots.push({
            label: 'Confirmation',
            url: confirmationScreenshot,
            timestamp: Date.now(),
          });
        }

        log('success', 'Application submitted successfully!');

        return {
          success: true,
          ats: formAnalysis.platform,
          screenshotPath: confirmationScreenshot || undefined,
          formAnalysis,
          aiStrategy: strategy,
          screenshots,
          agentLogs,
          filledFields,
          processingTime: Date.now() - startTime,
        };
      } else {
        // Error occurred - use AI to analyze
        log('error', `Submission failed: ${submitResult.error}`);
        const errorScreenshot = await page.screenshot({ encoding: 'base64' });
        const errorAnalysis = await this.aiAgent.analyzeError(
          errorScreenshot,
          submitResult.error || 'Unknown error',
          page,
        );

        log(
          'info',
          `Error analysis: ${errorAnalysis.errorType}, can recover: ${errorAnalysis.canRecover}`,
        );

        // Try to recover if possible
        if (
          errorAnalysis.canRecover &&
          errorAnalysis.suggestedActions.length > 0
        ) {
          log('info', 'Attempting error recovery...');
          const recoveryResult = await this.attemptRecovery(
            page,
            errorAnalysis.suggestedActions,
            formAnalysis,
          );

          if (recoveryResult.success) {
            const recoveryScreenshot = await this.takeScreenshot(
              page,
              'recovery-success',
            );
            if (recoveryScreenshot) {
              screenshots.push({
                label: 'Recovery Success',
                url: recoveryScreenshot,
                timestamp: Date.now(),
              });
            }
            log('success', 'Recovered from error successfully!');
            return {
              success: true,
              ats: formAnalysis.platform,
              screenshotPath: recoveryScreenshot || undefined,
              formAnalysis,
              aiStrategy: strategy,
              screenshots,
              agentLogs,
              filledFields,
              processingTime: Date.now() - startTime,
            };
          }
        }

        const errorScreenshotPath = await this.takeScreenshot(page, 'error');
        if (errorScreenshotPath) {
          screenshots.push({
            label: 'Error',
            url: errorScreenshotPath,
            timestamp: Date.now(),
          });
        }

        return {
          success: false,
          error: `${errorAnalysis.errorType}: ${submitResult.error}`,
          ats: formAnalysis.platform,
          manualActionUrl,
          formAnalysis,
          aiStrategy: strategy,
          screenshots,
          agentLogs,
          filledFields,
          processingTime: Date.now() - startTime,
        };
      }
    } catch (error) {
      log('error', `Critical error: ${error.message}`);

      const errorScreenshot = await this.takeScreenshot(page, 'critical-error');
      if (errorScreenshot) {
        screenshots.push({
          label: 'Critical Error',
          url: errorScreenshot,
          timestamp: Date.now(),
        });
      }

      return {
        success: false,
        error: error.message,
        screenshotPath: errorScreenshot || undefined,
        manualActionUrl,
        screenshots,
        agentLogs,
        filledFields,
        processingTime: Date.now() - startTime,
      };
    }
  }

  /**
   * Fills form fields intelligently using AI-determined values
   */
  private async fillFormIntelligently(
    page: Page,
    formAnalysis: FormAnalysis,
    data: ApplicationData,
    filledFields: Array<{
      fieldLabel: string;
      fieldType: string;
      filledValue: string;
    }>,
    log: (level: string, message: string) => void,
  ): Promise<{ success: boolean; error?: string }> {
    try {
      for (const field of formAnalysis.fields) {
        log('info', `Filling field: ${field.label} (${field.type})`);

        // Determine the value to fill
        let value: string | null = null;

        // Special handling for specific field types
        if (field.type === 'file') {
          // Resume upload
          if (data.user.resumeUrl) {
            await this.uploadFile(page, field.selector, data.user.resumeUrl);
            filledFields.push({
              fieldLabel: field.label,
              fieldType: field.type,
              filledValue: `[Resume file: ${data.user.resumeUrl}]`,
            });
            log('info', `Uploaded resume to field: ${field.label}`);
          }
          continue;
        } else if (field.label.toLowerCase().includes('cover letter')) {
          value = data.coverLetter || '';
        } else {
          // Use AI to determine field value
          value = await this.aiAgent.determineFieldValue(field, data.user);
        }

        if (value !== null && value !== '') {
          await this.fillField(page, field, value);
          filledFields.push({
            fieldLabel: field.label,
            fieldType: field.type,
            filledValue: value,
          });
          log(
            'info',
            `Filled "${field.label}" with: ${value.length > 50 ? value.substring(0, 50) + '...' : value}`,
          );
          await this.randomDelay(500, 1500);
        } else if (field.required) {
          log('warn', `Required field "${field.label}" has no value!`);
        }
      }

      return { success: true };
    } catch (error) {
      log('error', `Error filling form: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  /**
   * Fills a single field with the given value
   */
  private async fillField(
    page: Page,
    field: FormField,
    value: string,
  ): Promise<void> {
    try {
      const element = await page.$(field.selector);

      if (!element) {
        this.logger.warn(`Element not found for selector: ${field.selector}`);
        return;
      }

      switch (field.type) {
        case 'select':
          await page.select(field.selector, value);
          break;

        case 'checkbox':
        case 'radio':
          if (value.toLowerCase() === 'true' || value.toLowerCase() === 'yes') {
            await element.click();
          }
          break;

        case 'textarea':
        case 'text':
        case 'email':
        case 'tel':
        default:
          // Clear existing value
          await page.click(field.selector, { clickCount: 3 });
          await page.keyboard.press('Backspace');

          // Type new value with human-like delay
          await page.type(field.selector, value, { delay: 100 });
          break;
      }
    } catch (error) {
      this.logger.warn(`Error filling field ${field.label}:`, error.message);
    }
  }

  /**
   * Handles multi-step application forms
   */
  private async handleMultiStepForm(
    page: Page,
    data: ApplicationData,
    initialAnalysis: FormAnalysis,
  ): Promise<ApplicationResult> {
    this.logger.log(
      `Handling multi-step form (${initialAnalysis.currentStep}/${initialAnalysis.totalSteps})`,
    );

    let currentAnalysis = initialAnalysis;
    let step = 1;
    const maxSteps = 10; // Safety limit

    while (step <= maxSteps) {
      this.logger.log(`Processing step ${step}`);

      // Fill current step
      const localFilled: Array<{
        fieldLabel: string;
        fieldType: string;
        filledValue: string;
      }> = [];
      const noopLog = (level: string, message: string) =>
        this.logger.log(`[step ${step}] ${message}`);
      const fillResult = await this.fillFormIntelligently(
        page,
        currentAnalysis,
        data,
        localFilled,
        noopLog,
      );

      if (!fillResult.success) {
        return {
          success: false,
          error: `Failed at step ${step}: ${fillResult.error}`,
          ats: currentAnalysis.platform,
          manualActionUrl: page.url(),
        };
      }

      await this.takeScreenshot(page, `step-${step}-filled`);

      // Check if this is the last step
      if (!currentAnalysis.nextButton && currentAnalysis.submitButton) {
        // This is the final step - submit
        this.logger.log('Final step detected - submitting');
        const submitResult = await this.submitForm(page, currentAnalysis);

        if (submitResult.success) {
          await this.randomDelay(3000, 5000);
          const screenshot = await this.takeScreenshot(
            page,
            'multi-step-success',
          );
          return {
            success: true,
            ats: currentAnalysis.platform,
            screenshotPath: screenshot || undefined,
          };
        } else {
          return {
            success: false,
            error: submitResult.error,
            ats: currentAnalysis.platform,
            manualActionUrl: page.url(),
          };
        }
      }

      // Click next button
      if (currentAnalysis.nextButton) {
        this.logger.log(`Clicking next: ${currentAnalysis.nextButton.text}`);

        try {
          await page.click(currentAnalysis.nextButton.selector);
          await this.waitForPageReady(page);
          await this.randomDelay(2000, 3000);

          // Analyze next step
          currentAnalysis = await this.aiAgent.analyzeForm(page);
          step++;
        } catch (error) {
          return {
            success: false,
            error: `Failed to navigate to next step: ${error.message}`,
            ats: currentAnalysis.platform,
            manualActionUrl: page.url(),
          };
        }
      } else {
        // No next button and no submit button - something is wrong
        return {
          success: false,
          error: 'Form structure unclear - no next or submit button found',
          ats: currentAnalysis.platform,
          manualActionUrl: page.url(),
        };
      }
    }

    return {
      success: false,
      error: `Multi-step form exceeded maximum steps (${maxSteps})`,
      ats: currentAnalysis.platform,
      manualActionUrl: page.url(),
    };
  }

  /**
   * Submits the form
   */
  private async submitForm(
    page: Page,
    formAnalysis: FormAnalysis,
  ): Promise<{ success: boolean; error?: string }> {
    if (!formAnalysis.submitButton || !formAnalysis.submitButton.selector) {
      return { success: false, error: 'No submit button found' };
    }

    try {
      this.logger.log(`Clicking submit: ${formAnalysis.submitButton.text}`);

      await page.click(formAnalysis.submitButton.selector);

      // Wait for navigation or response
      await Promise.race([
        page.waitForNavigation({ timeout: 15000, waitUntil: 'networkidle2' }),
        page.waitForSelector('.success, .confirmation, [class*="success"]', {
          timeout: 15000,
        }),
        new Promise((resolve) => setTimeout(resolve, 15000)),
      ]).catch(() => {
        this.logger.log('No navigation detected after submit');
      });

      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Tries to click "Apply" / "Apply now" CTA and re-focus into the form iframe/modal before analysis
   */
  private async openApplicationForm(
    page: Page,
    log: (level: string, message: string) => void,
  ) {
    const applySelectors = [
      'a[href*="apply"]',
      'button:has-text("Apply")',
      'button:has-text("Apply Now")',
      'a:has-text("Apply")',
      'a:has-text("Apply Now")',
    ];

    try {
      // Try text-based search for CTA (evaluate in page context)
      const clicked = await page.evaluate(() => {
        const candidates = Array.from(
          document.querySelectorAll('a,button'),
        ).filter((el) => {
          const txt = (el.textContent || '').trim().toLowerCase();
          const href = (el as HTMLAnchorElement).href || '';
          return (
            txt.includes('apply') ||
            txt.includes('apply now') ||
            href.toLowerCase().includes('apply')
          );
        });

        if (candidates.length > 0) {
          (candidates[0] as HTMLElement).click();
          return true;
        }
        return false;
      });

      if (clicked) {
        log('info', 'Found apply CTA via text scan, clicked');
        await this.waitForPageReady(page);
        await this.randomDelay(1500, 2500);
      } else {
        // Fallback: use CSS selectors if text scan didn't find anything
        for (const sel of applySelectors) {
          const el = await page.$(sel);
          if (el) {
            log('info', `Found apply CTA via selector: ${sel}`);
            await el.click({ delay: 50 });
            await this.waitForPageReady(page);
            await this.randomDelay(1500, 2500);
            break;
          }
        }
      }
    } catch (err: any) {
      log(
        'warn',
        `Could not auto-open application form: ${err?.message || err}`,
      );
    }

    // If an iframe contains the form, focus it
    const frames = page.frames();
    for (const frame of frames) {
      const hasInput = await frame.$('input, textarea, select');
      if (hasInput) {
        log('info', `Switched to form iframe: ${frame.url().slice(0, 80)}`);
        page = frame as any;
        break;
      }
    }
  }

  /**
   * Attempts to recover from an error using AI-suggested actions
   */
  private async attemptRecovery(
    page: Page,
    actions: string[],
    formAnalysis: FormAnalysis,
  ): Promise<{ success: boolean }> {
    this.logger.log(`Attempting recovery with ${actions.length} actions`);

    try {
      // Re-analyze the form to see what's missing
      const newAnalysis = await this.aiAgent.analyzeForm(page);

      // Look for error messages or validation indicators
      const errorElements = await page.$$('.error, .invalid, [class*="error"]');

      if (errorElements.length > 0) {
        this.logger.log(`Found ${errorElements.length} error indicators`);
        // Take screenshot of errors
        await this.takeScreenshot(page, 'validation-errors');
      }

      // Try to fill any missing required fields
      for (const field of newAnalysis.fields) {
        if (field.required) {
          const element = await page.$(field.selector);
          if (element) {
            const value = await page.evaluate(
              (el) => (el as HTMLInputElement).value,
              element,
            );
            if (!value || value.trim() === '') {
              this.logger.log(`Filling missing required field: ${field.label}`);
              // This field is empty - try to fill it
              const fieldValue = await this.aiAgent.determineFieldValue(
                field,
                {},
              );
              if (fieldValue) {
                await this.fillField(page, field, fieldValue);
              }
            }
          }
        }
      }

      // Try submitting again
      await this.randomDelay(1000, 2000);
      return await this.submitForm(page, formAnalysis);
    } catch (error) {
      this.logger.error('Recovery failed:', error);
      return { success: false };
    }
  }

  /**
   * Uploads a file to a file input
   */
  private async uploadFile(
    page: Page,
    selector: string,
    fileUrl: string,
  ): Promise<void> {
    try {
      const fileInput = await page.$(selector);
      if (!fileInput) {
        this.logger.warn(`File input not found: ${selector}`);
        return;
      }

      // Download file to temp location
      const axios = require('axios');
      const tempDir = path.join(process.cwd(), 'temp');
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      const ext = fileUrl.endsWith('.pdf') ? '.pdf' : '.docx';
      const tempFile = path.join(tempDir, `upload-${Date.now()}${ext}`);

      const response = await axios.get(fileUrl, {
        responseType: 'arraybuffer',
      });
      fs.writeFileSync(tempFile, response.data);

      await (fileInput as any).uploadFile(tempFile);
      await this.randomDelay(2000, 3000);

      // Clean up
      fs.unlinkSync(tempFile);
    } catch (error) {
      this.logger.error('File upload failed:', error);
    }
  }

  /**
   * Takes a screenshot and saves it
   */
  private async takeScreenshot(
    page: Page,
    label: string,
  ): Promise<string | null> {
    try {
      const screenshotDir = path.join(process.cwd(), 'screenshots');
      if (!fs.existsSync(screenshotDir)) {
        fs.mkdirSync(screenshotDir, { recursive: true });
      }

      const filename = `${label}-${Date.now()}.png`;
      const filepath = path.join(screenshotDir, filename);

      await page.screenshot({ path: filepath, fullPage: true });
      return filepath;
    } catch (error) {
      this.logger.error('Screenshot failed:', error);
      return null;
    }
  }

  /**
   * Waits for page to be ready
   */
  private async waitForPageReady(page: Page): Promise<void> {
    await page
      .waitForFunction(() => document.readyState === 'complete', {
        timeout: 30000,
      })
      .catch(() => {
        this.logger.warn('Page ready timeout');
      });
  }

  /**
   * Random delay to simulate human behavior
   */
  private async randomDelay(min: number, max: number): Promise<void> {
    const delay = Math.floor(Math.random() * (max - min + 1)) + min;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}
