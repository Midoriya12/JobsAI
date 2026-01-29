import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AutomationService } from '../automation/automation.service';

@Injectable()
export class JobService {
  private readonly logger = new Logger(JobService.name);

  constructor(
    private prisma: PrismaService,
    private automationService: AutomationService,
  ) {}

  async getJobs(userId: string, limit: number = 20) {
    // Get jobs that the user hasn't swiped on yet
    const swipedJobIds = await this.prisma.userJobSwipe.findMany({
      where: { userId },
      select: { jobId: true },
    });

    const excludedIds = swipedJobIds.map((s) => s.jobId);
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30); // only show jobs from last 30 days

    const jobs = await this.prisma.job.findMany({
      where: {
        id: { notIn: excludedIds },
        createdAt: { gte: cutoff },
        url: { not: '' },
        isActive: true,
      },
      take: limit,
      orderBy: { createdAt: 'desc' },
    });

    // TEMPORARILY DISABLED: URL validation was causing API timeouts
    // This validation checks if each job URL is reachable, but with 3-second timeouts
    // per job, it can hang the API when there are many jobs to validate.
    // TODO: Re-enable with optimizations (caching, parallel limits, shorter timeouts)

    // const validated = await this.filterReachableUrls(jobs);

    // Fallback: if nothing fresh/valid, return the latest few regardless of date so UI isn't empty
    if (jobs.length === 0) {
      this.logger.log('No recent jobs found, fetching older jobs');
      return await this.prisma.job.findMany({
        where: {
          id: { notIn: excludedIds },
          url: { not: '' },
        },
        take: limit,
        orderBy: { createdAt: 'desc' },
      });
    }

