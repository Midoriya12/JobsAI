# JobsAI "Last-Mile Human" Implementation Guide

## ✅ What's Been Completed

### 1. Architecture Documentation
- **File:** `ARCHITECTURE_UPGRADE.md`
- **Content:** Complete architectural design, database schema, service specifications, API endpoints, and developer guides
- **Status:** ✅ DONE

### 2. Database Schema Updates
- **File:** `backend/prisma/schema.prisma`
- **Changes Made:**
  - ✅ Added Q&A fields to `User` model (qnaWhyThisRole, qnaTellMeAboutYourself, etc.)
  - ✅ Added `visaSponsorshipNeeded` and `openToRelocation` to `User`
  - ✅ Added `companyId` to `Job` model (nullable for backward compat)
  - ✅ Added `draft` relation to `Application` model
  - ✅ Extended `ApplicationStatus` enum with new states (CREATED, PREPARING, READY_TO_APPLY, USER_OPENED_FORM)
  - ✅ Created `Company` model with ATS metadata
  - ✅ Created `ApplicationDraft` model for storing prepared forms
  - ✅ Created `AtsType` enum (GREENHOUSE, LEVER, WORKDAY, ASHBY, etc.)

---

## 🚀 Next Steps - What YOU Need to Implement

### PHASE 1: Database Migration (15 minutes)

**Run the Prisma migration to apply schema changes:**

```bash
cd backend
npx prisma migrate dev --name add-last-mile-human-support
npx prisma generate
```

**Verify migration:**
```bash
npx prisma studio
# Check that new tables (Company, ApplicationDraft) exist
# Check that new fields exist in User and Job tables
```

---

### PHASE 2: Implement Services (2-3 days)

#### Service 1: Company Seeding Service

**File to create:** `backend/src/job/company-seeding.service.ts`

**Purpose:** Seed companies and detect ATS types.

**Implementation:**

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export enum AtsType {
  GREENHOUSE = 'GREENHOUSE',
  LEVER = 'LEVER',
  WORKDAY = 'WORKDAY',
  ASHBY = 'ASHBY',
  UNKNOWN = 'UNKNOWN',
}

interface CompanySeed {
  name: string;
  careersUrl: string;
  atsType?: AtsType;
  greenhouseBoard?: string;
  leverSite?: string;
  workdayTenant?: string;
  ashbyOrgId?: string;
}

