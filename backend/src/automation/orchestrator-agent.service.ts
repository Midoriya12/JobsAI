import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { FormInspectorService, FormSchema } from './form-inspector.service';
import {
  ApplicationOrchestratorService,
  ApplicationProfileData,
} from './application-orchestrator.service';
import { AtsDetectorService } from '../job/ats-detector.service';

@Injectable()
export class OrchestratorAgentService {
  private readonly logger = new Logger(OrchestratorAgentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly formInspector: FormInspectorService,
    private readonly orchestrator: ApplicationOrchestratorService,
    private readonly atsDetector: AtsDetectorService,
  ) {}

  /**
   * Prepare a draft for the given application: inspect form, map answers, and persist.
   * This stops before submission to respect the last-mile human flow.
   */
  async prepareDraft(applicationId: string): Promise<{
    status: 'READY_TO_APPLY' | 'FAILED';
    formSchema?: FormSchema;
    fieldValues?: Record<string, string>;
    error?: string;
  }> {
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

    await this.prisma.application.update({
      where: { id: applicationId },
      data: { status: 'PREPARING', lastError: null, errorMessage: null },
    });
    await this.recordProgress(applicationId, 'STEP_1_STARTED', 'Starting application preparation...');

    try {
      // Step 1: Build user profile
      await this.recordProgress(applicationId, 'STEP_1_PROFILE', 'Loading your profile data...');
      const profile = this.buildProfilePayload(application.user);

      // Step 2: Navigate to job page and inspect form
      await this.recordProgress(applicationId, 'STEP_2_NAVIGATING', `Opening job page: ${application.job.company}...`);
      const formSchema = await this.formInspector.inspect(application.job.url);
      await this.recordProgress(applicationId, 'STEP_2_COMPLETE', `Found ${formSchema.fields.length} form fields to fill`);
      if (!formSchema.fields || formSchema.fields.length === 0) {
        await this.recordProgress(applicationId, 'ERROR', 'No form fields detected on page');
        throw new Error('No form fields detected on page');
      }

      // Step 3: AI generates field values
      await this.recordProgress(applicationId, 'STEP_3_AI', 'AI is preparing your answers...');
      const prepared = await this.orchestrator.prepareFieldValues({
        job: {
          title: application.job.title,
          company: application.job.company,
          description: application.job.description,
        },
        profile,
        formSchema,
      });
      await this.recordProgress(applicationId, 'STEP_3_COMPLETE', `Prepared ${Object.keys(prepared.fieldValues).length} field answers`);

      // Step 4: Save draft
      await this.recordProgress(applicationId, 'STEP_4_SAVING', 'Saving your application draft...');
      await this.upsertDraft(applicationId, formSchema, prepared);

      await this.prisma.application.update({
        where: { id: applicationId },
        data: {
          status: 'READY_TO_APPLY',
          atsDetected: formSchema.atsType || this.atsDetector.detect(application.job.url),
          formAnalysis: formSchema as any,
          lastError: null,
          errorMessage: null,
        },
      });
      await this.recordProgress(applicationId, 'COMPLETE', '✅ Draft ready! Click Apply Now to submit.');

      return {
        status: 'READY_TO_APPLY',
        formSchema,
        fieldValues: prepared.fieldValues,
      };
    } catch (error: any) {
      const message = error?.message || 'Unknown error';
      this.logger.error(`Error preparing application ${applicationId}: ${message}`);
      await this.recordProgress(applicationId, 'ERROR', `❌ ${message}`);
      await this.prisma.application.update({
        where: { id: applicationId },
        data: { status: 'FAILED', lastError: message, errorMessage: message },
      });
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
  ) {
    await this.prisma.applicationDraft.upsert({
      where: { applicationId },
      update: {
        formSchema: formSchema as any,
        fieldValues: prepared.fieldValues as any,
        llmPromptUsed: prepared.llmPrompt,
        llmResponseRaw: prepared.llmRaw as any,
      },
      create: {
        applicationId,
        formSchema: formSchema as any,
        fieldValues: prepared.fieldValues as any,
        llmPromptUsed: prepared.llmPrompt,
        llmResponseRaw: prepared.llmRaw as any,
      },
    });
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
