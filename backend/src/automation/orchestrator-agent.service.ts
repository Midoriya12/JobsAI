import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { FormInspectorService, FormSchema } from './form-inspector.service';
import {
  ApplicationOrchestratorService,
  ApplicationProfileData,
} from './application-orchestrator.service';
import { AtsDetectorService } from '../job/ats-detector.service';
import { DomainFieldMappingService } from './domain-field-mapping.service';
import { getAtsHandler } from './ats-handlers';
import { AtsType } from '@prisma/client';

/**
 * Orchestrator Agent Service
 *
 * This is the main entry point for the "prepare draft" pipeline.
 * It coordinates the following steps:
 *
 * 1. Load application, job, and user profile
 * 2. Detect ATS type from job URL
 * 3. Get ATS-specific handler and domain field mappings
 * 4. Inspect form using Puppeteer (headless, for schema extraction only)
 * 5. Generate field values using LLM + heuristics
 * 6. Save draft to database
 * 7. Update application status to READY_TO_APPLY
 *
 * The actual form filling happens in the browser extension (client-side).
 */
@Injectable()
export class OrchestratorAgentService {
  private readonly logger = new Logger(OrchestratorAgentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly formInspector: FormInspectorService,
    private readonly orchestrator: ApplicationOrchestratorService,
    private readonly atsDetector: AtsDetectorService,
    private readonly domainMappings: DomainFieldMappingService,
  ) {}

  /**
   * Prepare a draft for the given application: inspect form, map answers, and persist.
   * This stops before submission to respect the last-mile human flow.
   *
   * Pipeline:
   * 1. Load application data
   * 2. Detect ATS type
   * 3. Get ATS handler + domain mappings
   * 4. Inspect form (headless browser)
   * 5. Generate field values (LLM + heuristics)
   * 6. Save draft
   * 7. Update status to READY_TO_APPLY
   */
  async prepareDraft(applicationId: string): Promise<{
    status: 'READY_TO_APPLY' | 'FAILED';
    formSchema?: FormSchema;
    fieldValues?: Record<string, string>;
    atsType?: AtsType;
    error?: string;
  }> {
    try {
      const application = await this.prisma.application.findUnique({
        where: { id: applicationId },
        include: {
          user: { include: { applicationProfile: true } },
          job: true,
          draft: true,
        },
      });

      if (!application) {
        throw new Error('Application not found');
      }

      // Guard: require minimally complete profile before preparing
      const profileCheck = this.ensureProfileComplete(application.user);
      if (!profileCheck.ok) {
        const message = `Profile incomplete: ${profileCheck.missing.join(', ')}`;
        await this.recordProgress(applicationId, 'ERROR_PROFILE', message);
        await this.prisma.application.update({
          where: { id: applicationId },
          data: { status: 'FAILED', lastError: message, errorMessage: message },
        });
        return { status: 'FAILED', error: message };
      }

      await this.prisma.application.update({
        where: { id: applicationId },
        data: { status: 'PREPARING', lastError: null, errorMessage: null },
      });
      await this.recordProgress(applicationId, 'STEP_1_STARTED', 'Starting application preparation...');

      // Step 1: Build user profile
      await this.recordProgress(applicationId, 'STEP_1_PROFILE', 'Loading your profile data...');
      const profile = this.buildProfilePayload(application.user);

      // Step 2: Detect ATS type
      await this.recordProgress(applicationId, 'STEP_2_ATS', 'Detecting application system...');
      const atsType = this.atsDetector.detect(application.job.url) || AtsType.UNKNOWN;
      const atsHandler = getAtsHandler(atsType);
      const domain = this.atsDetector.extractDomain(application.job.url);

      this.logger.log(`Detected ATS: ${atsHandler.name} for domain: ${domain}`);
      await this.recordProgress(applicationId, 'STEP_2_ATS_COMPLETE', `Detected: ${atsHandler.name}`);

      // Step 3: Get learned domain mappings (if any)
      const learnedMappings = await this.domainMappings.getMappingsForDomain(domain);
      if (learnedMappings.length > 0) {
        this.logger.log(`Found ${learnedMappings.length} learned field mappings for ${domain}`);
      }

      // Step 4: Navigate to job page and inspect form
      await this.recordProgress(applicationId, 'STEP_3_NAVIGATING', `Opening job page: ${application.job.company}...`);
      const formSchema = await this.formInspector.inspect(application.job.url);

      // Enhance form schema with ATS type
      formSchema.atsType = atsType;

      await this.recordProgress(applicationId, 'STEP_3_COMPLETE', `Found ${formSchema.fields.length} form fields to fill`);
      if (!formSchema.fields || formSchema.fields.length === 0) {
        await this.recordProgress(applicationId, 'ERROR', 'No form fields detected on page');
        throw new Error('No form fields detected on page');
      }

      // Step 5: AI generates field values
      await this.recordProgress(applicationId, 'STEP_4_AI', 'AI is preparing your answers...');
      const prepared = await this.orchestrator.prepareFieldValues({
        job: {
          title: application.job.title,
          company: application.job.company,
          description: application.job.description,
        },
        profile,
        formSchema,
      });
      await this.recordProgress(
        applicationId,
        'STEP_4_COMPLETE',
        `Prepared ${Object.keys(prepared.fieldValues).length} field answers`,
      );

      // Step 6: Save draft with enhanced metadata
      await this.recordProgress(applicationId, 'STEP_5_SAVING', 'Saving your application draft...');
      const insights = this.computeResumeInsights(application.job, application.user);
      await this.upsertDraft(applicationId, formSchema, prepared, {
        atsType,
        domain,
        atsHandlerName: atsHandler.name,
        learnedMappingsCount: learnedMappings.length,
        defaultResumeUrl:
          application.user?.applicationProfile?.defaultResumeUrl ||
          application.user?.resumeUrl ||
          null,
        resumeScore: insights.resumeScore,
        missingKeywords: insights.missingKeywords,
        coverLetter: insights.coverLetter,
        whyFit: insights.whyFit,
      });

      await this.prisma.application.update({
        where: { id: applicationId },
        data: {
          status: 'READY_TO_APPLY',
          atsDetected: atsType,
          formAnalysis: formSchema as any,
          lastError: null,
          errorMessage: null,
        },
      });
      await this.recordProgress(applicationId, 'COMPLETE', 'Draft ready! Click Apply Now to submit.');

      return {
        status: 'READY_TO_APPLY',
        formSchema,
        fieldValues: prepared.fieldValues,
        atsType,
      };
    } catch (error: any) {
      const message = error?.message || 'Unknown error';
      this.logger.error(`Error preparing application ${applicationId}: ${message}`);
      try {
        await this.recordProgress(applicationId, 'ERROR', message);
        await this.prisma.application.update({
          where: { id: applicationId },
          data: { status: 'FAILED', lastError: message, errorMessage: message },
        });
      } catch (updateError: any) {
        this.logger.error(`Failed to mark application ${applicationId} as FAILED: ${updateError?.message}`);
      }
      return { status: 'FAILED', error: message };
    }
  }

