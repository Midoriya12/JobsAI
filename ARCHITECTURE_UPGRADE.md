# JobsAI Architecture Upgrade: "Last-Mile Human" Apply System

## Executive Summary

This document outlines the architectural changes to transform JobsAI from a basic job application automation tool into a scalable, ATS-aware system that implements the "last-mile human" pattern.

**Core Principle:** AI does 90-95% of application work (finding jobs, preparing answers, filling forms), and humans do the final 5% (solving CAPTCHA + clicking submit).

---

## Current State Analysis

### ✅ What We Already Have

1. **Database Models:**
   - `User` with profile fields (name, email, phone, skills, work authorization, etc.)
   - `Job` with basic job information
   - `Application` with status tracking and AI transparency fields
   - `UserJobSwipe` for tracking user preferences

2. **Existing Services:**
   - `IntelligentPuppeteerService` - AI-powered form filling using Claude Vision
   - `AIAgentService` - Claude Sonnet 4.5 integration for screenshot analysis
   - `GreenhouseScraperService` - Scrapes Greenhouse ATS boards
   - `LeverScraperService` - Scrapes Lever ATS boards
   - `AshbyScraperService` - Scrapes Ashby ATS boards
   - `UniversalScraperService` - Generic scraper for unknown ATS
   - `AutomationService` - BullMQ queue management for async processing

3. **Infrastructure:**
   - PostgreSQL + Prisma ORM
   - BullMQ + Redis for job queues
   - Puppeteer for browser automation
   - Next.js frontend with Tinder-style UI
   - NestJS backend API

### ❌ What's Missing

1. No `Company` model for ATS-based seeding
2. No `ApplicationDraft` model for storing prepared form data
3. Application state machine incomplete (missing PREPARING, READY_TO_APPLY states)
4. Form Inspector as separate service (currently embedded in intelligent-puppeteer)
5. No orchestrator agent for draft preparation
6. No API endpoints for draft retrieval
7. No autofill extension/script for last-mile human flow

---

## New Architecture Overview

```
┌─────────────┐
│    User     │
│  (Profile)  │
└──────┬──────┘
       │ Swipes Right
       ▼
┌─────────────────────────────────────────────────────────┐
│              APPLICATION FLOW                            │
│                                                          │
│  1. CREATE          → Application record (CREATED)       │
│  2. INSPECT FORM    → FormInspectorService              │
│  3. PREPARE DRAFT   → OrchestratorAgent + LLM          │
│  4. READY           → ApplicationDraft saved             │
│  5. USER OPENS      → Autofill script loads draft       │
│  6. USER SUBMITS    → Solves CAPTCHA + clicks submit    │
│  7. SUBMITTED       → Status updated                     │
└─────────────────────────────────────────────────────────┘
```

---

## Database Schema Changes

### 1. Add `Company` Model

```prisma
model Company {
  id             String   @id @default(uuid())
  name           String   @unique
  careersUrl     String
  atsType        AtsType
  isActive       Boolean  @default(true)

  // Scraping metadata
  lastScrapedAt  DateTime?
  jobCount       Int      @default(0)
  scrapeErrors   Int      @default(0)

  // ATS-specific metadata
  greenhouseBoard String? // For Greenhouse: board slug
  leverSite       String? // For Lever: site ID
  workdayTenant   String? // For Workday: tenant ID

  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  jobs           Job[]

  @@index([atsType])
  @@index([isActive])
}

enum AtsType {
  GREENHOUSE
  LEVER
  WORKDAY
  ASHBY
  SMARTRECRUITERS
  BAMBOOHR
  UNKNOWN
}
```

### 2. Add `ApplicationDraft` Model

```prisma
model ApplicationDraft {
  id              String   @id @default(uuid())
  applicationId   String   @unique

  // Form structure discovered by FormInspector
  formSchema      Json     // FormField[] - structure of the form

  // Values prepared by OrchestratorAgent
  fieldValues     Json     // Record<string, string> - field name → value mapping

  // Debugging / transparency
  llmPromptUsed   String?  // Prompt sent to LLM
  llmResponseRaw  Json?    // Raw LLM response

  application     Application @relation(fields: [applicationId], references: [id])

  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
}
```

