import { Injectable, Logger } from '@nestjs/common';
import { PuppeteerService } from './puppeteer.service';
import { AtsDetectorService } from '../job/ats-detector.service';
import { AtsType } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

export interface SelectOption {
  value: string;
  label: string;
}

export interface FormField {
  name: string;
  label: string;
  type:
    | 'text'
    | 'email'
    | 'tel'
    | 'textarea'
    | 'select'
    | 'multiSelect'  // NEW: <select multiple> elements
    | 'radio'
    | 'checkbox'
    | 'checkboxGroup'  // NEW: Multiple checkboxes for same question
    | 'file'
    | 'url'
    | 'number'
    | 'date'
    | 'richText';  // NEW: Rich text editors (TinyMCE, CKEditor, Quill, etc.)
  required: boolean;
  selector: string;
  placeholder?: string;
  hint?: string;
  options?: SelectOption[];  // For select, multiSelect, radio, checkbox, checkboxGroup fields
  accept?: string;           // For file inputs (e.g., ".pdf,.doc")
  maxLength?: number;        // For text fields
  labelDetectionMethod?: string;  // Debug: which strategy found the label
  editorType?: 'tinymce' | 'ckeditor' | 'quill' | 'draftjs' | 'contenteditable';  // For richText fields
}

export interface FormSchema {
  url: string;
  atsType?: string;
  fields: FormField[];
  submitButton?: { selector: string; text: string } | null;
  requiresCaptcha: boolean;
  inspectedAt: string;
  debugInfo?: {
    attemptsMade: string[];
    pageTitle?: string;
    formContainersFound: number;
  };
}

@Injectable()
export class FormInspectorService {
  private readonly logger = new Logger(FormInspectorService.name);

  constructor(
    private readonly puppeteer: PuppeteerService,
    private readonly atsDetector: AtsDetectorService,
  ) {}

  /**
   * Attempts to accept/dismiss common cookie consent banners (OneTrust, etc.)
   * Returns a list of actions taken for debugging.
   */
  private async handleCookieConsent(page: any): Promise<string[]> {
    const actions: string[] = [];
    try {
      const clicked = await page.evaluate(() => {
        const selectors = [
          '#onetrust-accept-btn-handler',
          '.onetrust-accept-btn-handler',
          '.optanon-allow-all',
          'button[id*="accept" i]',
          'button[class*="accept" i]',
          'button[aria-label*="accept" i]',
        ];

        const clickIfVisible = (el: Element | null) => {
          if (!el) return false;
          const rect = (el as HTMLElement).getBoundingClientRect();
          const style = window.getComputedStyle(el as HTMLElement);
          const visible =
            rect.width > 0 &&
            rect.height > 0 &&
            style.display !== 'none' &&
            style.visibility !== 'hidden';
          if (visible) {
            (el as HTMLElement).click();
            return true;
          }
          return false;
        };

        for (const sel of selectors) {
          const el = document.querySelector(sel);
          if (clickIfVisible(el)) return sel;
        }

        // Fallback: text-based match
        const buttons = Array.from(
          document.querySelectorAll('button, [role=\"button\"], a'),
        ) as HTMLElement[];
        for (const btn of buttons) {
          const text = (btn.textContent || '').toLowerCase();
          if (text.includes('accept') && text.includes('cookie')) {
            if (clickIfVisible(btn)) return `text:${text.slice(0, 40)}`;
          }
        }
        return null;
      });

      if (clicked) {
        actions.push(`Cookie consent accepted via ${clicked}`);
        await new Promise((resolve) => setTimeout(resolve, 800));
      }
    } catch {
      // Non-blocking
    }
    return actions;
  }

  /**
   * Filters out obvious noise fields (e.g., cookie consent / OneTrust inputs)
   * so we don't mistake them for the actual application form.
   */
  private removeNoiseFields(
    schema: { fields: FormField[]; submitButton?: any; requiresCaptcha: boolean },
    context: string,
  ): { fields: FormField[]; submitButton: any; requiresCaptcha: boolean } {
    const noisePatterns = [
      'ot-group',
      'onetrust',
      'vendor-search',
      'cookie',
      'select-all-hosts',
      'select-all-vendor',
      'consent',
    ];

    const filteredFields = (schema.fields || []).filter((f) => {
      const haystack = `${f.name} ${f.label} ${f.selector}`.toLowerCase();
      return !noisePatterns.some((p) => haystack.includes(p));
    });

    if (schema.fields.length > 0 && filteredFields.length === 0) {
      this.logger.warn(
        `[FormInspector] Discarded ${schema.fields.length} noise fields in ${context} (likely cookie banner). Continuing to look for real form...`,
      );
    } else if (schema.fields.length !== filteredFields.length) {
      this.logger.log(
        `[FormInspector] Trimmed ${schema.fields.length - filteredFields.length} noise fields in ${context}`,
      );
    }

    return {
      fields: filteredFields,
      submitButton: schema.submitButton || null,
      requiresCaptcha: schema.requiresCaptcha,
    };
  }

  /**
   * Determines whether a detected set of fields looks like a real application form
   * versus a stray checkbox or cookie banner.
   */
  private hasMeaningfulForm(fields: FormField[]): boolean {
    if (!fields || fields.length === 0) return false;

    // Enough fields overall
    if (fields.length >= 4) return true;

    // Presence of resume/file or name+email is a strong signal
    const lowerLabels = fields.map((f) => (f.label || '').toLowerCase());
    const hasName = lowerLabels.some((l) => l.includes('name'));
    const hasEmail = lowerLabels.some((l) => l.includes('email'));
    const hasResume = fields.some((f) => f.type === 'file' || f.label.toLowerCase().includes('resume') || f.label.toLowerCase().includes('cv'));

    if ((hasName && hasEmail) || hasResume) return true;

    // Otherwise treat as insufficient; keep searching
    return false;
  }