@Injectable()
export class CompanySeedingService {
  private readonly logger = new Logger(CompanySeedingService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Detects ATS type from careers URL
   */
  detectAtsType(careersUrl: string): AtsType {
    const url = careersUrl.toLowerCase();

    if (url.includes('greenhouse.io') || url.includes('boards.greenhouse')) {
      return AtsType.GREENHOUSE;
    }
    if (url.includes('lever.co') || url.includes('jobs.lever')) {
      return AtsType.LEVER;
    }
    if (url.includes('myworkdayjobs.com') || url.includes('workday')) {
      return AtsType.WORKDAY;
    }
    if (url.includes('ashbyhq.com')) {
      return AtsType.ASHBY;
    }

    return AtsType.UNKNOWN;
  }

  /**
   * Seed initial companies
   */
  async seedCompanies(companies: CompanySeed[]) {
    this.logger.log(`Seeding ${companies.length} companies...`);

    for (const company of companies) {
      const atsType = company.atsType || this.detectAtsType(company.careersUrl);

      try {
        await this.prisma.company.upsert({
          where: { name: company.name },
          update: {
            careersUrl: company.careersUrl,
            atsType,
            greenhouseBoard: company.greenhouseBoard,
            leverSite: company.leverSite,
            workdayTenant: company.workdayTenant,
            ashbyOrgId: company.ashbyOrgId,
          },
          create: {
            name: company.name,
            careersUrl: company.careersUrl,
            atsType,
            greenhouseBoard: company.greenhouseBoard,
            leverSite: company.leverSite,
            workdayTenant: company.workdayTenant,
            ashbyOrgId: company.ashbyOrgId,
          },
        });

        this.logger.log(`✓ Seeded: ${company.name} (${atsType})`);
      } catch (error) {
        this.logger.error(`✗ Failed to seed ${company.name}:`, error.message);
      }
    }

    this.logger.log('Seeding complete!');
  }
}
```

**Seed data file:** `backend/src/job/seed-data-companies.ts`

```typescript
import { CompanySeed } from './company-seeding.service';

export const INITIAL_COMPANIES: CompanySeed[] = [
  // FAANG
  { name: 'Google', careersUrl: 'https://careers.google.com' },
  { name: 'Meta', careersUrl: 'https://www.metacareers.com' },
  { name: 'Amazon', careersUrl: 'https://amazon.jobs' },
  { name: 'Apple', careersUrl: 'https://jobs.apple.com' },
  { name: 'Netflix', careersUrl: 'https://jobs.netflix.com' },

  // Top Tech - Greenhouse
  { name: 'OpenAI', careersUrl: 'https://boards.greenhouse.io/openai', greenhouseBoard: 'openai' },
  { name: 'Stripe', careersUrl: 'https://boards.greenhouse.io/stripe', greenhouseBoard: 'stripe' },
  { name: 'Databricks', careersUrl: 'https://boards.greenhouse.io/databricks', greenhouseBoard: 'databricks' },
  { name: 'Datadog', careersUrl: 'https://boards.greenhouse.io/datadog', greenhouseBoard: 'datadog' },
  { name: 'Discord', careersUrl: 'https://boards.greenhouse.io/discord', greenhouseBoard: 'discord' },
  { name: 'Plaid', careersUrl: 'https://boards.greenhouse.io/plaid', greenhouseBoard: 'plaid' },
  { name: 'Coinbase', careersUrl: 'https://boards.greenhouse.io/coinbase', greenhouseBoard: 'coinbase' },
  { name: 'Robinhood', careersUrl: 'https://boards.greenhouse.io/robinhood', greenhouseBoard: 'robinhood' },
  { name: 'Notion', careersUrl: 'https://boards.greenhouse.io/notion', greenhouseBoard: 'notion' },
  { name: 'Rippling', careersUrl: 'https://boards.greenhouse.io/rippling', greenhouseBoard: 'rippling' },
  { name: 'Asana', careersUrl: 'https://boards.greenhouse.io/asana', greenhouseBoard: 'asana' },
  { name: 'Brex', careersUrl: 'https://boards.greenhouse.io/brex', greenhouseBoard: 'brex' },
  { name: 'Ramp', careersUrl: 'https://boards.greenhouse.io/ramp', greenhouseBoard: 'ramp' },
  { name: 'Mercury', careersUrl: 'https://boards.greenhouse.io/mercury', greenhouseBoard: 'mercury' },
  { name: 'DoorDash', careersUrl: 'https://boards.greenhouse.io/doordash', greenhouseBoard: 'doordash' },

  // Top Tech - Lever
  { name: 'Figma', careersUrl: 'https://jobs.lever.co/figma', leverSite: 'figma' },
  { name: 'Affirm', careersUrl: 'https://jobs.lever.co/affirm', leverSite: 'affirm' },
  { name: 'Instacart', careersUrl: 'https://jobs.lever.co/instacart', leverSite: 'instacart' },
  { name: 'Chime', careersUrl: 'https://jobs.lever.co/chime', leverSite: 'chime' },

  // Add 100+ more companies here...
  // See ARCHITECTURE_UPGRADE.md for full list
];
```

**CLI command to run seeding:** `backend/src/job/seed-companies.command.ts`

```typescript
import { Command, CommandRunner } from 'nest-commander';
import { CompanySeedingService } from './company-seeding.service';
import { INITIAL_COMPANIES } from './seed-data-companies';

@Command({ name: 'seed:companies', description: 'Seed initial companies' })
export class SeedCompaniesCommand extends CommandRunner {
  constructor(private seedingService: CompanySeedingService) {
    super();
  }