### 3. Extend `ApplicationStatus` Enum

```prisma
enum ApplicationStatus {
  CREATED              // User swiped right, application record created
  PREPARING            // Background job is inspecting form + preparing draft
  READY_TO_APPLY       // Draft is ready, user can tap "Apply with AI"
  USER_OPENED_FORM     // User opened the job page with autofill
  SUBMITTED            // User confirmed submission
  FAILED               // Something went wrong
  INTERVIEW            // Progressed to interview
  OFFER                // Received offer
  REJECTED             // Application rejected
}
```

### 4. Add Generic Q&A Fields to `User` Model

```prisma
model User {
  // ... existing fields ...

  // Generic Q&A seeds for common application questions
  qnaWhyThisRole         String? // "Why do you want this role?"
  qnaTellMeAboutYourself String? // "Tell me about yourself"
  qnaStrengths           String? // "What are your strengths?"
  qnaProjectHighlight    String? // "Describe a project you're proud of"
  qnaCareerGoals         String? // "What are your career goals?"

  // Additional profile fields
  visaSponsorshipNeeded  Boolean @default(false)
  openToRelocation       Boolean @default(false)
}
```

### 5. Add Relation to Application

```prisma
model Application {
  // ... existing fields ...

  draft ApplicationDraft?
}
```

---

## Service Architecture

### 1. Form Inspector Service (`form-inspector.service.ts`)

**Purpose:** Analyze job application forms WITHOUT filling them.

**Responsibilities:**
- Open job URL in headless browser
- Wait for form to load
- Extract form structure:
  - Field names/IDs
  - Field labels
  - Input types (text, email, file, textarea, select, radio, checkbox)
  - Required fields
  - Validation hints