  /**
   * Attempts to derive a Greenhouse embed URL from the current page or gh_jid token.
   */
  private async resolveGreenhouseEmbedUrl(page: any, url: string): Promise<string | null> {
    try {
      // Look for direct greenhouse links on the page
      const found = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a[href*="greenhouse.io"]')) as HTMLAnchorElement[];
        const link = links.find((l) => l.href.includes('boards.greenhouse.io'));
        return link ? link.href : null;
      });
      if (found) return found;
    } catch {
      // ignore
    }

    try {
      const parsed = new URL(url);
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

  /**
   * Wait for React/SPA content to fully hydrate and render
   * Uses multiple strategies to detect when the page is ready
   */
  private async waitForSPAContent(page: any, timeout = 10000): Promise<void> {
    const start = Date.now();

    // Wait for network to be idle (no requests for 500ms)
    try {
      await page.waitForNetworkIdle({ idleTime: 500, timeout: timeout / 2 });
    } catch {
      // Network idle timeout is acceptable, continue
    }

    // Wait for DOM to stabilize (no mutations for 500ms)
    try {
      await page.evaluate(() => {
        return new Promise<void>((resolve) => {
          let timeout: NodeJS.Timeout;
          const observer = new MutationObserver(() => {
            clearTimeout(timeout);
            timeout = setTimeout(() => {
              observer.disconnect();
              resolve();
            }, 500);
          });

          observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
          });

          // Initial timeout in case no mutations occur
          timeout = setTimeout(() => {
            observer.disconnect();
            resolve();
          }, 2000);
        });
      });
    } catch {
      // DOM stability check failed, continue
    }

    // Additional wait for any remaining async operations
    const elapsed = Date.now() - start;
    if (elapsed < 2000) {
      await new Promise((resolve) => setTimeout(resolve, 2000 - elapsed));
    }
  }

  /**
   * Scrolls the page incrementally to trigger lazy-loaded content and ensure
   * all form fields are rendered in the DOM.
   */
  private async scrollPageToBottom(page: any): Promise<void> {
    await page.evaluate(async () => {
      const delay = (ms: number) =>
        new Promise((resolve) => setTimeout(resolve, ms));

      const scrollHeight = document.body.scrollHeight;
      const viewportHeight = window.innerHeight;
      let currentPosition = 0;

      // Scroll down incrementally
      while (currentPosition < scrollHeight) {
        currentPosition += viewportHeight * 0.8;
        window.scrollTo(0, currentPosition);
        await delay(300); // Wait for content to load
      }

      // Scroll back to top to ensure we can interact with the form
      window.scrollTo(0, 0);
      await delay(200);
    });
  }

  /**
   * Handle Greenhouse-specific application flow
   * Greenhouse often requires navigating to #app anchor or clicking specific buttons
   */
  private async handleGreenhouseApplication(page: any, url: string): Promise<string[]> {
    const actionsPerformed: string[] = [];

    // Check if URL already has #app anchor
    if (!url.includes('#app')) {
      // Navigate to the #app anchor which often reveals the form
      const appUrl = url.includes('#') ? url.replace(/#.*$/, '#app') : `${url}#app`;
      this.logger.log(`Navigating to Greenhouse application anchor: ${appUrl}`);

      try {
        await page.goto(appUrl, { waitUntil: 'networkidle2', timeout: 30000 });
        actionsPerformed.push(`Navigated to ${appUrl}`);
        await this.waitForSPAContent(page, 5000);
      } catch (e) {
        this.logger.warn(`Failed to navigate to #app anchor: ${e.message}`);
      }
    }

    // Look for Greenhouse-specific Apply button patterns
    const greenhouseSelectors = [
      '#gh_apply_btn',
      '.posting-apply-button',
      '[data-job-apply]',
      'a[href*="#app"]',
      'button[data-qa="btn-apply"]',
      '.application-form button[type="submit"]',
      // React-based Greenhouse boards
      'button[class*="Button"][class*="apply" i]',
      'a[class*="Button"][class*="apply" i]',
      '[data-testid="apply-button"]',
    ];

    for (const selector of greenhouseSelectors) {
      try {
        const button = await page.$(selector);
        if (button) {
          const isVisible = await button.isIntersectingViewport().catch(() => false);
          if (isVisible) {
            const buttonText = await button.evaluate((el: HTMLElement) => el.textContent?.trim() || '');
            this.logger.log(`Found Greenhouse button: ${selector} ("${buttonText}")`);

            // Store current URL to detect navigation
            const currentUrl = page.url();

            await button.click();
            actionsPerformed.push(`Clicked Greenhouse button: ${selector} ("${buttonText}")`);

            // Wait for potential navigation or modal
            await new Promise((resolve) => setTimeout(resolve, 2000));

            // Check if URL changed (navigation occurred)
            const newUrl = page.url();
            if (newUrl !== currentUrl) {
              actionsPerformed.push(`URL changed: ${currentUrl} -> ${newUrl}`);
              await this.waitForSPAContent(page, 5000);
            }

            break;
          }
        }
      } catch {
        // Selector didn't match
      }
    }

    return actionsPerformed;
  }

  /**
   * Comprehensive Apply button detection and clicking strategy
   * Returns array of actions taken for debugging
   */
  private async tryClickApplyButtons(page: any): Promise<{ actions: string[]; urlChanged: boolean; newPage: any | null }> {
    const actionsPerformed: string[] = [];
    const originalUrl = page.url();
    const browser = page.browser();
    const originalPages = await browser.pages();

    // Extended list of Apply button selectors
    const applyButtonSelectors = [
      // Common class/ID patterns
      'a[href*="apply"]',
      'button[class*="apply" i]',
      'a[class*="apply" i]',
      '[data-qa="apply-button"]',
      '[data-testid*="apply" i]',
      '.apply-button',
      '#apply-button',
      '.apply-btn',
      '#apply-btn',
      'a.postings-btn',
      'button.postings-btn',
      // Greenhouse specific
      '#gh_apply_btn',
      '.posting-apply-button',
      '[data-job-apply]',
      // Lever specific
      '.postings-btn-wrapper a',
      '.apply-button-container a',
      // Workday specific
      '[data-automation-id="applyButton"]',
      '[data-automation-id*="apply"]',
      // Generic CTA patterns
      '.cta-apply',
      '.btn-apply',
      '[role="button"][class*="apply" i]',
      // React-based patterns
      'button[class*="Button"]',
      'a[class*="Button"]',
    ];

    // Phase 1: Try selector-based buttons (scroll into view if needed)
    for (const selector of applyButtonSelectors) {
      try {
        const buttons = await page.$$(selector);
        for (const button of buttons) {
          try {
            // Scroll element into view first
            await button.evaluate((el: HTMLElement) => {
              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            });
            await new Promise((resolve) => setTimeout(resolve, 500));

            const isVisible = await button.isIntersectingViewport();
            if (isVisible) {
              const buttonText = await button.evaluate(
                (el: HTMLElement) => el.textContent?.trim() || '',
              );
              this.logger.log(
                `Found apply button with selector: ${selector} (text: "${buttonText}")`,
              );
              await button.click();
              actionsPerformed.push(`Clicked: ${selector} ("${buttonText}")`);
              await new Promise((resolve) => setTimeout(resolve, 2000));
            }
          } catch (e) {
            // Individual button click failed, continue
          }
        }
      } catch {
        // Selector didn't match
      }
    }

    // Phase 2: Text-based search for Apply buttons (including modals/overlays)
    try {
      const clickedButtons = await page.evaluate(() => {
        const clicked: string[] = [];
        const allClickables = Array.from(
          document.querySelectorAll(
            'a, button, [role="button"], [onclick], .btn, [class*="button"]',
          ),
        ) as HTMLElement[];

        for (const el of allClickables) {
          const text = el.textContent?.trim().toLowerCase() || '';
          const ariaLabel = el.getAttribute('aria-label')?.toLowerCase() || '';
          const title = el.getAttribute('title')?.toLowerCase() || '';
          const combined = `${text} ${ariaLabel} ${title}`;

          // Match "Apply", "Apply Now", "Apply for this job", etc.
          // Exclude "Applied", "Application", "How to Apply"
          if (
            /\bapply\b/i.test(combined) &&
            !/applied|application|how to/i.test(combined)
          ) {
            // Check if element is visible
            const rect = el.getBoundingClientRect();
            const style = window.getComputedStyle(el);
            if (
              rect.width > 0 &&
              rect.height > 0 &&
              style.display !== 'none' &&
              style.visibility !== 'hidden'
            ) {
              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              el.click();
              clicked.push(text.slice(0, 50));
            }
          }
        }
        return clicked;
      });

      if (clickedButtons.length > 0) {
        this.logger.log(
          `Clicked ${clickedButtons.length} buttons via text search: ${clickedButtons.join(', ')}`,
        );
        actionsPerformed.push(
          `Text search clicked: ${clickedButtons.join(', ')}`,
        );
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    } catch (e) {
      this.logger.warn(`Text-based button search failed: ${e.message}`);
    }

    // Phase 3: Look for expandable sections that might contain forms
    try {
      await page.evaluate(() => {
        const expandables = document.querySelectorAll(
          '[aria-expanded="false"], [data-expanded="false"], .collapsed, .accordion-header',
        );
        expandables.forEach((el: any) => {
          if (el.click) el.click();
        });
      });
      if ((await page.$$('[aria-expanded="false"]')).length > 0) {
        actionsPerformed.push('Expanded collapsed sections');
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    } catch {
      // Expansion failed
    }

    // Check if URL changed after clicking buttons
    const newUrl = page.url();
    const urlChanged = newUrl !== originalUrl;
    if (urlChanged) {
      actionsPerformed.push(`URL changed: ${originalUrl} -> ${newUrl}`);
      // Wait for new page content to load
      await this.waitForSPAContent(page, 5000);
    }

    // Check for newly opened page/tab
    let newPage: any | null = null;
    try {
      const currentPages = await browser.pages();
      newPage = currentPages.find((p: any) => !originalPages.includes(p)) || null;
      if (newPage) {
        await newPage.bringToFront().catch(() => null);
        actionsPerformed.push(`Switched to newly opened page: ${newPage.url()}`);
      }
    } catch {
      // ignore
    }

    return { actions: actionsPerformed, urlChanged, newPage };
  }

  /**
   * Look for and click into tabs/sections that might contain application forms
   */
  private async tryClickFormTabs(page: any): Promise<string[]> {
    const actionsPerformed: string[] = [];

    try {
      const tabClicked = await page.evaluate(() => {
        const tabPatterns = [
          'apply',
          'application',
          'submit',
          'apply now',
          'how to apply',
        ];
        const tabs = document.querySelectorAll(
          '[role="tab"], .tab, .nav-link, [data-toggle="tab"]',
        );

        for (const tab of tabs) {
          const text = (tab as HTMLElement).textContent?.toLowerCase() || '';
          if (tabPatterns.some((p) => text.includes(p))) {
            (tab as HTMLElement).click();
            return text.slice(0, 30);
          }
        }
        return null;
      });

      if (tabClicked) {
        actionsPerformed.push(`Clicked tab: "${tabClicked}"`);
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    } catch {
      // Tab clicking failed
    }

    return actionsPerformed;
  }

  /**
   * Check for modal dialogs that might have appeared with forms
   */
  private async checkForFormModals(page: any): Promise<string[]> {
    const actionsPerformed: string[] = [];

    try {
      const modalFound = await page.evaluate(() => {
        const modalSelectors = [
          '[role="dialog"]',
          '.modal',
          '.popup',
          '.overlay',
          '[class*="modal"]',
          '[class*="dialog"]',
          '[aria-modal="true"]',
        ];

        for (const selector of modalSelectors) {
          const modal = document.querySelector(selector);
          if (modal) {
            const style = window.getComputedStyle(modal);
            if (style.display !== 'none' && style.visibility !== 'hidden') {
              // Check if modal contains form elements
              const hasFormFields =
                modal.querySelectorAll('input, textarea, select').length > 0;
              if (hasFormFields) {
                return selector;
              }
            }
          }
        }
        return null;
      });

      if (modalFound) {
        actionsPerformed.push(`Found form in modal: ${modalFound}`);
        this.logger.log(`Application form found in modal: ${modalFound}`);
      }
    } catch {
      // Modal check failed
    }

    return actionsPerformed;
  }

  /**
   * Opens the job page in a headless browser and extracts a lightweight
   * schema describing the form fields we can autofill. No submission is attempted.
   */
  async inspect(url: string): Promise<FormSchema> {
    let page = await this.puppeteer.newPage();
    const start = Date.now();
    try {
      this.logger.log(`[FormInspector v2.0] Inspecting application form: ${url}`);
      await page.setUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      );

      // Set viewport to ensure elements are visible
      await page.setViewport({ width: 1920, height: 1080 });

      await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });

      // Wait for SPA content to fully hydrate (React, Vue, etc.)
      this.logger.log('Waiting for SPA content to hydrate...');
      await this.waitForSPAContent(page, 8000);

      // Try to clear cookie banners that block the form (OneTrust/Optanon etc.)
      const cookieActions = await this.handleCookieConsent(page);

      // Scroll down the page to trigger lazy loading and reveal form fields
      this.logger.log('Scrolling page to load dynamic content...');
      await this.scrollPageToBottom(page);

      // Wait for any additional dynamic content to settle
      await new Promise((resolve) => setTimeout(resolve, 1000));

      const html = await page.content();
      const atsType = this.atsDetector.detect(url, html);

      // Log detected ATS type for debugging
      this.logger.log(`Detected ATS type: ${atsType || 'unknown'}`);

      // Check if this is a Greenhouse job board (React-based)
      const isGreenhouse = atsType === AtsType.GREENHOUSE ||
                           url.includes('greenhouse.io') ||
                           url.includes('boards.greenhouse');

      // Helper function to extract form schema from page with enhanced label detection
      const extractFormSchema = async () => {
        return (await page.evaluate(() => {
          const escapeCss = (value: string) =>
            value.replace(/([ #;?%&,.+*~\\:'"!^$\[\]\(\)=>|/@])/g, '\\$1');

          // Enhanced label detection with method tracking for debugging
          const findLabelWithMethod = (el: Element): { label: string; method: string } => {
            // Strategy 1: Try label[for="id"] association (most reliable)
            const id = el.getAttribute('id');
            if (id) {
              const labelFor = document.querySelector(`label[for="${CSS.escape(id)}"]`);
              if (labelFor?.textContent?.trim()) {
                return { label: labelFor.textContent.trim(), method: 'label[for]' };
              }
            }

            // Strategy 2: Try aria-labelledby attribute (accessibility standard)
            const labelledBy = el.getAttribute('aria-labelledby');
            if (labelledBy) {
              const labelIds = labelledBy.split(/\s+/);
              const labelTexts = labelIds
                .map(id => document.getElementById(id)?.textContent?.trim())
                .filter(Boolean);
              if (labelTexts.length > 0) {
                return { label: labelTexts.join(' '), method: 'aria-labelledby' };
              }
            }

            // Strategy 3: Try parent label element
            const labelParent = el.closest('label');
            if (labelParent?.textContent) {
              const clone = labelParent.cloneNode(true) as HTMLElement;
              clone.querySelectorAll('input, textarea, select').forEach(child => child.remove());
              const text = clone.textContent?.trim();
              if (text) return { label: text, method: 'parent-label' };
            }

            // Strategy 4: Check for fieldset/legend (for grouped fields)
            const fieldset = el.closest('fieldset');
            if (fieldset) {
              const legend = fieldset.querySelector('legend');
              if (legend?.textContent?.trim()) {
                return { label: legend.textContent.trim(), method: 'fieldset-legend' };
              }
            }

            // Strategy 5: Try preceding sibling label
            const previous = el.previousElementSibling as HTMLElement | null;
            if (previous?.tagName === 'LABEL' && previous.textContent) {
              return { label: previous.textContent.trim(), method: 'preceding-label' };
            }

            // Strategy 6: Try aria-label attribute
            const ariaLabel = el.getAttribute('aria-label');
            if (ariaLabel?.trim()) return { label: ariaLabel.trim(), method: 'aria-label' };

            // Strategy 7: Greenhouse-specific - look for question text in parent elements
            // Greenhouse uses patterns like: div > label > span with the question text
            const greenhouseContainers = [
              '[id*="question_"]', '[class*="question"]', '[data-qa*="question"]',
              '[class*="field-"]', '[id*="field-"]',
            ];
            for (const gSelector of greenhouseContainers) {
              try {
                const container = el.closest(gSelector);
                if (container) {
                  // Get the first significant text content from the container
                  // that's not inside the input element itself
                  const allText: string[] = [];
                  const walkNodes = (node: Node) => {
                    if (node === el || el.contains(node as Element)) return;
                    if (node.nodeType === Node.TEXT_NODE) {
                      const text = node.textContent?.trim();
                      if (text && text.length > 2) allText.push(text);
                    } else if (node.nodeType === Node.ELEMENT_NODE) {
                      // Skip inputs and hidden elements
                      const elem = node as Element;
                      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(elem.tagName)) return;
                      const style = window.getComputedStyle(elem);
                      if (style.display === 'none' || style.visibility === 'hidden') return;
                      node.childNodes.forEach(child => walkNodes(child));
                    }
                  };
                  container.childNodes.forEach(child => walkNodes(child));

                  // Join and clean the text
                  const labelText = allText.join(' ').replace(/\s+/g, ' ').trim();
                  if (labelText && labelText.length > 2 && labelText.length < 300) {
                    // Filter out common non-label text
                    if (!labelText.match(/^(required|optional|error|help|\*+)$/i)) {
                      return { label: labelText, method: `greenhouse-container(${gSelector})` };
                    }
                  }
                }
              } catch { /* Selector might be invalid */ }
            }

            // Strategy 8: Look for label-like classes in parent containers (generic ATS)
            const containerSelectors = [
              '.field', '.form-field', '.form-group', '.form-row',
              '[class*="field"]', '[class*="form-item"]',
              '[data-field]', '[data-question]',
              // Lever-specific
              '.posting-requirements', '.posting-form-field',
              // Workday-specific
              '[data-automation-id*="field"]', '[data-automation-id*="question"]',
              // Generic patterns
              '.input-group', '.control-group', '.field-wrapper', '.question-wrapper'
            ];

            for (const selector of containerSelectors) {
              try {
                const container = el.closest(selector);
                if (container) {
                  // Look for label-like elements
                  const labelSelectors = [
                    'label', '.label', '.field-label', '.form-label',
                    '[class*="label"]', '[class*="Label"]',
                    'legend', '.question-text', '.prompt',
                    'span[id*="label"]', 'div[id*="label"]',
                    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b',
                    '.title', '[class*="title"]'
                  ];

                  for (const labelSelector of labelSelectors) {
                    const labelEl = container.querySelector(labelSelector);
                    if (labelEl && labelEl !== el && !labelEl.contains(el)) {
                      const text = labelEl.textContent?.trim();
                      if (text && text.length > 0 && text.length < 300) {
                        return { label: text, method: `container(${selector})->${labelSelector}` };
                      }
                    }
                  }

                  // Get first text node from container (common in simple structures)
                  const walker = document.createTreeWalker(
                    container, NodeFilter.SHOW_TEXT, null
                  );
                  let textNode = walker.nextNode();
                  while (textNode) {
                    const text = textNode.textContent?.trim();
                    if (text && text.length > 2 && text.length < 200) {
                      // Make sure this text is not inside the input
                      if (!el.contains(textNode)) {
                        return { label: text, method: 'container-text-node' };
                      }
                    }
                    textNode = walker.nextNode();
                  }
                }
              } catch { /* Selector might be invalid */ }
            }

            // Strategy 8: Try placeholder attribute
            const placeholder = el.getAttribute('placeholder');
            if (placeholder?.trim()) return { label: placeholder.trim(), method: 'placeholder' };

            // Strategy 9: Try data attributes
            const dataAttrs = ['data-label', 'data-field-label', 'data-qa', 'data-testid', 'data-name'];
            for (const attr of dataAttrs) {
              const value = el.getAttribute(attr);
              if (value?.trim()) {
                // Humanize the value
                const humanized = value
                  .replace(/([a-z])([A-Z])/g, '$1 $2')
                  .replace(/[_-]/g, ' ')
                  .replace(/\b\w/g, c => c.toUpperCase())
                  .trim();
                return { label: humanized, method: `data-attr(${attr})` };
              }
            }

            // Strategy 10: Try preceding siblings (any type)
            let prevSibling = el.previousElementSibling;
            let depth = 0;
            while (prevSibling && depth < 3) {
              if (!prevSibling.querySelector('input, textarea, select')) {
                const text = prevSibling.textContent?.trim();
                if (text && text.length > 0 && text.length < 200) {
                  return { label: text, method: 'preceding-sibling' };
                }
              }
              prevSibling = prevSibling.previousElementSibling;
              depth++;
            }

            // Strategy 11: Look at parent's previous sibling
            const parent = el.parentElement;
            if (parent) {
              const parentPrev = parent.previousElementSibling;
              if (parentPrev && !parentPrev.querySelector('input, textarea, select')) {
                const text = parentPrev.textContent?.trim();
                if (text && text.length > 0 && text.length < 200) {
                  return { label: text, method: 'parent-prev-sibling' };
                }
              }
            }

            // Strategy 12: Try title attribute
            const title = el.getAttribute('title');
            if (title?.trim()) return { label: title.trim(), method: 'title-attr' };

            // Strategy 13: Humanize name attribute as fallback
            const name = el.getAttribute('name');
            if (name) {
              const humanized = name
                .replace(/\[.*?\]/g, '') // Remove array brackets
                .replace(/([a-z])([A-Z])/g, '$1 $2')
                .replace(/[_-]/g, ' ')
                .replace(/\b\w/g, c => c.toUpperCase())
                .trim();
              if (humanized.length > 0) {
                return { label: humanized, method: 'name-humanized' };
              }
            }

            // Strategy 14: Humanize id attribute as last resort
            if (id) {
              const humanized = id
                .replace(/([a-z])([A-Z])/g, '$1 $2')
                .replace(/[_-]/g, ' ')
                .replace(/\b\w/g, c => c.toUpperCase())
                .trim();
              if (humanized.length > 0) {
                return { label: humanized, method: 'id-humanized' };
              }
            }

            return { label: '', method: 'none' };
          };

          const buildSelector = (el: Element, idx: number): string => {
            const name = el.getAttribute('name');
            if (name) return `${el.tagName.toLowerCase()}[name="${escapeCss(name)}"]`;
            const id = el.getAttribute('id');
            if (id) return `#${escapeCss(id)}`;
            const type = (el as HTMLInputElement).type;
            if (type) return `${el.tagName.toLowerCase()}[type="${type}"]:nth-of-type(${idx + 1})`;
            return `${el.tagName.toLowerCase()}:nth-of-type(${idx + 1})`;
          };

          const normalizeType = (el: Element): string => {
            if (el.tagName.toLowerCase() === 'textarea') return 'textarea';
            if (el.tagName.toLowerCase() === 'select') {
              // Check if it's a multi-select dropdown
              return (el as HTMLSelectElement).multiple ? 'multiSelect' : 'select';
            }
            const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
            if (['email', 'tel', 'file', 'radio', 'checkbox', 'url', 'number', 'date'].includes(type)) {
              return type;
            }
            return 'text';
          };

          // Extract options from select elements
          const extractSelectOptions = (el: Element): Array<{ value: string; label: string }> => {
            if (el.tagName.toLowerCase() !== 'select') return [];
            const options: Array<{ value: string; label: string }> = [];
            const optionEls = el.querySelectorAll('option');
            optionEls.forEach(opt => {
              const value = opt.getAttribute('value') || '';
              const label = opt.textContent?.trim() || value;
              // Skip empty placeholder options
              if (value || label) {
                options.push({ value, label });
              }
            });
            return options;
          };

          // Extract options from radio button groups
          const extractRadioOptions = (el: Element): Array<{ value: string; label: string }> => {
            if ((el as HTMLInputElement).type?.toLowerCase() !== 'radio') return [];
            const name = el.getAttribute('name');
            if (!name) return [];

            const options: Array<{ value: string; label: string }> = [];
            const radios = document.querySelectorAll(`input[type="radio"][name="${CSS.escape(name)}"]`);
            radios.forEach(radio => {
              const value = (radio as HTMLInputElement).value || '';
              // Try to find label for this specific radio
              const radioId = radio.getAttribute('id');
              let label = value;
              if (radioId) {
                const labelEl = document.querySelector(`label[for="${CSS.escape(radioId)}"]`);
                if (labelEl?.textContent?.trim()) {
                  label = labelEl.textContent.trim();
                }
              }
              // Try parent label
              const parentLabel = radio.closest('label');
              if (parentLabel?.textContent?.trim()) {
                const clone = parentLabel.cloneNode(true) as HTMLElement;
                clone.querySelectorAll('input').forEach(inp => inp.remove());
                label = clone.textContent?.trim() || label;
              }
              options.push({ value, label });
            });
            return options;
          };

          // Get all form elements
          const formElements = Array.from(
            document.querySelectorAll('input, textarea, select'),
          ).filter((el) => {
            const inputType = (el as HTMLInputElement).type?.toLowerCase();
            return !['hidden', 'submit', 'button', 'reset', 'image'].includes(inputType || '');
          });

          // Detect rich text editors and add them as virtual form elements
          const richTextEditors: Array<{
            element: Element;
            editorType: 'tinymce' | 'ckeditor' | 'quill' | 'draftjs' | 'contenteditable';
            label: string;
            selector: string;
          }> = [];

          // TinyMCE detection - look for tinymce editor containers
          const tinymceEditors = document.querySelectorAll('.tox-tinymce, .mce-tinymce, [data-tinymce-id]');
          tinymceEditors.forEach((editor, idx) => {
            // Find the associated textarea which usually has the ID
            const iframe = editor.querySelector('iframe');
            const textareaId = editor.getAttribute('data-tinymce-id') ||
                              editor.querySelector('textarea')?.getAttribute('id');
            let label = 'Rich Text';
            if (textareaId) {
              const labelEl = document.querySelector('label[for="' + CSS.escape(textareaId) + '"]');
              if (labelEl) label = labelEl.textContent?.trim() || label;
            }
            richTextEditors.push({
              element: editor,
              editorType: 'tinymce',
              label,
              selector: '.tox-tinymce:nth-of-type(' + (idx + 1) + '), .mce-tinymce:nth-of-type(' + (idx + 1) + ')',
            });
          });

          // CKEditor detection (both CKEditor 4 and 5)
          const ckeditorContainers = document.querySelectorAll('.cke, .ck-editor, [data-cke-widget-wrapper]');
          ckeditorContainers.forEach((editor, idx) => {
            let label = 'Rich Text';
            const textarea = editor.querySelector('textarea');
            if (textarea?.id) {
              const labelEl = document.querySelector('label[for="' + CSS.escape(textarea.id) + '"]');
              if (labelEl) label = labelEl.textContent?.trim() || label;
            }
            richTextEditors.push({
              element: editor,
              editorType: 'ckeditor',
              label,
              selector: '.cke:nth-of-type(' + (idx + 1) + '), .ck-editor:nth-of-type(' + (idx + 1) + ')',
            });
          });

          // Quill detection
          const quillEditors = document.querySelectorAll('.ql-container, [data-quill]');
          quillEditors.forEach((editor, idx) => {
            let label = 'Rich Text';
            // Quill usually has a toolbar sibling
            const parent = editor.parentElement;
            if (parent) {
              const precedingSibling = parent.previousElementSibling;
              if (precedingSibling?.tagName === 'LABEL') {
                label = precedingSibling.textContent?.trim() || label;
              }
            }
            richTextEditors.push({
              element: editor,
              editorType: 'quill',
              label,
              selector: '.ql-container:nth-of-type(' + (idx + 1) + ')',
            });
          });

          // Draft.js detection (React-based)
          const draftEditors = document.querySelectorAll('[data-editor], .DraftEditor-root, .public-DraftEditor-content');
          draftEditors.forEach((editor, idx) => {
            let label = 'Rich Text';
            richTextEditors.push({
              element: editor,
              editorType: 'draftjs',
              label,
              selector: '.DraftEditor-root:nth-of-type(' + (idx + 1) + '), [data-editor]:nth-of-type(' + (idx + 1) + ')',
            });
          });

          // Contenteditable elements (generic fallback for custom editors)
          // Only include if not already covered by specific editors above
          const contenteditables = document.querySelectorAll('[contenteditable="true"]');
          const richTextSelectors = new Set(richTextEditors.map(r => r.element));
          contenteditables.forEach((editor, idx) => {
            // Skip if it's part of a known editor or is very small (like inline edits)
            if (richTextSelectors.has(editor)) return;
            if (editor.closest('.tox-tinymce, .mce-tinymce, .cke, .ck-editor, .ql-container, .DraftEditor-root')) return;

            const rect = editor.getBoundingClientRect();
            // Only consider substantial contenteditable areas (likely to be text editors)
            if (rect.height < 50 || rect.width < 100) return;

            let label = 'Rich Text';
            const ariaLabel = editor.getAttribute('aria-label');
            if (ariaLabel) label = ariaLabel;

            richTextEditors.push({
              element: editor,
              editorType: 'contenteditable',
              label,
              selector: '[contenteditable="true"]:nth-of-type(' + (idx + 1) + ')',
            });
          });

          console.log('[FormInspector] Found ' + richTextEditors.length + ' rich text editors');

          // Track processed radio groups to avoid duplicates
          const processedRadioGroups = new Set<string>();

          // Track checkbox groups: if multiple checkboxes share the same name
          // or are grouped together (same parent fieldset/div with multiple checkboxes),
          // treat them as a checkboxGroup
          const checkboxesByName = new Map<string, Element[]>();
          formElements.forEach(el => {
            if ((el as HTMLInputElement).type?.toLowerCase() === 'checkbox') {
              const name = el.getAttribute('name') || '';
              if (name) {
                if (!checkboxesByName.has(name)) {
                  checkboxesByName.set(name, []);
                }
                checkboxesByName.get(name)!.push(el);
              }
            }
          });

          // Names of checkbox groups (more than one checkbox with same name)
          const checkboxGroupNames = new Set<string>();
          checkboxesByName.forEach((elements, name) => {
            if (elements.length > 1) {
              checkboxGroupNames.add(name);
            }
          });
          const processedCheckboxGroups = new Set<string>();

          // Extract options from checkbox groups (similar to radio)
          const extractCheckboxOptions = (el: Element): Array<{ value: string; label: string }> => {
            const name = el.getAttribute('name');
            if (!name || !checkboxGroupNames.has(name)) return [];

            const options: Array<{ value: string; label: string }> = [];
            const checkboxes = checkboxesByName.get(name) || [];
            checkboxes.forEach(checkbox => {
              const value = (checkbox as HTMLInputElement).value || '';
              const checkboxId = checkbox.getAttribute('id');
              let label = value;

              // Try to find label for this checkbox
              if (checkboxId) {
                const labelEl = document.querySelector('label[for="' + CSS.escape(checkboxId) + '"]');
                if (labelEl?.textContent?.trim()) {
                  label = labelEl.textContent.trim();
                }
              }
              // Try parent label
              const parentLabel = checkbox.closest('label');
              if (parentLabel?.textContent?.trim()) {
                const clone = parentLabel.cloneNode(true) as HTMLElement;
                clone.querySelectorAll('input').forEach(inp => inp.remove());
                const parentText = clone.textContent?.trim();
                if (parentText) label = parentText;
              }
              options.push({ value, label });
            });
            return options;
          };

          const fields = formElements.map((el, idx) => {
            const inputType = normalizeType(el);

            // For radio buttons, only process each group once
            if (inputType === 'radio') {
              const name = el.getAttribute('name');
              if (name && processedRadioGroups.has(name)) {
                return null; // Skip duplicate radio in same group
              }
              if (name) processedRadioGroups.add(name);
            }

            // For checkboxes that are part of a group, only process once
            if (inputType === 'checkbox') {
              const name = el.getAttribute('name');
              if (name && checkboxGroupNames.has(name)) {
                if (processedCheckboxGroups.has(name)) {
                  return null; // Skip duplicate checkbox in same group
                }
                processedCheckboxGroups.add(name);
              }
            }

            const name = el.getAttribute('name') || el.getAttribute('id') || `field_${idx}`;
            const { label, method } = findLabelWithMethod(el);
            const selector = buildSelector(el, idx);
            const required =
              el.hasAttribute('required') ||
              el.getAttribute('aria-required') === 'true' ||
              el.getAttribute('data-required') === 'true';
            const placeholder = el.getAttribute('placeholder') || undefined;

            // Extract hint from title, aria-description, or aria-describedby
            // aria-describedby can have multiple space-separated IDs
            let hint: string | undefined;
            if (el.getAttribute('title')) {
              hint = el.getAttribute('title') || undefined;
            } else if (el.getAttribute('aria-description')) {
              hint = el.getAttribute('aria-description') || undefined;
            } else {
              const describedBy = el.getAttribute('aria-describedby');
              if (describedBy) {
                // Split by space and get text from each element
                const ids = describedBy.split(/\s+/).filter(id => id && !id.includes('-error') && !id.includes('-help'));
                const texts = ids
                  .map(id => document.getElementById(id)?.textContent?.trim())
                  .filter(t => t && t.length > 0 && t.length < 500);
                hint = texts.length > 0 ? texts.join(' ') : undefined;
              }
            }

            // Determine if this checkbox is part of a checkbox group
            let finalType = inputType;
            if (inputType === 'checkbox') {
              const checkboxName = el.getAttribute('name');
              if (checkboxName && checkboxGroupNames.has(checkboxName)) {
                finalType = 'checkboxGroup';
              }
            }

            // Get options for select, multiSelect, radio, and checkboxGroup fields
            let options: Array<{ value: string; label: string }> | undefined;
            if (finalType === 'select' || finalType === 'multiSelect') {
              options = extractSelectOptions(el);
            } else if (finalType === 'radio') {
              options = extractRadioOptions(el);
            } else if (finalType === 'checkboxGroup') {
              options = extractCheckboxOptions(el);
            }

            // Get accept attribute for file inputs
            const accept = finalType === 'file' ? el.getAttribute('accept') || undefined : undefined;

            // Get maxLength for text inputs
            const maxLength = (el as HTMLInputElement).maxLength > 0
              ? (el as HTMLInputElement).maxLength
              : undefined;

            // Log field detection for debugging (visible in browser console during inspect)
            console.log(`[FormInspector] Field ${idx}: name="${name}", label="${label}", method="${method}", type="${finalType}"`);

            return {
              name,
              label: label || name,  // Fall back to name if no label found
              selector,
              required,
              placeholder,
              hint,
              type: finalType,
              options: options?.length ? options : undefined,
              accept,
              maxLength,
              labelDetectionMethod: method,
              editorType: undefined as string | undefined,  // For richText fields only
            };
          }).filter(Boolean);  // Remove null entries (duplicate radios/checkboxGroups)

          // Add rich text editors as fields
          richTextEditors.forEach((rte, idx) => {
            const fieldName = rte.element.getAttribute('id') ||
                             rte.element.getAttribute('name') ||
                             'richtext_' + idx;

            fields.push({
              name: fieldName,
              label: rte.label,
              type: 'richText',
              required: false,  // Hard to detect for rich text
              selector: rte.selector,
              placeholder: undefined,
              hint: undefined,
              options: undefined,
              accept: undefined,
              maxLength: undefined,
              editorType: rte.editorType,
              labelDetectionMethod: 'richtext-container',
            });
          });

          const submitButton = (() => {
            const submitEl =
              document.querySelector('button[type="submit"]') ||
              document.querySelector('input[type="submit"]');
            if (!submitEl) return null;
            const text = (submitEl as HTMLButtonElement).innerText ||
              (submitEl as HTMLInputElement).value || 'Submit';
            const idx = Array.from(
              document.querySelectorAll('button, input[type="submit"]'),
            ).indexOf(submitEl);
            const selector = submitEl.id
              ? `#${escapeCss(submitEl.id)}`
              : submitEl.getAttribute('type') === 'submit'
                ? `${submitEl.tagName.toLowerCase()}[type="submit"]:nth-of-type(${idx + 1})`
                : `${submitEl.tagName.toLowerCase()}:nth-of-type(${idx + 1})`;
            return { selector, text: text.trim() };
          })();

          const requiresCaptcha = Boolean(
            document.querySelector(
              'iframe[src*="recaptcha"], .g-recaptcha, [data-sitekey], iframe[src*="hcaptcha"]',
            ),
          );

          return { fields, submitButton, requiresCaptcha };
        })) as {
          fields: FormField[];
          submitButton: any;
          requiresCaptcha: boolean;
        };
      };

      const attemptsMade: string[] = [];
      attemptsMade.push(...cookieActions);
      let schema = { fields: [] as FormField[], submitButton: null, requiresCaptcha: false };

      // ===== PHASE 0: Greenhouse-specific handling =====
      if (isGreenhouse) {
        this.logger.log('Phase 0: Greenhouse-specific application flow...');
        attemptsMade.push('Phase 0: Greenhouse-specific handling');

        const greenhouseActions = await this.handleGreenhouseApplication(page, url);
        attemptsMade.push(...greenhouseActions);

        // Wait for form to render after Greenhouse-specific actions
        await this.waitForSPAContent(page, 5000);

        schema = this.removeNoiseFields(await extractFormSchema(), 'Phase 0 (GH)');
        if (this.hasMeaningfulForm(schema.fields)) {
          this.logger.log(`Found ${schema.fields.length} fields after Greenhouse handling`);
        } else {
          // Not enough to trust; continue to next phases
          this.logger.log(`Phase 0 fields insufficient (${schema.fields.length}), continuing to next phases...`);
          schema = { fields: [], submitButton: schema.submitButton, requiresCaptcha: schema.requiresCaptcha };
        }
      }

      // ===== PHASE 1: Initial scan after page load =====
      if (schema.fields.length === 0) {
        this.logger.log('Phase 1: Initial form field scan...');
        attemptsMade.push('Phase 1: Initial scan after page load');
        schema = this.removeNoiseFields(await extractFormSchema(), 'Phase 1 initial scan');

        if (this.hasMeaningfulForm(schema.fields)) {
          this.logger.log(`Found ${schema.fields.length} fields in initial scan`);
        } else {
          this.logger.log(`Phase 1 fields insufficient (${schema.fields.length}), continuing...`);
          schema = { fields: [], submitButton: schema.submitButton, requiresCaptcha: schema.requiresCaptcha };
        }
      }

      // ===== PHASE 2: Try clicking Apply buttons FIRST (before scroll) =====
      if (schema.fields.length === 0) {
        this.logger.log('Phase 2: Looking for Apply buttons before scrolling...');
        attemptsMade.push('Phase 2: Click Apply buttons (pre-scroll)');

        const { actions: applyActions, urlChanged, newPage } = await this.tryClickApplyButtons(page);
        attemptsMade.push(...applyActions);

        if (newPage) {
          page = newPage;
          await page.setUserAgent(
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          ).catch(() => null);
          await page.setViewport({ width: 1920, height: 1080 }).catch(() => null);
        }

        // If URL changed, wait for new page to load
        if (urlChanged) {
          await this.waitForSPAContent(page, 5000);
        } else {
          // Wait for any animations/transitions
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }

        // Check for modals that might have appeared
        const modalActions = await this.checkForFormModals(page);
        attemptsMade.push(...modalActions);

        schema = this.removeNoiseFields(await extractFormSchema(), 'Phase 2 pre-scroll apply click');
        if (this.hasMeaningfulForm(schema.fields)) {
          this.logger.log(`Found ${schema.fields.length} fields after clicking Apply buttons`);
        } else {
          this.logger.log(`Phase 2 fields insufficient (${schema.fields.length}), continuing...`);
          schema = { fields: [], submitButton: schema.submitButton, requiresCaptcha: schema.requiresCaptcha };
        }
      }

      // ===== PHASE 3: Scroll page to reveal hidden content =====
      if (schema.fields.length === 0) {
        this.logger.log('Phase 3: Scrolling page to reveal hidden content...');
        attemptsMade.push('Phase 3: Scroll page to bottom');

        await this.scrollPageToBottom(page);
        await new Promise((resolve) => setTimeout(resolve, 1000));

        schema = this.removeNoiseFields(await extractFormSchema(), 'Phase 3 post-scroll');
        if (this.hasMeaningfulForm(schema.fields)) {
          this.logger.log(`Found ${schema.fields.length} fields after scrolling`);
        } else {
          this.logger.log(`Phase 3 fields insufficient (${schema.fields.length}), continuing...`);
          schema = { fields: [], submitButton: schema.submitButton, requiresCaptcha: schema.requiresCaptcha };
        }
      }

      // ===== PHASE 4: Try Apply buttons again after scroll =====
      if (schema.fields.length === 0) {
        this.logger.log('Phase 4: Looking for Apply buttons after scrolling...');
        attemptsMade.push('Phase 4: Click Apply buttons (post-scroll)');

        const { actions: applyActions, urlChanged, newPage } = await this.tryClickApplyButtons(page);
        attemptsMade.push(...applyActions);

        if (newPage) {
          page = newPage;
          await page.setUserAgent(
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          ).catch(() => null);
          await page.setViewport({ width: 1920, height: 1080 }).catch(() => null);
        }

        if (urlChanged) {
          await this.waitForSPAContent(page, 5000);
        } else {
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }

        // Scroll again to find form that may have been revealed
        await this.scrollPageToBottom(page);
        await new Promise((resolve) => setTimeout(resolve, 1000));

        schema = this.removeNoiseFields(await extractFormSchema(), 'Phase 4 post-scroll apply click');
        if (this.hasMeaningfulForm(schema.fields)) {
          this.logger.log(`Found ${schema.fields.length} fields after post-scroll Apply click`);
        } else {
          this.logger.log(`Phase 4 fields insufficient (${schema.fields.length}), continuing...`);
          schema = { fields: [], submitButton: schema.submitButton, requiresCaptcha: schema.requiresCaptcha };
        }
      }

      // ===== PHASE 5: Try clicking tabs/navigation that might lead to forms =====
      if (schema.fields.length === 0) {
        this.logger.log('Phase 5: Looking for form tabs/sections...');
        attemptsMade.push('Phase 5: Click form tabs');

        const tabActions = await this.tryClickFormTabs(page);
        attemptsMade.push(...tabActions);

        await new Promise((resolve) => setTimeout(resolve, 1500));
        schema = this.removeNoiseFields(await extractFormSchema(), 'Phase 5 tabs');

        if (this.hasMeaningfulForm(schema.fields)) {
          this.logger.log(`Found ${schema.fields.length} fields after clicking tabs`);
        } else {
          this.logger.log(`Phase 5 fields insufficient (${schema.fields.length}), continuing...`);
          schema = { fields: [], submitButton: schema.submitButton, requiresCaptcha: schema.requiresCaptcha };
        }
      }

      // ===== PHASE 6: Check for iframes containing forms =====
      if (schema.fields.length === 0) {
        this.logger.log('Phase 6: Checking for forms inside iframes...');
        attemptsMade.push('Phase 6: Check iframes for forms');

        try {
          // Try to find and switch to iframe with form fields
          const frames = page.frames();
          for (const frame of frames) {
            if (frame === page.mainFrame()) continue;

            try {
              const frameFields = await frame.evaluate(() => {
                const formElements = Array.from(
                  document.querySelectorAll('input, textarea, select'),
                ).filter((el) => {
                  const inputType = (el as HTMLInputElement).type?.toLowerCase();
                  return !['hidden', 'submit', 'button', 'reset'].includes(inputType || '');
                });
                return formElements.length;
              });

              if (frameFields > 0) {
                this.logger.log(`Found ${frameFields} fields in iframe`);
                attemptsMade.push(`Found ${frameFields} fields in iframe`);

                // Extract form schema from iframe
                const iframeSchema = await frame.evaluate(() => {
                  const escapeCss = (value: string) =>
                    value.replace(/([ #;?%&,.+*~\\:'"!^$\[\]\(\)=>|/@])/g, '\\$1');

                  const formElements = Array.from(
                    document.querySelectorAll('input, textarea, select'),
                  ).filter((el) => {
                    const inputType = (el as HTMLInputElement).type?.toLowerCase();
                    return !['hidden', 'submit', 'button', 'reset'].includes(inputType || '');
                  });

                  return formElements.map((el, idx) => ({
                    name: el.getAttribute('name') || el.getAttribute('id') || `field_${idx}`,
                    label: el.getAttribute('aria-label') || el.getAttribute('placeholder') || '',
                    selector: el.getAttribute('name')
                      ? `${el.tagName.toLowerCase()}[name="${escapeCss(el.getAttribute('name')!)}"]`
                      : `${el.tagName.toLowerCase()}:nth-of-type(${idx + 1})`,
                    required: el.hasAttribute('required'),
                    type: el.tagName.toLowerCase() === 'textarea' ? 'textarea'
                      : el.tagName.toLowerCase() === 'select' ? 'select'
                      : (el as HTMLInputElement).type || 'text',
                  }));
                });

                if (iframeSchema.length > 0) {
                  schema.fields = iframeSchema as FormField[];
                  attemptsMade.push(`Extracted ${iframeSchema.length} fields from iframe`);
                  schema = this.removeNoiseFields(schema, 'Phase 6 iframe');
                  if (this.hasMeaningfulForm(schema.fields)) {
                    this.logger.log(`Found ${schema.fields.length} fields in iframe`);
                    break;
                  } else {
                    this.logger.log(`Iframe fields insufficient (${schema.fields.length}), continuing...`);
                    schema = { fields: [], submitButton: schema.submitButton, requiresCaptcha: schema.requiresCaptcha };
                  }
                }
              }
            } catch {
              // Cross-origin iframe or other error, continue
            }
          }
        } catch {
          // Iframe check failed
        }
      }

      // ===== PHASE 6b: Direct Greenhouse embed fallback =====
      if (schema.fields.length === 0 && atsType === AtsType.GREENHOUSE) {
        this.logger.log('Phase 6b: Greenhouse embed fallback...');
        attemptsMade.push('Phase 6b: Greenhouse embed fallback');

        const embedUrl = await this.resolveGreenhouseEmbedUrl(page, url);
        if (embedUrl) {
          try {
            await page.goto(embedUrl, { waitUntil: 'networkidle2', timeout: 60000 });
            await this.waitForSPAContent(page, 8000);
            schema = this.removeNoiseFields(await extractFormSchema(), 'Phase 6b GH embed');
            if (this.hasMeaningfulForm(schema.fields)) {
              this.logger.log(`Found ${schema.fields.length} fields via GH embed`);
            } else {
              this.logger.log(`GH embed fields insufficient (${schema.fields.length}), continuing...`);
              schema = { fields: [], submitButton: schema.submitButton, requiresCaptcha: schema.requiresCaptcha };
            }
          } catch (e) {
            this.logger.warn(`GH embed fallback failed: ${e.message}`);
          }
        } else {
          this.logger.warn('GH embed fallback skipped: no embed URL found');
        }
      }

      // ===== PHASE 7: Final retry with extended wait for slow-loading SPAs =====
      if (schema.fields.length === 0) {
        this.logger.log('Phase 7: Final retry with extended wait...');
        attemptsMade.push('Phase 7: Extended wait retry');

        // Wait longer for very slow SPAs
        await new Promise((resolve) => setTimeout(resolve, 5000));
        await this.waitForSPAContent(page, 10000);

        schema = this.removeNoiseFields(await extractFormSchema(), 'Phase 7 extended wait');
        if (this.hasMeaningfulForm(schema.fields)) {
          this.logger.log(`Found ${schema.fields.length} fields after extended wait`);
        }
      }

      // ===== Get additional debug info =====
      const pageTitle = await page.title();
      const formContainersFound = await page.evaluate(() => {
        return document.querySelectorAll('form, [role="form"], .application-form, #apply-form, [class*="application"]').length;
      });

      // ===== FAILURE: Take screenshot and log for debugging =====
      if (schema.fields.length === 0) {
        this.logger.warn('No form fields found after all attempts. Capturing debug info...');
        attemptsMade.push('FAILED: No form fields found after all phases');

        // Take screenshot for debugging
        try {
          const screenshotDir = path.join(process.cwd(), 'debug-screenshots');
          if (!fs.existsSync(screenshotDir)) {
            fs.mkdirSync(screenshotDir, { recursive: true });
          }
          const screenshotPath = path.join(
            screenshotDir,
            `form-inspect-fail-${Date.now()}.png`,
          );
          await page.screenshot({ path: screenshotPath, fullPage: true });
          this.logger.log(`Debug screenshot saved: ${screenshotPath}`);
          attemptsMade.push(`Screenshot saved: ${screenshotPath}`);
        } catch (e) {
          this.logger.warn(`Failed to save screenshot: ${e.message}`);
        }

        // Log page structure for debugging
        const pageStructure = await page.evaluate(() => {
          const forms = document.querySelectorAll('form');
          const buttons = document.querySelectorAll('button, a.btn, [role="button"]');
          return {
            formCount: forms.length,
            buttonTexts: Array.from(buttons).slice(0, 10).map((b) => (b as HTMLElement).textContent?.trim().slice(0, 50)),
            bodyClasses: document.body.className,
            hasRecaptcha: !!document.querySelector('iframe[src*="recaptcha"], .g-recaptcha'),
          };
        });
        this.logger.log(`Page structure: ${JSON.stringify(pageStructure)}`);

        throw new Error(
          `No form fields detected after ${attemptsMade.length} attempts. ` +
          `Page title: "${pageTitle}", Form containers: ${formContainersFound}, ` +
          `Attempts: ${attemptsMade.slice(-3).join(' -> ')}`
        );
      }

      const result: FormSchema = {
        url,
        atsType,
        fields: schema.fields,
        submitButton: schema.submitButton,
        requiresCaptcha: schema.requiresCaptcha,
        inspectedAt: new Date().toISOString(),
        debugInfo: {
          attemptsMade,
          pageTitle,
          formContainersFound,
        },
      };

      // Log detailed field detection results for debugging
      this.logger.log(`\n========== FORM FIELD DETECTION RESULTS ==========`);
      this.logger.log(`URL: ${url}`);
      this.logger.log(`ATS Type: ${atsType || 'unknown'}`);
      this.logger.log(`Total Fields: ${result.fields.length}`);
      this.logger.log(`---`);

      // Count detection methods
      const methodCounts: Record<string, number> = {};
      const genericLabelFields: string[] = [];

      for (const field of result.fields) {
        const method = field.labelDetectionMethod || 'unknown';
        methodCounts[method] = (methodCounts[method] || 0) + 1;

        // Track fields with generic labels (potential issues)
        if (field.label.match(/^field_\d+$/i) || field.label === field.name) {
          genericLabelFields.push(`${field.name} (method: ${method})`);
        }

        this.logger.log(
          `Field: "${field.label}" | Type: ${field.type} | Method: ${method} | ` +
          `Required: ${field.required} | Selector: ${field.selector}` +
          (field.options ? ` | Options: ${field.options.length}` : '')
        );
      }

      this.logger.log(`---`);
      this.logger.log(`Detection Method Summary:`);
      Object.entries(methodCounts)
        .sort((a, b) => b[1] - a[1])
        .forEach(([method, count]) => {
          this.logger.log(`  ${method}: ${count} fields`);
        });

      if (genericLabelFields.length > 0) {
        this.logger.warn(`⚠️ Fields with generic labels (need review):`);
        genericLabelFields.forEach(f => this.logger.warn(`  - ${f}`));
      }

      this.logger.log(`=================================================\n`);

      this.logger.log(
        `Form inspection finished (${result.fields.length} fields, ${attemptsMade.length} attempts, ${Date.now() - start}ms)`,
      );
      return result;
    } catch (error) {
      this.logger.error(`Form inspection failed for ${url}: ${error.message}`);
      throw error;
    } finally {
      await page.close().catch(() => null);
    }
  }
}