  async run(): Promise<void> {
    await this.seedingService.seedCompanies(INITIAL_COMPANIES);
  }
}
```

**Run seeding:**
```bash
npm run start:dev -- seed:companies
```

---

#### Service 2: Form Inspector Service

**File to create:** `backend/src/automation/form-inspector.service.ts`

**Purpose:** Analyze job application forms WITHOUT filling them.

**Implementation:**

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { Page } from 'puppeteer';
import { PuppeteerService } from './puppeteer.service';

export interface FormField {
  name: string;
  label: string;
  type: string; // 'text', 'email', 'file', 'textarea', 'select', 'radio', 'checkbox'
  required: boolean;
  selector: string;
  placeholder?: string;
  options?: string[]; // For select/radio
}

export interface FormSchema {
  fields: FormField[];
  submitButtonSelector?: string;
}

@Injectable()
export class FormInspectorService {
  private readonly logger = new Logger(FormInspectorService.name);

  constructor(private puppeteerService: PuppeteerService) {}

  /**
   * Inspect form structure at given URL
   */
  async inspectForm(jobUrl: string): Promise<FormSchema> {
    this.logger.log(`Inspecting form at: ${jobUrl}`);

    const browser = await this.puppeteerService.getBrowser();
    const page = await browser.newPage();

    try {
      await page.goto(jobUrl, { waitUntil: 'networkidle2', timeout: 30000 });

      // Wait for form elements to load
      await page.waitForSelector('input, textarea, select', { timeout: 10000 });

      // Extract form structure
      const fields = await page.evaluate(() => {
        const formFields: FormField[] = [];

        // Helper to find label for an input
        const findLabel = (input: Element): string => {
          // Try associated label by ID
          if (input.id) {
            const label = document.querySelector(`label[for="${input.id}"]`);
            if (label) return label.textContent?.trim() || '';
          }

          // Try parent label
          const parentLabel = input.closest('label');
          if (parentLabel) {
            return parentLabel.textContent?.replace(input.textContent || '', '').trim() || '';
          }

          // Try preceding label sibling
          let prev = input.previousElementSibling;
          while (prev) {
            if (prev.tagName === 'LABEL') {
              return prev.textContent?.trim() || '';
            }
            prev = prev.previousElementSibling;
          }

          // Fallback to name or ID
          return (input as HTMLInputElement).name || input.id || 'Unknown';
        };

        // Helper to generate CSS selector
        const getSelector = (element: Element): string => {
          if (element.id) return `#${element.id}`;
          if ((element as HTMLElement).name) return `[name="${(element as HTMLElement).name}"]`;
          return element.tagName.toLowerCase();
        };

        // Extract inputs
        document.querySelectorAll('input, textarea, select').forEach((input) => {
          const type = (input as HTMLInputElement).type || input.tagName.toLowerCase();

          // Skip hidden and submit buttons
          if (type === 'hidden' || type === 'submit') return;

          formFields.push({
            name: (input as HTMLInputElement).name || input.id,
            label: findLabel(input),
            type,
            required: input.hasAttribute('required'),
            selector: getSelector(input),
            placeholder: (input as HTMLInputElement).placeholder,
          });
        });

        return formFields;
      });

      this.logger.log(`Found ${fields.length} form fields`);

      return { fields };
    } catch (error) {
      this.logger.error(`Failed to inspect form: ${error.message}`);
      throw error;
    } finally {
      await page.close();
    }
  }
}
```

---

#### Service 3: Orchestrator Agent Service

**File to create:** `backend/src/automation/orchestrator-agent.service.ts`

**Purpose:** Prepare application drafts using LLM.

**Implementation outline:**

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { AIAgentService } from './ai-agent.service';
import { FormInspectorService, FormSchema } from './form-inspector.service';
import { PrismaService } from '../prisma/prisma.service';
import { User, Job } from '@prisma/client';

@Injectable()
export class OrchestratorAgentService {
  private readonly logger = new Logger(OrchestratorAgentService.name);

  constructor(
    private aiAgent: AIAgentService,
    private formInspector: FormInspectorService,
    private prisma: PrismaService,
  ) {}

  /**
   * Prepare application draft for a job
   */
  async prepareDraft(applicationId: string) {
    this.logger.log(`Preparing draft for application: ${applicationId}`);

    // Load application with user and job
    const application = await this.prisma.application.findUnique({
      where: { id: applicationId },
      include: { user: true, job: true },
    });

    if (!application) {
      throw new Error('Application not found');
    }

    try {
      // Step 1: Inspect form
      const formSchema = await this.formInspector.inspectForm(application.job.url);

      // Step 2: Generate field values with LLM
      const fieldValues = await this.generateFieldValues(
        application.user,
        application.job,
        formSchema,
      );

      // Step 3: Save draft
      await this.prisma.applicationDraft.create({
        data: {
          applicationId: application.id,
          formSchema: formSchema as any,
          fieldValues: fieldValues as any,
        },
      });

      // Step 4: Update application status
      await this.prisma.application.update({
        where: { id: application.id },
        data: { status: 'READY_TO_APPLY' },
      });

      this.logger.log(`✓ Draft prepared for application: ${applicationId}`);
    } catch (error) {
      this.logger.error(`Failed to prepare draft: ${error.message}`);

      await this.prisma.application.update({
        where: { id: application.id },
        data: {
          status: 'FAILED',
          errorMessage: `Draft preparation failed: ${error.message}`,
        },
      });

      throw error;
    }
  }

  /**
   * Generate field values using LLM
   */
  private async generateFieldValues(
    user: User,
    job: Job,
    formSchema: FormSchema,
  ): Promise<Record<string, string>> {
    const prompt = this.constructPrompt(user, job, formSchema);

    // Call LLM (Claude or OpenAI)
    const response = await this.aiAgent.callLLM(prompt);

    // Parse LLM response as JSON
    const fieldValues = JSON.parse(response);

    return fieldValues;
  }

  /**
   * Construct LLM prompt
   */
  private constructPrompt(user: User, job: Job, formSchema: FormSchema): string {
    return `
