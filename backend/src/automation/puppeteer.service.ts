import { Injectable, Logger } from '@nestjs/common';
import puppeteer, { Browser, Page, Frame } from 'puppeteer';
import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';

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

export interface ApplicationResult {
  success: boolean;
  error?: string;
  ats?: string;
  screenshotPath?: string;
  manualActionUrl?: string; // When automation stops and needs human action (e.g., CAPTCHA)
  // Detailed tracking for transparency
  formAnalysis?: any; // FormAnalysis object
  filledFields?: Array<{fieldLabel: string, fieldType: string, filledValue: string}>;
  aiStrategy?: any; // ApplicationStrategy object
  screenshots?: Array<{label: string, url: string, timestamp: number}>;
  agentLogs?: Array<{timestamp: number, level: string, message: string}>;
  processingTime?: number; // milliseconds
}

@Injectable()
export class PuppeteerService {
  private readonly logger = new Logger(PuppeteerService.name);
  private browser: Browser;

  async onModuleInit() {
    // Initialize browser on startup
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

  async submitApplication(
    data: ApplicationData,
  ): Promise<ApplicationResult> {
    const page = await this.browser.newPage();

    try {
      this.logger.log(`Navigating to ${data.url}`);

      // Set a realistic user agent
      await page.setUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      );

      // Navigate to the application page
      await page.goto(data.url, {
        waitUntil: 'networkidle2',
        timeout: 60000,
      });

      // Wait a bit to mimic human behavior
      await this.randomDelay(1000, 3000);

      // Detect which ATS platform (if any)
      const platform = await this.detectPlatform(page);
      this.logger.log(`Detected platform: ${platform}`);

      // Apply based on platform
      let result: ApplicationResult;

      switch (platform) {
        case 'greenhouse':
          result = await this.applyGreenhouse(page, data);
          break;
        case 'lever':
          result = await this.applyLever(page, data);
          break;
        case 'workday':
          result = await this.applyWorkday(page, data);
          break;
        default:
          result = await this.applyGeneric(page, data);
      }

      // annotate ATS in the result
      result.ats = platform;

      // capture success screenshot if none captured yet
      if (result.success && !result.screenshotPath) {
        const shot = await this.takeScreenshot(page, 'submitted');
        if (shot) result.screenshotPath = shot;
      }

      return result;
    } catch (error) {
      this.logger.error('Error submitting application:', error);

      // Take screenshot on error
      const screenshotPath = await this.takeScreenshot(page, 'error');

      return {
        success: false,
        error: error.message,
        screenshotPath: screenshotPath || undefined,
      };
    } finally {
      await page.close();
    }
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
      const frame = await this.findFrameWithSelector(page, fieldSelectors, 12000);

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
      const submitButton = await frame.$('input[type="submit"], button[type="submit"]');
      if (submitButton) {
        await submitButton.click();
        await page.waitForNavigation({ timeout: 10000, waitUntil: 'networkidle2' }).catch(() => {});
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
        await this.fillField(page, 'textarea[name="comments"]', data.coverLetter);
      }

      const submitButton = await page.$('button.template-btn-submit');
      if (submitButton) {
        await submitButton.click();
        await page.waitForNavigation({ timeout: 10000, waitUntil: 'networkidle2' }).catch(() => {});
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
      const clicked = await page.$$eval('button, input[type="button"], a', (nodes) => {
        const targets = ['submit', 'apply', 'continue', 'next'];
        for (const n of nodes) {
          const text = (n as HTMLElement).innerText?.toLowerCase() || (n as HTMLInputElement).value?.toLowerCase() || '';
          if (targets.some((t) => text.includes(t))) {
            (n as HTMLElement).click();
            return true;
          }
        }
        return false;
      });

      if (!clicked) {
        return { success: false, error: 'Could not find a submit/apply button' };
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

  private async fillFieldInFrame(frame: Frame, selector: string, value: string): Promise<void> {
    try {
      await frame.waitForSelector(selector, { timeout: 5000 });
      await frame.type(selector, value, { delay: 100 });
      await this.randomDelay(500, 1000);
    } catch (error) {
      this.logger.warn(`Could not fill field ${selector} in frame: ${error.message}`);
    }
  }

  private async fillByLabel(context: Page | Frame, labelText: string, value: string): Promise<void> {
    try {
      const found = await context.$$eval(
        'label',
        (labels, target, val) => {
          for (const label of labels) {
            const text = (label.textContent || '').toLowerCase();
            if (text.includes(target)) {
              const forId = (label as HTMLLabelElement).htmlFor;
              if (forId) {
                const input = document.getElementById(forId) as HTMLInputElement | null;
                if (input) {
                  input.focus();
                  input.value = '';
                  input.dispatchEvent(new Event('input', { bubbles: true }));
                  input.value = val;
                  input.dispatchEvent(new Event('input', { bubbles: true }));
                  return true;
                }
              }
              const input = (label as HTMLElement).querySelector('input, textarea') as HTMLInputElement | HTMLTextAreaElement | null;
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
      this.logger.warn(`Could not fill by label "${labelText}": ${error.message}`);
    }
  }

  private async findFrameWithSelector(page: Page, selectors: string[], timeout = 10000): Promise<Frame> {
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
    throw new Error(`Could not find selector ${selectors.join(', ')} in any frame`);
  }

  private async tryClickApplyCTA(page: Page): Promise<void> {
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
  }

  private async uploadResume(page: Page, resumeUrl: string): Promise<void> {
    try {
      // Find file input
      const fileInput = await page.$('input[type="file"]');
      if (!fileInput) {
        this.logger.warn('No file input found for resume upload');
        return;
      }

      // Download resume to temp file
      const tempDir = path.join(process.cwd(), 'temp');
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      const tempFile = path.join(tempDir, `resume-${Date.now()}.pdf`);

      // Download the resume
      const response = await axios.get(resumeUrl, {
        responseType: 'arraybuffer',
      });
      fs.writeFileSync(tempFile, response.data);

      // Upload the file
      await fileInput.uploadFile(tempFile);
      await this.randomDelay(1000, 2000);

      // Clean up temp file
      fs.unlinkSync(tempFile);
    } catch (error) {
      this.logger.error('Error uploading resume:', error);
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

  async onModuleDestroy() {
    if (this.browser) {
      await this.browser.close();
    }
  }
}
