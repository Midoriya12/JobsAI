import { Injectable, Logger } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { OpenAIService } from '../openai/openai.service';
import { PuppeteerService } from './puppeteer.service';
import { IntelligentPuppeteerService } from './intelligent-puppeteer.service';

export interface ApplicationJob {
  applicationId: string;
  userId: string;
  jobId: string;
}

@Injectable()
export class AutomationService {
  private readonly logger = new Logger(AutomationService.name);
  private queue: Queue<ApplicationJob>;
  private worker: Worker<ApplicationJob>;

  constructor(
    private prisma: PrismaService,
    private openaiService: OpenAIService,
    private puppeteerService: PuppeteerService,
    private intelligentPuppeteer: IntelligentPuppeteerService,
  ) {
    this.initializeQueue();
    this.initializeWorker();
  }

  private initializeQueue() {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

    this.queue = new Queue<ApplicationJob>('job-applications', {
      connection: this.parseRedisUrl(redisUrl),
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 5000,
        },
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    });

    this.logger.log('Application queue initialized');
  }

  private initializeWorker() {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

    this.worker = new Worker<ApplicationJob>(
      'job-applications',
      async (job: Job<ApplicationJob>) => {
        return await this.processApplication(job.data);
      },
      {
        connection: this.parseRedisUrl(redisUrl),
        concurrency: 2, // Process 2 applications at a time
      },
    );

    this.worker.on('completed', (job) => {
      this.logger.log(`Application ${job.data.applicationId} completed`);
    });

    this.worker.on('failed', (job, err) => {
      this.logger.error(
        `Application ${job?.data?.applicationId} failed: ${err.message}`,
      );
    });

    this.logger.log('Application worker initialized');
  }

  private parseRedisUrl(url: string) {
    try {
      const parsedUrl = new URL(url);
      const config: any = {
        host: parsedUrl.hostname,
        port: parseInt(parsedUrl.port) || 6379,
      };

      if (parsedUrl.password) {
        config.password = parsedUrl.password;
      }

      if (parsedUrl.protocol === 'rediss:') {
        config.tls = {};
      }

      return config;
    } catch (error) {
      this.logger.error('Error parsing Redis URL:', error);
      return { host: 'localhost', port: 6379 };
    }
  }

  async queueApplication(
    applicationId: string,
    userId: string,
    jobId: string,
  ): Promise<void> {
    await this.queue.add('apply', {
      applicationId,
      userId,
      jobId,
    });

    this.logger.log(`Queued application ${applicationId}`);
  }

  private buildUserBackground(user: any): string {
    const parts: string[] = [];

    if (user.name) {
      parts.push(`Name: ${user.name}`);
    }

    if (user.targetRole) {
      parts.push(`Target Role: ${user.targetRole}`);
    }

    if (user.yearsExperience) {
      parts.push(`Years of Experience: ${user.yearsExperience} years`);
    }

    if (user.experienceLevel) {
      parts.push(`Experience Level: ${user.experienceLevel}`);
    }

    if (user.preferredLocations && user.preferredLocations.length > 0) {
      parts.push(`Preferred Locations: ${user.preferredLocations.join(', ')}`);
    }

    if (user.workAuthorization) {
      parts.push(`Work Authorization: ${user.workAuthorization}`);
    }

    return parts.length > 0 ? parts.join('\n') : 'Software professional seeking new opportunities';
  }

  private async processApplication(data: ApplicationJob): Promise<void> {
    const { applicationId, userId, jobId } = data;

    try {
      // Fetch application, user, and job data
      const application = await this.prisma.application.findUnique({
        where: { id: applicationId },
        include: {
          user: true,
          job: true,
        },
      });

      if (!application) {
        throw new Error('Application not found');
      }

      this.logger.log(
        `Processing application for ${application.job.title} at ${application.job.company}`,
      );

      // Generate cover letter with detailed user profile
      let coverLetter = '';
      try {
        const userBackground = this.buildUserBackground(application.user);
        coverLetter = await this.openaiService.generateCoverLetter(
          application.job.title,
          application.job.company,
          application.job.description,
          userBackground,
        );
        this.logger.log('Successfully generated cover letter');
      } catch (error) {
        this.logger.warn('Could not generate cover letter:', error.message);
      }

      // Use AI-powered Intelligent Puppeteer to submit application
      // This uses Claude/GPT-4 Vision to analyze forms and fill them intelligently
      const browser = await this.puppeteerService['browser'];
      if (!browser) {
        throw new Error('Browser not initialized');
      }

      const page = await browser.newPage();
      let result;

      try {
        // Set realistic user agent
        await page.setUserAgent(
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        );

        // Navigate to application URL
        this.logger.log(`Navigating to ${application.job.url}`);
        await page.goto(application.job.url, {
          waitUntil: 'networkidle2',
          timeout: 60000,
        });

        this.logger.log('Using AI agent to intelligently submit application...');

        // Use intelligent AI agent to submit application
        result = await this.intelligentPuppeteer.submitApplicationIntelligently(
          page,
          {
            url: application.job.url,
            user: {
              name: application.user.name || 'Applicant',
              email: application.user.email,
              resumeUrl: application.user.resumeUrl ?? undefined,
              // Pass full user profile for AI analysis
              phone: application.user.phone ?? undefined,
              linkedinUrl: application.user.linkedinUrl ?? undefined,
              githubUrl: application.user.githubUrl ?? undefined,
              portfolioUrl: application.user.portfolioUrl ?? undefined,
              currentCompany: application.user.currentCompany ?? undefined,
              currentTitle: application.user.currentTitle ?? undefined,
              targetRole: application.user.targetRole ?? undefined,
              experienceLevel: application.user.experienceLevel ?? undefined,
              yearsExperience: application.user.yearsExperience ?? undefined,
              preferredLocations: application.user.preferredLocations,
              workAuthorization: application.user.workAuthorization ?? undefined,
              skills: application.user.skills,
              education: application.user.education ?? undefined,
              salaryExpectation: application.user.salaryExpectation ?? undefined,
            },
            coverLetter,
          },
        );

        this.logger.log(`AI agent result: ${result.success ? 'SUCCESS' : 'FAILED'} - ${result.error || 'No error'}`);
      } finally {
        await page.close();
      }

      // Update application status with cover letter and results
      await this.prisma.application.update({
        where: { id: applicationId },
        data: {
          status: result.success ? 'SUBMITTED' : 'FAILED',
          coverLetter: coverLetter || undefined,
          errorMessage: result.error || undefined,
          confirmationScreenshotUrl: result.screenshotPath || undefined,
          atsDetected: result.ats || undefined,
          manualActionUrl: result.manualActionUrl || undefined,
          submittedAt: result.success ? new Date() : null,
          formAnalysis: result.formAnalysis as any,
          aiStrategy: result.aiStrategy as any,
          filledFields: result.filledFields as any,
          agentLogs: result.agentLogs as any,
          screenshots: result.screenshots as any,
          processingTime: result.processingTime ?? null,
        },
      });

      if (result.success) {
        this.logger.log(`Successfully submitted application ${applicationId}`);
      } else {
        this.logger.error(
          `Failed to submit application ${applicationId}: ${result.error}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Error processing application ${applicationId}:`,
        error,
      );

      // Update application to FAILED
      await this.prisma.application.update({
        where: { id: applicationId },
        data: { status: 'FAILED' },
      });

      throw error;
    }
  }

  async getQueueStats() {
    const [waiting, active, completed, failed] = await Promise.all([
      this.queue.getWaitingCount(),
      this.queue.getActiveCount(),
      this.queue.getCompletedCount(),
      this.queue.getFailedCount(),
    ]);

    return {
      waiting,
      active,
      completed,
      failed,
    };
  }

  async onModuleDestroy() {
    await this.queue.close();
    await this.worker.close();
  }
}