You are helping a user apply to a job. You must map their profile to the application form fields.

**User Profile:**
- Name: ${user.name}
- Email: ${user.email}
- Phone: ${user.phone || 'Not provided'}
- LinkedIn: ${user.linkedinUrl || 'Not provided'}
- GitHub: ${user.githubUrl || 'Not provided'}
- Portfolio: ${user.portfolioUrl || 'Not provided'}
- Current Company: ${user.currentCompany || 'Not provided'}
- Current Title: ${user.currentTitle || 'Not provided'}
- Target Role: ${user.targetRole}
- Experience Level: ${user.experienceLevel}
- Years of Experience: ${user.yearsExperience}
- Skills: ${user.skills.join(', ')}
- Education: ${user.education || 'Not provided'}
- Work Authorization: ${user.workAuthorization}
- Visa Sponsorship Needed: ${user.visaSponsorshipNeeded ? 'Yes' : 'No'}
- Willing to Relocate: ${user.willingToRelocate ? 'Yes' : 'No'}
- Preferred Locations: ${user.preferredLocations.join(', ')}
- Salary Expectation: ${user.salaryExpectation ? '$' + user.salaryExpectation : 'Not specified'}

**Generic Q&A Answers:**
- Why this role: ${user.qnaWhyThisRole || 'Not provided'}
- Tell me about yourself: ${user.qnaTellMeAboutYourself || 'Not provided'}
- Strengths: ${user.qnaStrengths || 'Not provided'}
- Project highlight: ${user.qnaProjectHighlight || 'Not provided'}
- Career goals: ${user.qnaCareerGoals || 'Not provided'}

**Job Details:**
- Title: ${job.title}
- Company: ${job.company}
- Location: ${job.location}
- Description: ${job.description.substring(0, 1000)}...

**Application Form Fields:**
${JSON.stringify(formSchema.fields, null, 2)}

**Instructions:**
1. Map each form field to profile data or generate appropriate answers
2. For open-ended questions (textarea), use user's generic Q&A or generate personalized answers based on job + profile
3. For legal/eligibility fields (work authorization, visa), use EXACT profile values - DO NOT fabricate
4. For resume uploads, use: "__RESUME_FILE__"
5. For fields you're unsure about, use: "__NEEDS_USER_INPUT__"
6. Be concise but professional in all answers

**Output Format:**
Return ONLY a valid JSON object where keys are field names and values are the answers.
Example:
{
  "full_name": "John Doe",
  "email": "john@example.com",
  "why_this_role": "I am excited about...",
  "resume": "__RESUME_FILE__"
}
    `.trim();
  }
}
```

**Note:** You'll need to add a `callLLM()` method to your existing `AIAgentService` or use OpenAI directly.

---

### PHASE 3: Update API Endpoints (1 day)

**File to update:** `backend/src/job/job.controller.ts`

**Add these new endpoints:**