- Return normalized JSON schema
- Handle errors gracefully (mark application as FAILED if form can't be parsed)

**Key Method:**
```typescript
async inspectForm(jobUrl: string): Promise<FormSchema> {
  const page = await this.browser.newPage();
  await page.goto(jobUrl);

  // Extract form structure
  const fields = await page.evaluate(() => {
    const inputs = document.querySelectorAll('input, textarea, select');
    return Array.from(inputs).map(input => ({
      name: input.getAttribute('name') || input.id,
      label: findLabel(input), // Helper to find associated label
      type: input.type,
      required: input.hasAttribute('required'),
      selector: getSelector(input), // Generate CSS selector
    }));
  });

  return { fields };
}
```

**Integration Point:**
- Called by OrchestratorAgent during PREPARING state
- Results stored in `ApplicationDraft.formSchema`

---

### 2. Orchestrator Agent Service (`orchestrator-agent.service.ts`)

**Purpose:** Prepare application drafts using LLM.

**Responsibilities:**
- Load user profile
- Load job details
- Call FormInspector to get form schema
- Construct LLM prompt with:
  - Job description
  - User profile (structured)
  - Form schema (fields, labels, types)
- Ask LLM to map profile data to form fields
- Generate dynamic answers for open-ended questions
- Save draft to `ApplicationDraft`
- Update application status to READY_TO_APPLY

**LLM Prompt Structure:**
```
You are helping a user apply to a job. You must map their profile to the application form fields.

**User Profile:**
{JSON serialized user profile}

**Job Details:**
Title: {job.title}
Company: {job.company}
Description: {job.description}

**Application Form Fields:**
{JSON serialized form schema}

**Instructions:**
1. Map profile fields directly (name, email, phone, etc.)
2. For open-ended questions, generate personalized answers using:
   - User's qnaWhyThisRole, qnaTellMeAboutYourself, etc.
   - Job description context
   - User's experience and skills
3. For legal/eligibility fields (work authorization, visa sponsorship):
   - Use EXACT profile values
   - DO NOT fabricate or contradict profile
   - If unsure, use "__NEEDS_USER_INPUT__"
4. For resume uploads, use: "__RESUME_FILE__"

**Output Format:**
Return JSON object where keys are field names and values are answers:
{
  "full_name": "John Doe",
  "email": "john@example.com",
  "why_this_role": "I am excited about...",
  "resume": "__RESUME_FILE__"
}
```

**Error Handling:**
- If LLM fails → set application status to FAILED with error message
- If form inspection fails → mark as FAILED
- If required fields can't be filled → mark as FAILED

**Integration Point:**
- Called by background job after user swipes right
- Runs asynchronously via BullMQ queue

---

### 3. Company Seeding Service (`company-seeding.service.ts`)

**Purpose:** Manage Company records and ATS detection.

**Responsibilities:**
- Seed initial companies (FAANG, top tech, YC companies)
- Detect ATS type from careers URL
- Provide utility to add new companies

**ATS Detection Logic:**
```typescript
detectAtsType(careersUrl: string): AtsType {
  if (careersUrl.includes('greenhouse.io') || careersUrl.includes('boards.greenhouse')) {
    return AtsType.GREENHOUSE;
  }
  if (careersUrl.includes('lever.co') || careersUrl.includes('jobs.lever')) {
    return AtsType.LEVER;
  }
  if (careersUrl.includes('myworkdayjobs.com') || careersUrl.includes('workday')) {
    return AtsType.WORKDAY;
  }
  if (careersUrl.includes('ashbyhq.com')) {
    return AtsType.ASHBY;
  }
  return AtsType.UNKNOWN;
}
```

**Seed Data Structure:**
```typescript
const INITIAL_COMPANIES = [
  // FAANG
  { name: 'Google', careersUrl: 'https://careers.google.com', atsType: 'UNKNOWN' },
  { name: 'Meta', careersUrl: 'https://www.metacareers.com', atsType: 'UNKNOWN' },
  { name: 'Amazon', careersUrl: 'https://amazon.jobs', atsType: 'UNKNOWN' },
  { name: 'Apple', careersUrl: 'https://jobs.apple.com', atsType: 'UNKNOWN' },

  // Top Tech (Greenhouse)
  { name: 'OpenAI', careersUrl: 'https://boards.greenhouse.io/openai', atsType: 'GREENHOUSE', greenhouseBoard: 'openai' },
  { name: 'Stripe', careersUrl: 'https://boards.greenhouse.io/stripe', atsType: 'GREENHOUSE', greenhouseBoard: 'stripe' },
  { name: 'Databricks', careersUrl: 'https://boards.greenhouse.io/databricks', atsType: 'GREENHOUSE', greenhouseBoard: 'databricks' },
  // ... 100+ more companies
];
```

**Integration Point:**
- Called during initial setup
- Provides CLI command: `npm run seed:companies`

---

### 4. ATS-Family Scraper Refactor

**Current State:** Hardcoded board lists in each scraper service.

**New Approach:** Company-driven scraping.

**Changes to `GreenhouseScraperService`:**
```typescript
async scrapeCompanies() {
  const companies = await this.prisma.company.findMany({
    where: { atsType: 'GREENHOUSE', isActive: true }
  });

  for (const company of companies) {
    try {
      const url = `https://boards-api.greenhouse.io/v1/boards/${company.greenhouseBoard}/jobs?content=true`;
      const jobs = await this.fetchJobs(url);

      for (const job of jobs) {
        await this.prisma.job.upsert({
          where: { source_externalId: { source: 'greenhouse', externalId: `${company.greenhouseBoard}-${job.id}` } },
          update: { /* job data */ },
          create: { /* job data */, companyId: company.id }
        });
      }

      await this.prisma.company.update({
        where: { id: company.id },
        data: { lastScrapedAt: new Date(), jobCount: jobs.length }
      });
    } catch (error) {
      await this.prisma.company.update({
        where: { id: company.id },
        data: { scrapeErrors: { increment: 1 } }
      });
    }
  }
}
```

**Similar changes for:**
- `LeverScraperService`
- `AshbyScraperService`
- `WorkdayScraperService` (new)

---

### 5. Background Job Pipeline

**Job Queue Architecture:**

```typescript
// Queue: prepare-application
@Process('prepare-application')
async handlePrepareApplication(job: Job<{ applicationId: string }>) {
  const application = await this.prisma.application.findUnique({
    where: { id: job.data.applicationId },
    include: { job: true, user: true }
  });

  // Step 1: Inspect form
  const formSchema = await this.formInspector.inspectForm(application.job.url);

  // Step 2: Prepare draft with LLM
  const fieldValues = await this.orchestratorAgent.prepareDraft(
    application.user,
    application.job,
    formSchema
  );

  // Step 3: Save draft
  await this.prisma.applicationDraft.create({
    data: {
      applicationId: application.id,
      formSchema,
      fieldValues,
    }
  });

  // Step 4: Update status
  await this.prisma.application.update({
    where: { id: application.id },
    data: { status: 'READY_TO_APPLY' }
  });
}

