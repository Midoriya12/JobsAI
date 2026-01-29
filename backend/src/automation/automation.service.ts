import { Injectable, Logger } from '@nestjs/common';
import { Queue, Worker, Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { OrchestratorAgentService } from './orchestrator-agent.service';

export interface ApplicationJob {
  applicationId: string;
  userId: string;
  jobId: string;
}

/**
 * Handles background preparation of applications (form inspection + LLM mapping).
 * This intentionally stops short of submission to respect the "last-mile human" flow.
 */
@Injectable()
export class AutomationService {
  private readonly logger = new Logger(AutomationService.name);
  private queue: Queue<ApplicationJob>;
  private worker: Worker<ApplicationJob>;

  constructor(
    private prisma: PrismaService,
    private orchestratorAgent: OrchestratorAgentService,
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
        concurrency: 2, // prepare 2 drafts at a time
      },
    );

    this.worker.on('completed', (job) => {
      this.logger.log(`Application ${job.data.applicationId} draft ready`);
    });

    this.worker.on('failed', async (job, err) => {
      this.logger.error(
        `Application ${job?.data?.applicationId} failed: ${err.message}`,
      );

      const applicationId = job?.data?.applicationId;
      if (!applicationId) return;

      try {
        await this.prisma.application.update({
          where: { id: applicationId },
          data: { status: 'FAILED', lastError: err.message, errorMessage: err.message },
        });
        await this.recordStatus(applicationId, 'FAILED', err.message);
      } catch (updateError: any) {
        this.logger.error(
          `Failed to persist failed status for application ${applicationId}: ${updateError?.message}`,
        );
      }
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
    await this.queue.add('prepare', {
      applicationId,
      userId,
      jobId,
    });

    this.logger.log(`Queued application ${applicationId} for preparation`);
  }

  private async processApplication(data: ApplicationJob): Promise<void> {
    const { applicationId } = data;
    await this.orchestratorAgent.prepareDraft(applicationId);
  }

  private async recordStatus(
    applicationId: string,
    status: string,
    notes?: string,
  ) {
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