```typescript
// POST /jobs/:jobId/swipe-right
@Post(':jobId/swipe-right')
@UseGuards(JwtAuthGuard)
async swipeRight(
  @Param('jobId') jobId: string,
  @Request() req,
) {
  const userId = req.user.id;

  // Create swipe record
  await this.prisma.userJobSwipe.create({
    data: {
      userId,
      jobId,
      direction: 'RIGHT',
    },
  });

  // Create application with CREATED status
  const application = await this.prisma.application.create({
    data: {
      userId,
      jobId,
      status: 'CREATED',
    },
  });

  // Enqueue background job to prepare draft
  await this.automationService.queuePrepareApplication(application.id);

  return {
    message: 'Application saved. Preparing draft in background.',
    applicationId: application.id,
  };
}

// GET /applications/:id/draft
@Get('applications/:id/draft')
@UseGuards(JwtAuthGuard)
async getDraft(@Param('id') id: string, @Request() req) {
  const draft = await this.prisma.applicationDraft.findUnique({
    where: { applicationId: id },
    include: {
      application: {
        include: { job: true, user: true },
      },
    },
  });

  if (!draft) {
    throw new NotFoundException('Draft not found');
  }

  // Verify ownership
  if (draft.application.userId !== req.user.id) {
    throw new ForbiddenException('Access denied');
  }

  return {
    jobUrl: draft.application.job.url,
    formSchema: draft.formSchema,
    fieldValues: draft.fieldValues,
  };
}

// PATCH /applications/:id/status
@Patch('applications/:id/status')
@UseGuards(JwtAuthGuard)
async updateStatus(
  @Param('id') id: string,
  @Body() body: { status: string },
  @Request() req,
) {
  const application = await this.prisma.application.findUnique({
    where: { id },
  });

  if (!application) {
    throw new NotFoundException('Application not found');
  }

  if (application.userId !== req.user.id) {
    throw new ForbiddenException('Access denied');
  }

  return this.prisma.application.update({
    where: { id },
    data: { status: body.status as any },
  });
}
```

---

### PHASE 4: Background Job Queue (1 day)

**File to update:** `backend/src/automation/automation.service.ts`

**Add new queue handler:**

```typescript
@Process('prepare-application')
async handlePrepareApplication(job: Job<{ applicationId: string }>) {
  const { applicationId } = job.data;

  this.logger.log(`Processing prepare-application job for ${applicationId}`);

  try {
    await this.orchestratorAgent.prepareDraft(applicationId);
  } catch (error) {
    this.logger.error(`Prepare application failed: ${error.message}`);
    throw error;
  }
}

/**
 * Queue a prepare-application job
 */
async queuePrepareApplication(applicationId: string) {
  await this.applicationQueue.add('prepare-application', { applicationId });
}
```

---

### PHASE 5: Refactor ATS Scrapers (1 day)

**Update existing scrapers to use Company model.**

**Example - GreenhouseScraperService:**

**Before:**
```typescript
private readonly boards = ['openai', 'stripe', 'databricks', ...];
```

