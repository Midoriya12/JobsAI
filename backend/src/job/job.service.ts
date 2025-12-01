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
            this.logger.warn(`Duplicate swipe ignored for user ${userId} job ${jobId}`);
        }

        // If swiped right, create an application and queue it for automation
        if (direction === 'RIGHT') {
            const application = await this.prisma.application.create({
                data: {
                    userId,
                    jobId,
                    status: 'PENDING',
                },
            });

            // Queue the application for automated submission
            try {
                await this.automationService.queueApplication(
                    application.id,
                    userId,
                    jobId,
                );
                this.logger.log(
                    `Queued application ${application.id} for automated submission`,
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
            include: { job: true },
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
                status: 'PENDING',
                errorMessage: null,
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
}
