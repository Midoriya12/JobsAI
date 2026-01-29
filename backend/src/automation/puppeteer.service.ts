import { Injectable, Logger } from '@nestjs/common';
import puppeteer, { Browser, Page, Frame, ElementHandle } from 'puppeteer';
import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';

/**
 * ==================================================================================
 * ARCHITECTURE NOTE: Last-Mile Human Autofill System
 * ==================================================================================
 *
 * This service provides a shared Puppeteer browser instance for FORM INSPECTION ONLY.
 *
 * The JobsAI autofill system follows a "last-mile human" architecture:
 *
 * 1. Backend (this service) = Data + Intelligence
 *    - Uses Puppeteer ONLY to inspect job application forms and extract field schemas
 *    - Generates field values using LLM + heuristics
 *    - Stores form_schema + field_values as an "application draft"
 *    - NEVER attempts to fill or submit forms - this would create session mismatches
 *
 * 2. Browser Extension / Client = DOM Manipulation + Last Mile
 *    - Runs in user's actual browser session with their cookies/CSRF tokens
 *    - Fetches draft from backend API
 *    - Fills form fields using DOM selectors
 *    - User reviews, attaches resume, solves captcha, and submits manually
 *
 * WHY THIS WORKS:
 * - No session mismatch: Extension runs in user's browser with their auth
 * - No CSRF issues: User's browser has the correct tokens
 * - No captcha bypass: User solves captcha themselves
 * - No cookie sync: No need to transfer cookies between headless and real browser
 *
 * ==================================================================================
 */

/**
 * @deprecated Legacy interface for backend form filling. No longer used.
 * Kept for backward compatibility during migration.
 */
export interface ApplicationData {
  url: string;
  user: {
    name: string;
    email: string;
    resumeUrl?: string | null;
    phone?: string | null;
    linkedinUrl?: string | null;
    githubUrl?: string | null;
    portfolioUrl?: string | null;
    currentCompany?: string | null;
    currentTitle?: string | null;
    targetRole?: string | null;
    experienceLevel?: string | null;
    yearsExperience?: number | null;
    preferredLocations?: string[];
    workAuthorization?: string | null;
    skills?: string[];
    education?: string | null;
    salaryExpectation?: number | null;
  };
  coverLetter?: string;
}

/**
 * @deprecated Legacy interface for backend form submission results. No longer used.
 * Kept for backward compatibility during migration.
 */
export interface ApplicationResult {
  success: boolean;
  error?: string;
  ats?: string;
  screenshotPath?: string;
  manualActionUrl?: string;
  formAnalysis?: any;
  filledFields?: Array<{
    fieldLabel: string;
    fieldType: string;
    filledValue: string;
  }>;
  aiStrategy?: any;
  screenshots?: Array<{ label: string; url: string; timestamp: number }>;
  agentLogs?: Array<{ timestamp: number; level: string; message: string }>;
  processingTime?: number;
}

@Injectable()
export class PuppeteerService {
  private readonly logger = new Logger(PuppeteerService.name);
  private browser: Browser;

  /**
   * This service provides a shared headless Puppeteer browser for FORM INSPECTION ONLY.
   *
   * Primary use case:
   * - FormInspectorService calls newPage() to navigate to job URLs
   * - Extracts form fields, labels, selectors, and options
   * - Returns a FormSchema that can be used for client-side autofill
   *
   * All legacy form-filling methods below are DEPRECATED and will throw errors.
   * Use the browser extension + client-side autofill instead.
   */
  async onModuleInit() {
    await this.ensureBrowser();
  }