**After:**
```typescript
async scrapeCompanies() {
  const companies = await this.prisma.company.findMany({
    where: {
      atsType: 'GREENHOUSE',
      isActive: true,
    },
  });

  for (const company of companies) {
    try {
      const url = `https://boards-api.greenhouse.io/v1/boards/${company.greenhouseBoard}/jobs?content=true`;
      const jobs = await this.fetchJobs(url);

      for (const job of jobs) {
        await this.prisma.job.upsert({
          where: {
            source_externalId: {
              source: 'greenhouse',
              externalId: `${company.greenhouseBoard}-${job.id}`,
            },
          },
          update: { /* job data */ },
          create: {
            /* job data */,
            companyId: company.id, // NEW: Link to company
          },
        });
      }

      await this.prisma.company.update({
        where: { id: company.id },
        data: {
          lastScrapedAt: new Date(),
          jobCount: jobs.length,
        },
      });
    } catch (error) {
      await this.prisma.company.update({
        where: { id: company.id },
        data: { scrapeErrors: { increment: 1 } },
      });
    }
  }
}
```

**Apply similar changes to:**
- `LeverScraperService`
- `AshbyScraperService`

---

### PHASE 6: Frontend Updates (2 days)

#### Update Applications Page

**File:** `web/app/applications/page.tsx`

**Add status badges:**

```tsx
const StatusBadge = ({ status }: { status: string }) => {
  const badges = {
    CREATED: { color: 'bg-gray-500', text: '🆕 Created' },
    PREPARING: { color: 'bg-yellow-500', text: '⏳ Preparing Draft' },
    READY_TO_APPLY: { color: 'bg-green-500', text: '✅ Ready to Apply' },
    USER_OPENED_FORM: { color: 'bg-blue-500', text: '👤 Opened by User' },
    SUBMITTED: { color: 'bg-emerald-500', text: '✓ Submitted' },
    FAILED: { color: 'bg-red-500', text: '❌ Failed' },
  };

  const badge = badges[status] || { color: 'bg-gray-500', text: status };

  return (
    <span className={`${badge.color} text-white px-3 py-1 rounded-full text-sm`}>
      {badge.text}
    </span>
  );
};
```

**Add "Apply with AI" button:**

```tsx
{app.status === 'READY_TO_APPLY' && (
  <button
    onClick={() => openWithAutofill(app.id)}
    className="bg-gradient-to-r from-indigo-500 to-purple-500 text-white px-6 py-3 rounded-lg font-semibold hover:scale-105 transition"
  >
    Apply with AI
  </button>
)}
```

**Implement openWithAutofill:**

```tsx
const openWithAutofill = async (applicationId: string) => {
  // Open job page with application ID in query params
  const draft = await fetch(`/api/applications/${applicationId}/draft`).then(r => r.json());

  // Option 1: Open in new tab with autofill extension
  window.open(`${draft.jobUrl}?appId=${applicationId}`, '_blank');

  // Option 2: For mobile - open in webview with injected script
  // Navigate to webview component
};
```

---

### PHASE 7: Autofill Script/Extension (2 days)

**Option A: Browser Extension (Recommended for Web)**

**Create Chrome extension structure:**

```
autofill-extension/
├── manifest.json
├── content-script.js
└── background.js
```

**manifest.json:**
```json
{
  "manifest_version": 3,
  "name": "JobsAI Autofill",
  "version": "1.0",
  "permissions": ["activeTab", "storage"],
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content-script.js"]
    }
  ]
}
```

**content-script.js:**
```javascript
// Detect if this is a JobsAI application
const urlParams = new URLSearchParams(window.location.search);
const appId = urlParams.get('appId');

if (appId) {
  (async () => {
    // Fetch draft from API
    const response = await fetch(`https://your-api.com/applications/${appId}/draft`, {
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token')}`,
      },
    });

    const draft = await response.json();

    // Fill form fields
    for (const field of draft.formSchema.fields) {
      const element = document.querySelector(field.selector);
      const value = draft.fieldValues[field.name];

      if (!element || !value) continue;

      if (field.type === 'file' && value === '__RESUME_FILE__') {
        // Skip resume upload - user must do manually
        continue;
      }

      if (value === '__NEEDS_USER_INPUT__') {
        // Skip fields that need user input
        continue;
      }

      // Fill the field
      element.value = value;
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // Scroll to submit button
    const submitButton = document.querySelector('button[type="submit"], input[type="submit"]');
    if (submitButton) {
      submitButton.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    // Update status to USER_OPENED_FORM
    await fetch(`https://your-api.com/applications/${appId}/status`, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'USER_OPENED_FORM' }),
    });

    // Show success message
    const banner = document.createElement('div');
    banner.style.cssText = 'position: fixed; top: 0; left: 0; right: 0; background: #10b981; color: white; padding: 16px; text-align: center; z-index: 999999; font-size: 16px;';
    banner.innerHTML = '✅ Form auto-filled by JobsAI! Please:<br>1. Solve CAPTCHA (if present)<br>2. Review answers<br>3. Click Submit';
    document.body.prepend(banner);
  })();
}
```

**Option B: Mobile Webview (React Native)**

```tsx
import { WebView } from 'react-native-webview';

const AUTOFILL_SCRIPT = `
  (function() {
    // Same logic as content-script.js
  })();
`;

<WebView
  source={{ uri: `${jobUrl}?appId=${applicationId}` }}
  injectedJavaScript={AUTOFILL_SCRIPT}
  onMessage={handleWebViewMessage}