  private buildProfilePayload(user: any): ApplicationProfileData {
    const profile = user.applicationProfile;
    const qna = profile?.qna || {
      why_this_role: user.qnaWhyThisRole,
      tell_me_about_yourself: user.qnaTellMeAboutYourself,
      strengths: user.qnaStrengths,
      project_highlight: user.qnaProjectHighlight,
    };

    return {
      fullName: profile?.fullName || user.name,
      email: profile?.email || user.email,
      phone: profile?.phone || user.phone,
      location: profile?.location || user.location,
      workAuthorization: profile?.workAuthorization || user.workAuthorization,
      visaSponsorshipNeeded:
        profile?.visaSponsorshipNeeded ?? user.visaSponsorshipNeeded ?? null,
      openToRelocation:
        profile?.openToRelocation ?? user.openToRelocation ?? user.willingToRelocate ?? null,
      preferredLocations: profile?.preferredLocations || user.preferredLocations || [],
      salaryExpectation: profile?.salaryExpectation || user.salaryExpectation,
      github: profile?.github || user.githubUrl,
      linkedin: profile?.linkedin || user.linkedinUrl,
      portfolioUrl: profile?.portfolioUrl || user.portfolioUrl,
      defaultResumeUrl: profile?.defaultResumeUrl || user.resumeUrl,
      qna,
    };
  }

  private async upsertDraft(
    applicationId: string,
    formSchema: FormSchema,
    prepared: { fieldValues: Record<string, string>; llmPrompt: string; llmRaw?: any },
    metadata?: {
      atsType?: AtsType;
      domain?: string;
      atsHandlerName?: string;
      learnedMappingsCount?: number;
      defaultResumeUrl?: string | null;
      resumeScore?: number;
      missingKeywords?: string[];
      coverLetter?: string;
      whyFit?: string;
    },
  ) {
    // Enhance formSchema with metadata for the extension
    const enhancedSchema = {
      ...formSchema,
      _meta: {
        atsType: metadata?.atsType,
        domain: metadata?.domain,
        atsHandlerName: metadata?.atsHandlerName,
        learnedMappingsCount: metadata?.learnedMappingsCount,
        preparedAt: new Date().toISOString(),
        defaultResumeUrl: metadata?.defaultResumeUrl,
        resumeScore: metadata?.resumeScore,
        missingKeywords: metadata?.missingKeywords,
        coverLetter: metadata?.coverLetter,
        whyFit: metadata?.whyFit,
      },
    };

    await this.prisma.applicationDraft.upsert({
      where: { applicationId },
      update: {
        formSchema: enhancedSchema as any,
        fieldValues: prepared.fieldValues as any,
        llmPromptUsed: prepared.llmPrompt,
        llmResponseRaw: prepared.llmRaw as any,
      },
      create: {
        applicationId,
        formSchema: enhancedSchema as any,
        fieldValues: prepared.fieldValues as any,
        llmPromptUsed: prepared.llmPrompt,
        llmResponseRaw: prepared.llmRaw as any,
      },
    });
  }