  /**
   * Lazily ensures a browser instance exists. This is reused by the
   * form inspector so we do not launch multiple Chromium instances.
   */
  private async ensureBrowser() {
    if (this.browser) return;

    try {
      const proxyServer = process.env.PROXY_SERVER;
      this.browser = await puppeteer.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--disable-gpu',
          ...(proxyServer ? [`--proxy-server=${proxyServer}`] : []),
        ],
      });
      this.logger.log('Puppeteer browser initialized');
    } catch (error) {
      this.logger.error('Failed to initialize Puppeteer:', error);
    }
  }

  /**
   * Provides a fresh page while reusing the shared browser instance.
   */
  async newPage(): Promise<Page> {
    await this.ensureBrowser();
    if (!this.browser) {
      throw new Error('Puppeteer browser not initialized');
    }
    return this.browser.newPage();
  }

  /**
   * @deprecated Backend submissions are disabled in favor of draft-based, client-side autofill.
   * This stub remains to guard accidental usage and will throw if called.
   */
  async submitApplication(): Promise<ApplicationResult> {
    this.logger.error(
      'submitApplication() is deprecated. Use OrchestratorAgentService.prepareDraft + client autofill instead.',
    );
    throw new Error(
      'Backend form submission is disabled. The agent now only prepares drafts for client-side autofill.',
    );
  }

  private async detectPlatform(page: Page): Promise<string> {
    const url = page.url();

    if (url.includes('greenhouse.io') || url.includes('boards.greenhouse')) {
      return 'greenhouse';
    }
    if (url.includes('lever.co') || url.includes('jobs.lever')) {
      return 'lever';
    }
    if (url.includes('myworkdayjobs.com')) {
      return 'workday';
    }

    // Check for ATS-specific elements
    const content = await page.content();
    if (content.includes('greenhouse')) return 'greenhouse';
    if (content.includes('lever-jobs')) return 'lever';
    if (content.includes('workday')) return 'workday';

    return 'generic';
  }

  private async applyGreenhouse(
    page: Page,
    data: ApplicationData,
  ): Promise<ApplicationResult> {
    try {
      // Some boards require clicking an "Apply" button/link to open the form
      await this.tryClickApplyCTA(page);

      const fieldSelectors = [
        'input[name="first_name"]',
        'input[name="job_application[first_name]"]',
        'input[name*="first"][type="text"]',
      ];

      // Locate the correct frame (some GH forms are in iframes or new tabs)
      const frame = await this.findFrameWithSelector(
        page,
        fieldSelectors,
        12000,
      );

      // Fill in name fields
      const firstName = data.user.name?.split(' ')[0] || '';
      const lastName = data.user.name?.split(' ').slice(1).join(' ') || '';

      await this.fillFieldInFrame(
        frame,
        'input[name="first_name"], input[name="job_application[first_name]"], input[name*="first"]',
        firstName,
      );
      await this.fillFieldInFrame(
        frame,
        'input[name="last_name"], input[name="job_application[last_name]"], input[name*="last"]',
        lastName,
      );
      await this.fillFieldInFrame(
        frame,
        'input[name="email"], input[name="job_application[email]"], input[type="email"]',
        data.user.email,
      );

      // Fallback: fill by label text if inputs weren’t found
      await this.fillByLabel(frame, 'first name', firstName);
      await this.fillByLabel(frame, 'last name', lastName);
      await this.fillByLabel(frame, 'email', data.user.email);

      // Upload resume if available
      if (data.user.resumeUrl) {
        await this.uploadResume(page, data.user.resumeUrl);
      }

      // Fill cover letter if available
      if (data.coverLetter) {
        await this.fillField(
          page,
          'textarea[name="cover_letter"], textarea[name="job_application[cover_letter]"]',
          data.coverLetter,
        );
      }

      // Take screenshot before submit
      await this.takeScreenshot(page, 'before-submit');

      // Submit the form
      const submitButton = await frame.$(
        'input[type="submit"], button[type="submit"]',
      );
      if (submitButton) {
        await submitButton.click();
        await page
          .waitForNavigation({ timeout: 10000, waitUntil: 'networkidle2' })
          .catch(() => {});
      }

      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  private async applyLever(
    page: Page,
    data: ApplicationData,
  ): Promise<ApplicationResult> {
    try {
      // Wait for Lever form
      await page.waitForSelector('input[name="name"]', { timeout: 10000 });

      await this.fillField(page, 'input[name="name"]', data.user.name);
      await this.fillField(page, 'input[name="email"]', data.user.email);

      if (data.user.resumeUrl) {
        await this.uploadResume(page, data.user.resumeUrl);
      }

      if (data.coverLetter) {
        await this.fillField(
          page,
          'textarea[name="comments"]',
          data.coverLetter,
        );
      }

      const submitButton = await page.$('button.template-btn-submit');
      if (submitButton) {
        await submitButton.click();
        await page
          .waitForNavigation({ timeout: 10000, waitUntil: 'networkidle2' })
          .catch(() => {});
      }

      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  private async applyWorkday(
    page: Page,
    data: ApplicationData,
  ): Promise<ApplicationResult> {
    // Workday is complex and often requires sign-in
    // This is a simplified version
    return {
      success: false,
      error: 'Workday applications require manual completion',
    };
  }

  private async applyGeneric(
    page: Page,
    data: ApplicationData,
  ): Promise<ApplicationResult> {
    try {
      // Try to find common form fields
      const nameSelectors = [
        'input[name*="name"]',
        'input[id*="name"]',
        'input[placeholder*="name" i]',
      ];

      const emailSelectors = [
        'input[name*="email"]',
        'input[id*="email"]',
        'input[type="email"]',
      ];

      // Fill name
      for (const selector of nameSelectors) {
        const element = await page.$(selector);
        if (element) {
          await element.type(data.user.name, { delay: 100 });
          break;
        }
      }

      // Fill email
      for (const selector of emailSelectors) {
        const element = await page.$(selector);
        if (element) {
          await element.type(data.user.email, { delay: 100 });
          break;
        }
      }

      // Try to upload resume
      if (data.user.resumeUrl) {
        await this.uploadResume(page, data.user.resumeUrl);
      }

      // Fill cover letter
      if (data.coverLetter) {
        const coverLetterSelector = 'textarea';
        const textarea = await page.$(coverLetterSelector);
        if (textarea) {
          await textarea.type(data.coverLetter, { delay: 50 });
        }
      }

      await this.takeScreenshot(page, 'generic-filled');

      // Try to find and click submit button
      const submitSelectors = ['button[type="submit"]', 'input[type="submit"]'];

      // First try semantic selectors
      for (const selector of submitSelectors) {
        const button = await page.$(selector);
        if (button) {
          await button.click();
          await this.randomDelay(2000, 4000);
          return { success: true };
        }
      }

      // Fallback: find a button with apply/submit text
      const clicked = await page.$$eval(
        'button, input[type="button"], a',
        (nodes) => {
          const targets = ['submit', 'apply', 'continue', 'next'];
          for (const n of nodes) {
            const text =
              (n as HTMLElement).innerText?.toLowerCase() ||
              (n as HTMLInputElement).value?.toLowerCase() ||
              '';
            if (targets.some((t) => text.includes(t))) {
              (n as HTMLElement).click();
              return true;
            }
          }
          return false;
        },
      );

      if (!clicked) {
        return {
          success: false,
          error: 'Could not find a submit/apply button',
        };
      }

      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  private async fillField(
    page: Page | Frame,
    selector: string,
    value: string,
  ): Promise<void> {
    try {
      await page.waitForSelector(selector, { timeout: 5000 });
      await page.type(selector, value, { delay: 100 });
      await this.randomDelay(500, 1000);
    } catch (error) {
      this.logger.warn(`Could not fill field ${selector}: ${error.message}`);
    }
  }

  private async fillFieldInFrame(
    frame: Frame,
    selector: string,
    value: string,
  ): Promise<void> {
    try {
      await frame.waitForSelector(selector, { timeout: 5000 });
      await frame.type(selector, value, { delay: 100 });
      await this.randomDelay(500, 1000);
    } catch (error) {
      this.logger.warn(
        `Could not fill field ${selector} in frame: ${error.message}`,
      );
    }
  }

  private async fillByLabel(
    context: Page | Frame,
    labelText: string,
    value: string,
  ): Promise<void> {
    try {
      const found = await context.$$eval(
        'label',
        (labels, target, val) => {
          for (const label of labels) {
            const text = (label.textContent || '').toLowerCase();
            if (text.includes(target)) {
              const forId = label.htmlFor;
              if (forId) {
                const input = document.getElementById(
                  forId,
                ) as HTMLInputElement | null;
                if (input) {
                  input.focus();
                  input.value = '';
                  input.dispatchEvent(new Event('input', { bubbles: true }));
                  input.value = val;
                  input.dispatchEvent(new Event('input', { bubbles: true }));
                  return true;
                }
              }
              const input = (label as HTMLElement).querySelector(
                'input, textarea',
              ) as HTMLInputElement | HTMLTextAreaElement | null;
              if (input) {
                input.focus();
                input.value = '';
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.value = val;
                input.dispatchEvent(new Event('input', { bubbles: true }));
                return true;
              }
            }
          }
          return false;
        },
        labelText.toLowerCase(),
        value,
      );
      if (!found) {
        this.logger.warn(`Label-based fill not found for "${labelText}"`);
      }
    } catch (error) {
      this.logger.warn(
        `Could not fill by label "${labelText}": ${error.message}`,
      );
    }
  }

  private async findFrameWithSelector(
    page: Page,
    selectors: string[],
    timeout = 10000,
  ): Promise<Frame> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      for (const frame of page.frames()) {
        for (const selector of selectors) {
          const handle = await frame.$(selector);
          if (handle) {
            return frame;
          }
        }
      }
      await new Promise((r) => setTimeout(r, 300));
    }
    throw new Error(
      `Could not find selector ${selectors.join(', ')} in any frame`,
    );
  }

  private async tryClickApplyCTA(page: Page): Promise<boolean> {
    // Many boards (incl. GH) show a CTA link before rendering the form
    const clicked = await page.$$eval('a,button', (nodes) => {
      const targets = ['apply', 'application', 'continue'];
      for (const n of nodes) {
        const text = (n as HTMLElement).innerText?.toLowerCase() || '';
        if (targets.some((t) => text.includes(t))) {
          (n as HTMLElement).click();
          return true;
        }
      }
      return false;
    });
    if (clicked) {
      await new Promise((r) => setTimeout(r, 1500));
    }
    return clicked;
  }

  private async uploadResume(page: Page, resumeUrl: string): Promise<void> {
    try {
      // Find file input
      const fileInput = await page.$('input[type="file"]');
      if (!fileInput) {
        this.logger.warn('No file input found for resume upload');
        return;
      }

      await this.uploadFileToField(page, 'input[type="file"]', resumeUrl);
    } catch (error) {
      this.logger.error('Error uploading resume:', error);
    }
  }

  /**
   * Upload a file to a specific file input field
   * Handles downloading from URL, determining file extension, and cleanup
   */
  private async uploadFileToField(page: Page, selector: string, fileUrl: string): Promise<void> {
    const tempDir = path.join(process.cwd(), 'temp');
    let tempFile: string | null = null;

    try {
      // Ensure temp directory exists
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      // Determine file extension from URL or content-type
      let extension = '.pdf'; // Default to PDF
      const urlPath = new URL(fileUrl).pathname;
      const urlExtMatch = urlPath.match(/\.([a-zA-Z0-9]+)$/);
      if (urlExtMatch) {
        extension = `.${urlExtMatch[1].toLowerCase()}`;
      }

      // Download the file
      this.logger.log(`Downloading file from: ${fileUrl.substring(0, 100)}...`);
      const response = await axios.get(fileUrl, {
        responseType: 'arraybuffer',
        timeout: 30000, // 30 second timeout
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      });

      // Check content-type for extension if not determined from URL
      const contentType = response.headers['content-type'];
      if (contentType) {
        if (contentType.includes('pdf')) extension = '.pdf';
        else if (contentType.includes('msword') || contentType.includes('doc')) extension = '.doc';
        else if (contentType.includes('openxmlformats-officedocument.wordprocessingml')) extension = '.docx';
        else if (contentType.includes('text/plain')) extension = '.txt';
      }

      // Create temp file with appropriate extension
      tempFile = path.join(tempDir, `upload-${Date.now()}${extension}`);
      fs.writeFileSync(tempFile, response.data);
      this.logger.log(`File downloaded to: ${tempFile} (${response.data.length} bytes)`);

      // Find the file input element and cast to proper type for uploadFile
      const target = await this.findElementInPageOrFrames(page, selector);
      const fileInput = target?.element as ElementHandle<HTMLInputElement> | null;
      if (!fileInput) {
        throw new Error(`File input not found with selector: ${selector}`);
      }

      // Upload the file
      await fileInput.uploadFile(tempFile);
      this.logger.log(`File uploaded successfully to ${selector} via ${target?.context || 'unknown context'}`);

      // Wait for upload to process (some forms show progress)
      await this.randomDelay(1500, 2500);

      // Check if upload was successful by looking for success indicators
      const uploadSuccess = await page.evaluate((sel) => {
        const input = document.querySelector(sel) as HTMLInputElement;
        if (input && input.files && input.files.length > 0) {
          return true;
        }
        // Check for common success indicators
        const successIndicators = document.querySelectorAll(
          '.upload-success, .file-uploaded, [class*="success"], [class*="complete"]'
        );
        return successIndicators.length > 0;
      }, selector);

      if (uploadSuccess) {
        this.logger.log('File upload confirmed successful');
      } else {
        this.logger.warn('File upload may not have completed - no success indicator found');
      }
    } catch (error) {
      this.logger.error(`Error uploading file to ${selector}:`, error);
      throw error;
    } finally {
      // Clean up temp file
      if (tempFile && fs.existsSync(tempFile)) {
        try {
          fs.unlinkSync(tempFile);
          this.logger.log(`Cleaned up temp file: ${tempFile}`);
        } catch (cleanupError) {
          this.logger.warn(`Failed to clean up temp file: ${tempFile}`);
        }
      }
    }
  }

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
      this.logger.error('Error taking screenshot:', error);
      return null;
    }
  }

  private async randomDelay(min: number, max: number): Promise<void> {
    const delay = Math.floor(Math.random() * (max - min + 1)) + min;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }

  /**
   * Finds an element either on the main page or within any child iframe.
   * Returns the handle and frame context so we can interact reliably.
   */
  private async findElementInPageOrFrames(
    page: Page,
    selector: string,
  ): Promise<{ element: ElementHandle<Element>; frame: Frame; context: string } | null> {
    try {
      const mainHandle = await page.$(selector);
      if (mainHandle) {
        return { element: mainHandle, frame: page.mainFrame(), context: 'main' };
      }
    } catch {
      // ignore and continue to frames
    }

    for (const frame of page.frames()) {
      try {
        const handle = await frame.$(selector);
        if (handle) {
          return {
            element: handle,
            frame,
            context: frame === page.mainFrame() ? 'main' : `iframe:${frame.url()}`,
          };
        }
      } catch {
        // cross-origin or inaccessible frame - skip
      }
    }
    return null;
  }

  /**
   * Waits for at least one of the provided selectors to be present on the page or in any iframe.
   * This prevents us from trying to fill before the form has rendered.
   */
  private async waitForAnyField(
    page: Page,
    selectors: string[],
    timeoutMs = 12000,
  ): Promise<void> {
    const start = Date.now();
    const trimmedSelectors = selectors.filter(Boolean).slice(0, 10); // avoid huge selector lists

    while (Date.now() - start < timeoutMs) {
      for (const selector of trimmedSelectors) {
        const found = await this.findElementInPageOrFrames(page, selector);
        if (found) {
          this.logger.log(
            `Autofill: First form selector ready (${selector}) in ${found.context}`,
          );
          return;
        }
      }
      await this.randomDelay(200, 400);
    }

    this.logger.warn(
      `Autofill: Waited ${timeoutMs}ms but no form fields appeared. Selectors tried: ${trimmedSelectors.join(', ')}`,
    );
  }

  /**
   * Opens a visible browser window, navigates to the job URL, and fills in the form
   * using the prepared draft values. The browser stays open for the user to review
   * and submit manually.
   *
   * Uses INSTANT pre-fill via JavaScript injection for speed, with fallback to
   * typing for fields that don't respond to direct value setting.
   */
  async autofillApplication(
    _url: string,
    _formSchema: { fields: Array<{ name: string; selector: string; type: string; label: string; options?: Array<{ value: string; label: string }> }> },
    _fieldValues: Record<string, string>,
    _resumeUrl?: string | null,
  ): Promise<{ success: boolean; filledCount: number; errors: string[] }> {
    this.logger.error(
      'autofillApplication() is disabled. The backend now only prepares drafts; client-side code must perform autofill.',
    );
    return Promise.resolve({
      success: false,
      filledCount: 0,
      errors: [
        'Backend autofill is deprecated. Use GET /jobs/applications/:id/draft and run client-side autofill in the user browser.',
      ],
    });
  }

  /**
   * Instantly fills multiple fields using JavaScript injection
   * Much faster than typing each character
   */
  private async instantFillFields(
    page: Page,
    fields: Array<{ name: string; selector: string; type: string; label: string; options?: Array<{ value: string; label: string }> }>,
    fieldValues: Record<string, string>,
  ): Promise<{ filled: number; errors: string[] }> {
    const fieldsToFill = fields
      .filter(f => f.type !== 'file')
      .map(f => ({
        selector: f.selector,
        type: f.type,
        value: fieldValues[f.name] || fieldValues[f.selector] || '',
        label: f.label || f.name,
      }))
      .filter(f => f.value && f.value.trim() !== '' && f.value !== '__NEEDS_USER_INPUT__');

    let filled = 0;
    const errors: string[] = [];

    for (const field of fieldsToFill) {
      const displayValue =
        field.value.length > 60 ? `${field.value.slice(0, 60)}...` : field.value;
      this.logger.log(
        `Autofill: Attempting "${field.label}" (${field.type}) -> "${displayValue}" using selector ${field.selector}`,
      );

      const target = await this.findElementInPageOrFrames(page, field.selector);
      if (!target) {
        const msg = `Field not found: ${field.label} (${field.selector})`;
        errors.push(msg);
        this.logger.warn(msg);
        continue;
      }

      try {
        await target.element.evaluate((el, payload) => {
          const { value, type } = payload;
          const element = el as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
          element.scrollIntoView({ behavior: 'instant', block: 'center' });

          if (type === 'select') {
            (element as HTMLSelectElement).value = value;
            element.dispatchEvent(new Event('change', { bubbles: true }));
          } else if (type === 'checkbox') {
            const shouldCheck =
              value.toLowerCase() === 'true' ||
              value.toLowerCase() === 'yes' ||
              value === '1';
            (element as HTMLInputElement).checked = shouldCheck;
            element.dispatchEvent(new Event('change', { bubbles: true }));
          } else if (type === 'radio') {
            const name = element.getAttribute('name');
            if (name) {
              const radios = document.querySelectorAll(
                `input[type="radio"][name="${name}"]`,
              ) as NodeListOf<HTMLInputElement>;
              radios.forEach((radio) => {
                if (radio.value === value) {
                  radio.checked = true;
                  radio.dispatchEvent(new Event('change', { bubbles: true }));
                }
              });
            }
          } else {
            element.focus();
            (element as HTMLInputElement).value = '';
            (element as HTMLInputElement).value = value;
            element.dispatchEvent(new Event('input', { bubbles: true }));
            element.dispatchEvent(new Event('change', { bubbles: true }));
            element.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
            element.blur();
          }
        }, { value: field.value, type: field.type });

        filled += 1;
        this.logger.log(
          `Autofill: Filled "${field.label}" via ${target.context}`,
        );
      } catch (err: any) {
        const msg = `Error filling ${field.label}: ${err.message}`;
        errors.push(msg);
        this.logger.warn(msg);
      }
    }

    this.logger.log(`Instant fill: ${filled} fields filled (${errors.length} errors)`);
    return { filled, errors };
  }

  /**
   * Verifies fields were filled correctly and retries with typing if needed
   */
  private async verifyAndRetryFields(
    page: Page,
    fields: Array<{ name: string; selector: string; type: string; label: string }>,
    fieldValues: Record<string, string>,
  ): Promise<{ additionalFilled: number; errors: string[] }> {
    let additionalFilled = 0;
    const errors: string[] = [];

    const emptyTargets: Array<{
      field: { name: string; selector: string; type: string; label: string };
      element: ElementHandle<Element>;
      context: string;
    }> = [];

    // Check which fields are still empty (considering iframes)
    for (const field of fields) {
      if (field.type === 'file') continue;
      const target = await this.findElementInPageOrFrames(page, field.selector);
      if (!target) {
        const msg = `Verify: Field not found for retry - ${field.label} (${field.selector})`;
        errors.push(msg);
        this.logger.warn(msg);
        continue;
      }

      const hasValue = await target.element.evaluate((el, type) => {
        const element = el as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
        if (type === 'checkbox' || type === 'radio') {
          return (element as HTMLInputElement).checked;
        }
        return Boolean((element as any).value);
      }, field.type);

      if (!hasValue) {
        emptyTargets.push({ field, element: target.element, context: target.context });
      }
    }

    // Retry empty fields with typing (slower but more reliable)
    for (const target of emptyTargets) {
      const field = target.field;
      const value = fieldValues[field.name] || fieldValues[field.selector];
      if (!value || value.trim() === '' || value === '__NEEDS_USER_INPUT__') continue;

      try {
        this.logger.log(
          `Autofill retry: Typing into "${field.label}" via ${target.context}`,
        );

        await target.element.evaluate((el) => {
          el.scrollIntoView({ behavior: 'instant', block: 'center' });
        });
        await this.randomDelay(100, 200);

        if (field.type === 'select') {
          const selectEl = target.element as unknown as ElementHandle<HTMLSelectElement>;
          await selectEl.select(value);
          await selectEl.evaluate((el) =>
            el.dispatchEvent(new Event('change', { bubbles: true })),
          );
        } else if (field.type === 'checkbox') {
          await target.element.evaluate((el, val) => {
            const checkbox = el as HTMLInputElement;
            checkbox.checked =
              val.toLowerCase() === 'true' ||
              val.toLowerCase() === 'yes' ||
              val === '1';
            checkbox.dispatchEvent(new Event('change', { bubbles: true }));
          }, value);
        } else if (field.type === 'radio') {
          await target.element.evaluate((el, val) => {
            const radio = el as HTMLInputElement;
            const name = radio.getAttribute('name');
            if (!name) return;
            const radios = document.querySelectorAll(
              `input[type=\"radio\"][name=\"${name}\"]`,
            ) as NodeListOf<HTMLInputElement>;
            radios.forEach((r) => {
              r.checked = r.value === val;
              r.dispatchEvent(new Event('change', { bubbles: true }));
            });
          }, value);
        } else {
          await target.element.click({ clickCount: 3 }).catch(() => null);
          await target.element.type(value, { delay: 10 });
        }

        additionalFilled++;
      } catch (error: any) {
        errors.push(`Retry failed for ${field.label}: ${error.message}`);
        this.logger.warn(`Retry failed for ${field.label}: ${error.message}`);
      }
    }

    if (additionalFilled > 0) {
      this.logger.log(`Retry phase: ${additionalFilled} additional fields filled`);
    }

    return { additionalFilled, errors };
  }

  /**
   * Builds a Greenhouse embed URL from a job URL if possible.
   */
  private buildGreenhouseEmbedUrl(jobUrl: string): string | null {
    try {
      const parsed = new URL(jobUrl);
      const token =
        parsed.searchParams.get('gh_jid') ||
        parsed.searchParams.get('gh_src') ||
        (parsed.hash && parsed.hash.includes('gh_jid') ? parsed.hash.split('gh_jid=')[1] : null);
      if (!token) return null;

      // Best-effort board guess from hostname (e.g., databricks.com -> databricks)
      const hostParts = parsed.hostname.split('.');
      let board = hostParts[0];
      if (board === 'www' && hostParts.length > 1) {
        board = hostParts[1];
      }
      if (!board) return null;

      return `https://boards.greenhouse.io/embed/job_app?for=${board}&token=${token}`;
    } catch {
      return null;
    }
  }

  async onModuleDestroy() {
    if (this.browser) {
      await this.browser.close();
    }
  }
}