    this.logger.log(`Returning ${jobs.length} jobs for user ${userId}`);
    return jobs;
  }

  async swipeJob(userId: string, jobId: string, direction: 'RIGHT' | 'LEFT') {
    // Record the swipe (ignore duplicate swipes for same job/user)
    try {
      await this.prisma.userJobSwipe.create({
        data: {
          userId,
          jobId,
          direction,
        },
      });
    } catch (error: any) {
      // Prisma unique constraint => already swiped; keep going so UI doesn't break
      if (error?.code !== 'P2002') {
        throw error;
      }
      this.logger.warn(
        `Duplicate swipe ignored for user ${userId} job ${jobId}`,
      );
    }

    // If swiped right, create an application and queue it for background preparation
    if (direction === 'RIGHT') {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        include: { applicationProfile: true },
      });
      const profileCheck = this.ensureProfileComplete(user);
      if (!profileCheck.ok) {
        throw new Error(
          `Profile incomplete: ${profileCheck.missing.join(', ')}. Complete your profile before applying.`,
        );
      }

      const application = await this.prisma.application.create({
        data: {
          userId,
          jobId,
          status: 'PREPARING',
        },
      });
      await this.prisma.applicationStatusHistory.create({
        data: {
          applicationId: application.id,
          status: 'PREPARING',
          notes: 'User swiped right',
        },
      });

      // Queue the application for background draft preparation
      try {
        await this.automationService.queueApplication(
          application.id,
          userId,
          jobId,
        );
        this.logger.log(
          `Queued application ${application.id} for draft preparation`,
        );
      } catch (error) {
        this.logger.error('Failed to queue application:', error);
      }

      return application;
    }

    return { success: true };
  }

  async getApplications(userId: string) {
    return this.prisma.application.findMany({
      where: { userId },
      include: { job: true },
      orderBy: { createdAt: 'desc' },
    });
  }

    async getApplicationById(applicationId: string, userId: string) {
        return this.prisma.application.findFirst({
            where: {
                id: applicationId,
                userId,
            },
            include: { job: true, draft: true },
        });
    }

    async resumeApplication(applicationId: string, userId: string) {
        const application = await this.prisma.application.findFirst({
      where: { id: applicationId, userId },
    });

    if (!application) {
      throw new Error('Application not found');
    }

    // Reset status and clear transient errors/manual link so the agent can try again
    const updated = await this.prisma.application.update({
      where: { id: applicationId },
      data: {
        status: 'PREPARING',
        errorMessage: null,
        lastError: null,
        manualActionUrl: null,
        submittedAt: null,
      },
    });

    await this.automationService.queueApplication(
      updated.id,
      userId,
      updated.jobId,
    );

        this.logger.log(`Resumed application ${updated.id}`);
        return updated;
    }

    async prepareApplication(applicationId: string, userId: string) {
        // validate ownership
        const existing = await this.prisma.application.findFirst({
            where: { id: applicationId, userId },
        });
        if (!existing) {
            throw new Error('Application not found');
        }

        const updated = await this.prisma.application.update({
            where: { id: applicationId },
            data: {
                status: 'CREATED',
                errorMessage: null,
                lastError: null,
            },
        });

        await this.automationService.queueApplication(
            updated.id,
            userId,
            updated.jobId,
        );

        this.logger.log(`Queued manual prepare for application ${updated.id}`);
        return updated;
    }

    async getApplicationDraft(applicationId: string, userId: string) {
    const application = await this.prisma.application.findFirst({
            where: { id: applicationId, userId },
            include: { draft: true, job: true },
        });

    if (!application) {
      this.logger.warn(`Draft request failed: application ${applicationId} not found for user ${userId}`);
      throw new Error('Application not found');
    }
    if (!application.draft) {
      this.logger.warn(`Draft not ready for application ${applicationId}`);
      throw new Error('Draft not ready yet');
    }
    return application.draft;
  }

  async markUserOpened(applicationId: string, userId: string) {
    return this.prisma.application.update({
      where: { id: applicationId, userId },
      data: { status: 'USER_OPENED_FORM' },
    });
  }

  async markSubmitted(applicationId: string, userId: string) {
    return this.prisma.application.update({
      where: { id: applicationId, userId },
      data: { status: 'SUBMITTED', submittedAt: new Date() },
    });
  }

  async updateDraftFieldValues(
    applicationId: string,
    userId: string,
    fieldUpdates: Record<string, string>,
  ) {
    const application = await this.prisma.application.findFirst({
      where: { id: applicationId, userId },
      include: { draft: true },
    });

    if (!application) {
      throw new Error('Application not found');
    }
    if (!application.draft) {
      throw new Error('Draft not ready yet');
    }

    // Merge existing field values with updates
    const existingValues = (application.draft.fieldValues as Record<string, string>) || {};
    const updatedValues = { ...existingValues, ...fieldUpdates };

    await this.prisma.applicationDraft.update({
      where: { id: application.draft.id },
      data: { fieldValues: updatedValues as any },
    });

    // Save common answers to user's profile for future use
    await this.saveCommonAnswersToProfile(userId, fieldUpdates);

    return { success: true, fieldValues: updatedValues };
  }

  /**
   * Extracts and saves common application answers to the user's profile
   * so they can be reused in future applications
   */
  private async saveCommonAnswersToProfile(
    userId: string,
    fieldUpdates: Record<string, string>,
  ) {
    const profileUpdates: Record<string, any> = {};
    const qnaUpdates: Record<string, string> = {};

    // Map field names/labels to profile fields
    for (const [key, value] of Object.entries(fieldUpdates)) {
      if (!value || value.trim() === '') continue;

      const lowerKey = key.toLowerCase();

      // Work authorization / visa status
      if (lowerKey.includes('authorization') ||
          lowerKey.includes('visa') ||
          lowerKey.includes('work status') ||
          lowerKey.includes('legally authorized') ||
          lowerKey.includes('eligible to work')) {
        profileUpdates.workAuthorization = value;
      }

      // Salary expectations
      if (lowerKey.includes('salary') || lowerKey.includes('compensation') || lowerKey.includes('pay')) {
        const numericValue = parseInt(value.replace(/[^0-9]/g, ''));
        if (!isNaN(numericValue) && numericValue > 0) {
          profileUpdates.salaryExpectation = numericValue;
        }
      }

      // LinkedIn profile
      if (lowerKey.includes('linkedin')) {
        profileUpdates.linkedinUrl = value;
      }

      // GitHub profile
      if (lowerKey.includes('github')) {
        profileUpdates.githubUrl = value;
      }

      // Portfolio/website
      if (lowerKey.includes('portfolio') || lowerKey.includes('website') || lowerKey.includes('personal site')) {
        profileUpdates.portfolioUrl = value;
      }

      // Phone number
      if (lowerKey.includes('phone') || lowerKey.includes('mobile') || lowerKey.includes('cell')) {
        profileUpdates.phone = value;
      }

      // Location/city
      if (lowerKey.includes('location') || lowerKey.includes('city') || lowerKey.includes('address')) {
        profileUpdates.location = value;
      }

      // Sponsorship needed
      if (lowerKey.includes('sponsorship') || lowerKey.includes('sponsor')) {
        const needsSponsorship = value.toLowerCase().includes('yes') || value.toLowerCase().includes('true');
        profileUpdates.visaSponsorshipNeeded = needsSponsorship;
      }

      // Relocation
      if (lowerKey.includes('relocat')) {
        const willingToRelocate = value.toLowerCase().includes('yes') || value.toLowerCase().includes('true');
        profileUpdates.willingToRelocate = willingToRelocate;
        profileUpdates.openToRelocation = willingToRelocate;
      }

      // Q&A type questions - save to qna JSON
      if (lowerKey.includes('why') && (lowerKey.includes('role') || lowerKey.includes('company') || lowerKey.includes('position') || lowerKey.includes('join'))) {
        qnaUpdates.whyThisRole = value;
      }
      if (lowerKey.includes('about yourself') || lowerKey.includes('tell me about')) {
        qnaUpdates.tellMeAboutYourself = value;
      }
      if (lowerKey.includes('strength')) {
        qnaUpdates.strengths = value;
      }
      if (lowerKey.includes('project') || lowerKey.includes('achievement') || lowerKey.includes('proud')) {
        qnaUpdates.projectHighlight = value;
      }
      if (lowerKey.includes('career goal') || lowerKey.includes('future') || lowerKey.includes('5 year')) {
        qnaUpdates.careerGoals = value;
      }
    }

    // Only update if we have something to save
    if (Object.keys(profileUpdates).length > 0 || Object.keys(qnaUpdates).length > 0) {
      // Get or create application profile
      const existingProfile = await this.prisma.applicationProfile.findUnique({
        where: { userId },
      });

      if (existingProfile) {
        const existingQna = (existingProfile.qna as Record<string, string>) || {};
        await this.prisma.applicationProfile.update({
          where: { userId },
          data: {
            ...profileUpdates,
            qna: { ...existingQna, ...qnaUpdates },
          },
        });
      } else {
        // Also update User model for some fields
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (user) {
          const userUpdates: Record<string, any> = {};
          if (profileUpdates.linkedinUrl) userUpdates.linkedinUrl = profileUpdates.linkedinUrl;
          if (profileUpdates.githubUrl) userUpdates.githubUrl = profileUpdates.githubUrl;
          if (profileUpdates.portfolioUrl) userUpdates.portfolioUrl = profileUpdates.portfolioUrl;
          if (profileUpdates.phone) userUpdates.phone = profileUpdates.phone;
          if (profileUpdates.location) userUpdates.location = profileUpdates.location;
          if (profileUpdates.workAuthorization) userUpdates.workAuthorization = profileUpdates.workAuthorization;
          if (profileUpdates.salaryExpectation) userUpdates.salaryExpectation = profileUpdates.salaryExpectation;
          if (profileUpdates.willingToRelocate !== undefined) userUpdates.willingToRelocate = profileUpdates.willingToRelocate;
          if (profileUpdates.visaSponsorshipNeeded !== undefined) userUpdates.visaSponsorshipNeeded = profileUpdates.visaSponsorshipNeeded;

          if (Object.keys(userUpdates).length > 0) {
            await this.prisma.user.update({
              where: { id: userId },
              data: userUpdates,
            });
          }
        }
      }
    }
  }

  private async filterReachableUrls(jobs: any[]) {
    const checks = jobs.map(async (job) => {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
        const resp = await fetch(job.url, {
          method: 'HEAD',
          signal: controller.signal,
        }).catch(() => null);
        clearTimeout(timeout);
        if (resp && resp.ok) return job;
      } catch (error) {
        // Ignore and drop unreachable
      }
      return null;
    });

    const results = await Promise.all(checks);
    return results.filter((j): j is any => Boolean(j));
  }

  private ensureProfileComplete(user: any): { ok: boolean; missing: string[] } {
    const profile = user?.applicationProfile || {};
    const missing: string[] = [];
    if (!(profile.fullName || user?.name)) missing.push('full name');
    if (!(profile.email || user?.email)) missing.push('email');
    if (!(profile.phone || user?.phone)) missing.push('phone');
    if (!(profile.location || user?.location)) missing.push('location');
    if (!(profile.linkedin || user?.linkedinUrl)) missing.push('LinkedIn');
    if (!(profile.defaultResumeUrl || user?.resumeUrl)) missing.push('resume');
    return { ok: missing.length === 0, missing };
  }
}