  private ensureProfileComplete(user: any): { ok: boolean; missing: string[] } {
    const profile = user.applicationProfile || {};
    const missing: string[] = [];
    if (!(profile.fullName || user.name)) missing.push('full name');
    if (!(profile.email || user.email)) missing.push('email');
    if (!(profile.phone || user.phone)) missing.push('phone');
    if (!(profile.location || user.location)) missing.push('location');
    if (!(profile.linkedin || user.linkedinUrl)) missing.push('LinkedIn');
    if (!(profile.defaultResumeUrl || user.resumeUrl)) missing.push('resume');
    return { ok: missing.length === 0, missing };
  }

  private computeResumeInsights(job: any, user: any): {
    resumeScore: number;
    missingKeywords: string[];
    coverLetter: string;
    whyFit: string;
  } {
    const profile = user.applicationProfile || {};
    const textParts = [
      profile.fullName || user.name || '',
      user.currentTitle || '',
      user.currentCompany || '',
      (profile.qna && Object.values(profile.qna).join(' ')) || '',
      (user.skills || []).join(' '),
      (profile.preferredLocations || []).join(' '),
      profile.linkedin || user.linkedinUrl || '',
      profile.github || user.githubUrl || '',
      profile.portfolioUrl || user.portfolioUrl || '',
    ].join(' ');

    const jd = (job?.description || '').toLowerCase();
    const keywords = this.extractKeywords(jd);
    const profileTokens = new Set(this.extractKeywords(textParts.toLowerCase()));
    const missing: string[] = [];
    let matches = 0;
    keywords.forEach((kw) => {
      if (profileTokens.has(kw)) {
        matches += 1;
      } else if (missing.length < 10) {
        missing.push(kw);
      }
    });
    const resumeScore = keywords.length ? Math.round((matches / keywords.length) * 100) : 0;

    const whyFit = `I have relevant experience for ${job?.title || 'this role'}, strong alignment with ${job?.company || 'the team'}, and can add value quickly.`;
    const coverLetter = `Dear ${job?.company || 'Hiring Team'},\n\nI am excited about the ${job?.title || 'role'}. My background and projects align well with the requirements, and I would love to contribute to your mission.\n\nThank you,\n${profile.fullName || user.name || 'Candidate'}`;

    return { resumeScore, missingKeywords: missing, coverLetter, whyFit };
  }

  private extractKeywords(text: string): string[] {
    const stop = new Set(['with','and','the','for','from','that','this','have','will','your','our','their','you','about','into','over','under','into','than','then','also','are','but','not','all','any','can','may','must','should','would','could','role','job','work','team']);
    return Array.from(
      new Set(
        (text.match(/[a-zA-Z][a-zA-Z0-9\-\+]{2,}/g) || [])
          .map((w) => w.toLowerCase())
          .filter((w) => w.length > 3 && !stop.has(w)),
      ),
    ).slice(0, 40);
  }

  private async recordStatus(applicationId: string, status: string, notes?: string) {
    try {
      await this.prisma.applicationStatusHistory.create({
        data: {
          applicationId,
          status: status as any,
          notes: notes || null,
        },
      });
    } catch {
      // Non-blocking
    }
  }

  /**
   * Record a progress step for real-time visibility.
   * Stores in agentLogs JSON field for frontend polling.
   */
  private async recordProgress(applicationId: string, step: string, message: string) {
    try {
      const app = await this.prisma.application.findUnique({
        where: { id: applicationId },
        select: { agentLogs: true },
      });

      const logs = Array.isArray(app?.agentLogs) ? app.agentLogs : [];
      logs.push({
        timestamp: Date.now(),
        level: step.includes('ERROR') ? 'error' : 'info',
        step,
        message,
      });

      await this.prisma.application.update({
        where: { id: applicationId },
        data: { agentLogs: logs as any },
      });

      this.logger.log(`[${applicationId}] ${step}: ${message}`);
    } catch {
      // Non-blocking
    }
  }
}