// Queue: scrape-companies
@Cron('0 2 * * *') // Run at 2 AM daily
async handleScrapeCompanies() {
  await this.greenhouseScraper.scrapeCompanies();
  await this.leverScraper.scrapeCompanies();
  await this.ashbyScraper.scrapeCompanies();
  // ...
}
```

---

## API Endpoints

### New Endpoints

```typescript
// POST /applications/:jobId/swipe-right
// Creates application with CREATED status, enqueues prepare-application job
async swipeRight(@Param('jobId') jobId: string, @User() user) {
  const application = await this.prisma.application.create({
    data: {
      userId: user.id,
      jobId,
      status: 'CREATED',
    }
  });

  await this.queue.add('prepare-application', { applicationId: application.id });

  return { message: 'Application saved. Preparing draft in background.' };
}

// GET /applications/:id/draft
// Returns draft for autofill script
async getDraft(@Param('id') id: string) {
  const draft = await this.prisma.applicationDraft.findUnique({
    where: { applicationId: id },
    include: { application: { include: { job: true } } }
  });

  if (!draft) {
    throw new NotFoundException('Draft not found');
  }

  return {
    jobUrl: draft.application.job.url,
    formSchema: draft.formSchema,
    fieldValues: draft.fieldValues,
  };
}

// PATCH /applications/:id/status
// Updates application status (e.g., USER_OPENED_FORM, SUBMITTED)
async updateStatus(
  @Param('id') id: string,
  @Body() body: { status: ApplicationStatus }
) {
  return this.prisma.application.update({
    where: { id },
    data: { status: body.status }
  });
}

// GET /applications
// Lists user's applications with status
async listApplications(@User() user) {
  return this.prisma.application.findMany({
    where: { userId: user.id },
    include: { job: true },
    orderBy: { createdAt: 'desc' }
  });
}
```

---

## Frontend / Autofill Flow

### UI States

**Applications Page:**

```tsx
{applications.map(app => (
  <div key={app.id}>
    <h3>{app.job.title} at {app.job.company}</h3>
    <StatusBadge status={app.status} />

    {app.status === 'PREPARING' && <span>⏳ Preparing draft...</span>}
    {app.status === 'READY_TO_APPLY' && (
      <button onClick={() => openWithAutofill(app.id)}>
        Apply with AI
      </button>
    )}
    {app.status === 'FAILED' && (
      <button onClick={() => retryPreparation(app.id)}>
        Retry
      </button>
    )}
  </div>
))}
```

### Autofill Script / Extension

**Option 1: Browser Extension (Chrome/Firefox)**

```javascript
// content-script.js
// Injected when user clicks "Apply with AI"

// Step 1: Get draft from API
const applicationId = new URLSearchParams(window.location.search).get('appId');
const draft = await fetch(`${API_URL}/applications/${applicationId}/draft`).then(r => r.json());