/>
```

---

## ⚠️ IMPORTANT REMINDERS

### CAPTCHA Policy
**DO NOT attempt to solve CAPTCHAs automatically.** This is a hard requirement.

The flow MUST be:
1. AI fills form
2. User sees CAPTCHA
3. User solves CAPTCHA
4. User reviews answers
5. User clicks submit

### Testing Strategy

**Unit Tests:**
```bash
npm run test
```

**E2E Tests:**
```bash
npm run test:e2e
```

**Manual Testing:**
1. Seed companies: `npm run seed:companies`
2. Run scraper: Trigger via cron or manually
3. Swipe right on a job
4. Wait for draft preparation (~30 seconds)
5. Click "Apply with AI"
6. Verify form is filled
7. Solve CAPTCHA
8. Submit

---

## 📊 Progress Tracking

### Completed ✅
- [x] Architecture documentation
- [x] Database schema updates
- [x] Migration ready

### In Progress 🚧
- [ ] Service implementations
- [ ] API endpoints
- [ ] Frontend updates
- [ ] Autofill script

### Not Started ⏳
- [ ] Company seeding (100+ companies)
- [ ] E2E testing
- [ ] Production deployment

---

## 🐛 Known Issues & Edge Cases

### Issue 1: Form Inspection Failures
**Problem:** Some ATS platforms use dynamic forms loaded via JavaScript.

**Solution:** Increase wait time in `FormInspectorService`:
```typescript
await page.waitForTimeout(3000); // Wait for JS to render
```

### Issue 2: LLM Hallucinates Field Values
**Problem:** LLM may generate plausible-sounding but incorrect answers.

**Solution:** Add validation layer:
```typescript
// Validate critical fields
if (fieldValues.work_authorization !== user.workAuthorization) {
  throw new Error('LLM contradicted user profile - rejecting draft');
}
```

### Issue 3: Resume Upload Handling
**Problem:** Can't automatically upload files due to browser security.

**Solution:** Two approaches:
1. **Pre-uploaded:** Store resume URL in user profile, download and upload via Puppeteer
2. **Manual:** Show `__RESUME_FILE__` placeholder, user uploads manually

---

## 📚 Additional Resources

**Documentation:**
- `ARCHITECTURE_UPGRADE.md` - Complete architecture design
- `IMPLEMENTATION_GUIDE.md` - This file

**Code References:**
- Existing scrapers: `backend/src/job/*-scraper.service.ts`
- Existing AI agent: `backend/src/automation/ai-agent.service.ts`
- Existing automation: `backend/src/automation/intelligent-puppeteer.service.ts`

**External Docs:**
- [Prisma Migrations](https://www.prisma.io/docs/concepts/components/prisma-migrate)
- [BullMQ Queue Management](https://docs.bullmq.io/)
- [Chrome Extension Development](https://developer.chrome.com/docs/extensions/mv3/getstarted/)

---

## 🚀 Quick Start Commands

```bash
# 1. Run migration
cd backend
npx prisma migrate dev --name add-last-mile-human-support
npx prisma generate

# 2. Seed companies (after implementing CompanySeedingService)
npm run seed:companies

# 3. Start backend
npm run start:dev

# 4. Start frontend
cd ../web
npm run dev

# 5. Test the flow
# - Login
# - Swipe right on a job
# - Wait for draft preparation
# - Click "Apply with AI"
# - Verify form fills
# - Solve CAPTCHA + submit
```

---

## 🎯 Success Criteria

### MVP Complete When:
- [x] Database schema updated
- [ ] 100+ companies seeded
- [ ] Jobs scraping from Company model
- [ ] Draft preparation working end-to-end
- [ ] Autofill script working in browser
- [ ] User can complete application with CAPTCHA solving
- [ ] Application status tracked correctly

### Production Ready When:
- [ ] All services have unit tests
- [ ] E2E tests passing
- [ ] Error handling robust
- [ ] Monitoring/alerts set up
- [ ] 1000+ jobs in database
- [ ] 10+ successful test applications

---

## Need Help?

**Architecture Questions:** See `ARCHITECTURE_UPGRADE.md`

**Implementation Issues:** Check existing code in:
- `backend/src/automation/intelligent-puppeteer.service.ts`
- `backend/src/automation/ai-agent.service.ts`

**Database Questions:** Run `npx prisma studio` to inspect schema

---

**Good luck with implementation!** The foundation is solid, now it's time to build the services and bring the "last-mile human" vision to life. 🚀