// Step 2: Fill form fields
for (const field of draft.formSchema.fields) {
  const element = document.querySelector(field.selector);
  const value = draft.fieldValues[field.name];

  if (field.type === 'file' && value === '__RESUME_FILE__') {
    // Handle resume upload (requires user to select file or pre-uploaded file)
    continue;
  }

  if (element) {
    element.value = value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

// Step 3: Scroll to CAPTCHA/submit area
const submitButton = document.querySelector('button[type="submit"]');
submitButton?.scrollIntoView({ behavior: 'smooth', block: 'center' });

// Step 4: Update status to USER_OPENED_FORM
await fetch(`${API_URL}/applications/${applicationId}/status`, {
  method: 'PATCH',
  body: JSON.stringify({ status: 'USER_OPENED_FORM' })
});

// Step 5: Show user prompt
alert('✅ Form filled! Please:\n1. Solve CAPTCHA\n2. Review answers\n3. Click Submit');
```

**Option 2: Webview with Injected Script (Mobile)**

For React Native or similar:
```typescript
<WebView
  source={{ uri: `${jobUrl}?appId=${applicationId}` }}
  injectedJavaScript={AUTOFILL_SCRIPT}
  onMessage={handleFormSubmitted}
/>
```

---

## CAPTCHA Handling (CRITICAL CONSTRAINT)

**IMPORTANT:** We do NOT bypass, solve, or hack CAPTCHAs.

**Implementation:**
1. Form fills up to CAPTCHA
2. Script scrolls to CAPTCHA
3. User sees CAPTCHA and submit button
4. User solves CAPTCHA
5. User reviews filled answers
6. User clicks submit
7. User confirms in app → status updates to SUBMITTED

**No automated CAPTCHA solving:** This is a hard requirement and legal/ethical constraint.

---

## Migration Plan

### Phase 1: Database Migrations (Week 1)

1. Add `Company` model
2. Add `ApplicationDraft` model
3. Extend `ApplicationStatus` enum
4. Add Q&A fields to `User` model
5. Add relations

**Prisma Migration:**
```bash
npx prisma migrate dev --name add-last-mile-human-support
```

### Phase 2: Service Implementation (Week 1-2)

1. Implement `FormInspectorService`
2. Implement `OrchestratorAgentService`
3. Implement `CompanySeedingService`
4. Refactor existing ATS scrapers to use Company model
5. Add new background jobs

### Phase 3: API Updates (Week 2)

1. Add swipe-right endpoint
2. Add draft retrieval endpoint
3. Add status update endpoint
4. Update applications list endpoint

### Phase 4: Frontend/Autofill (Week 2-3)

1. Update UI to show new statuses
2. Add "Apply with AI" button
3. Implement autofill script/extension
4. Test end-to-end flow

### Phase 5: Seeding & Testing (Week 3)

1. Seed 100-200 companies with ATS metadata
2. Run scraping jobs to populate database
3. Test full application flow with real jobs
4. Fix bugs and edge cases

---

## Scalability Considerations

**Job Scraping:**
- Daily cron job to refresh all companies
- Rate limiting per ATS (respect their APIs)
- Parallel scraping with configurable concurrency
- Error tracking and retry logic

**Draft Preparation:**
- Queue-based processing (no blocking)
- Configurable LLM retry logic
- Fallback to simpler mapping if LLM fails
- Cache common Q&A answers

**Form Inspection:**
- Cache form schemas per job (reduces Puppeteer overhead)
- Timeout handling (5 seconds max per page)
- Fallback to user manual entry if inspection fails

---

## Developer Experience

### How to Add New ATS Type

1. **Create new scraper service:**
```typescript
// workday-scraper.service.ts
@Injectable()
export class WorkdayScraperService {
  async scrapeCompanies() {
    const companies = await this.prisma.company.findMany({
      where: { atsType: 'WORKDAY', isActive: true }
    });
    // Implement scraping logic
  }
}
```

2. **Update ATS detection:**
```typescript
// company-seeding.service.ts
detectAtsType(careersUrl: string): AtsType {
  if (careersUrl.includes('myworkdayjobs.com')) {
    return AtsType.WORKDAY;
  }
  // ... existing logic
}
```

3. **Add to background job:**
```typescript
@Cron('0 2 * * *')
async handleScrapeCompanies() {
  await this.workdayScraper.scrapeCompanies(); // Add this line
}
```

### How to Seed More Companies

**Option 1: Admin UI (future)**
```
/admin/companies/add
- Name: Figma
- Careers URL: https://boards.greenhouse.io/figma
- ATS Type: Greenhouse
- Greenhouse Board: figma
```

**Option 2: Database Direct**
```sql
INSERT INTO "Company" (id, name, "careersUrl", "atsType", "greenhouseBoard", "isActive")
VALUES (uuid_generate_v4(), 'Figma', 'https://boards.greenhouse.io/figma', 'GREENHOUSE', 'figma', true);
```

**Option 3: Seed Script**
```typescript
// backend/src/job/seed-companies.ts
const NEW_COMPANIES = [
  { name: 'Figma', careersUrl: 'https://boards.greenhouse.io/figma', atsType: 'GREENHOUSE', greenhouseBoard: 'figma' },
  // ... add 100+ more
];

await this.seedingService.seedCompanies(NEW_COMPANIES);
```

### How to Add New Profile Fields

1. **Update Prisma schema:**
```prisma
model User {
  // ... existing fields ...
  preferredIndustries String[] @default([])
}
```

2. **Run migration:**
```bash
npx prisma migrate dev --name add-preferred-industries
```

3. **Update orchestrator prompt:**
```typescript
// orchestrator-agent.service.ts
const prompt = `
User Profile:
- Preferred Industries: ${user.preferredIndustries.join(', ')}
...
`;
```

4. **Update frontend profile form**

---

## Testing Strategy

### Unit Tests

- `FormInspectorService.inspectForm()` - mock Puppeteer responses
- `OrchestratorAgentService.prepareDraft()` - mock LLM responses
- ATS detection logic
- Field mapping logic

### Integration Tests

- Full application flow: swipe → prepare → draft → autofill
- ATS scraper tests with real API responses (cached)
- Form inspector with real HTML fixtures

### E2E Tests

- User swipes right
- Draft prepares successfully
- User opens form with autofill
- Form fields are filled correctly
- User solves CAPTCHA and submits (manual step)

---

## Monitoring & Observability

**Key Metrics:**
- Draft preparation success rate
- Average draft preparation time
- Form inspection success rate
- Scraping job success rate per ATS
- Application submission rate (user confirmation)

**Alerts:**
- Draft preparation failures > 10%
- Form inspection failures > 20%
- Scraping job failures for any ATS
- LLM API errors

---

## Security & Privacy

1. **API Keys:** Store in environment variables, never commit
2. **User Data:** Encrypt sensitive profile fields (phone, resume URLs)
3. **CAPTCHA:** Never attempt to bypass or solve automatically
4. **Rate Limiting:** Respect ATS APIs, implement exponential backoff
5. **GDPR Compliance:** Allow users to delete all data

---

## Future Enhancements

1. **Resume Parsing:** Extract structured data from uploaded resumes
2. **A/B Testing:** Test different LLM prompts for better answers
3. **Success Tracking:** Track which applications lead to interviews/offers
4. **AI Feedback Loop:** Use failed applications to improve future drafts
5. **Mobile Apps:** Native iOS/Android apps with better autofill
6. **Interview Scheduling:** Integrate with calendar APIs
7. **Salary Negotiation:** AI-powered salary negotiation assistant

---

## Conclusion

This architecture transforms JobsAI into a production-ready, scalable platform while maintaining the core principle: **humans stay in the loop for CAPTCHA solving and final submission**.

The implementation is modular, extensible, and developer-friendly. Each component can be enhanced independently without affecting the others.

**Estimated Implementation Time:** 2-3 weeks for full implementation with testing.

**Next Steps:** Proceed with Phase 1 (Database Migrations) and Phase 2 (Service Implementation).
