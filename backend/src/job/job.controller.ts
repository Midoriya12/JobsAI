import { Controller, Get, Post, Body, UseGuards, Request, Query } from '@nestjs/common';
import { JobService } from './job.service';
import { AuthGuard } from '@nestjs/passport';
import { JobScraperSchedulerService } from './job-scraper-scheduler.service';
import { AutomationService } from '../automation/automation.service';

@Controller('jobs')
export class JobController {
    constructor(
        private readonly jobService: JobService,
        private readonly jobScraperSchedulerService: JobScraperSchedulerService,
        private readonly automationService: AutomationService,
    ) { }

    @UseGuards(AuthGuard('jwt'))
    @Get()
    getJobs(@Request() req, @Query('limit') limit?: string) {
        return this.jobService.getJobs(req.user.id, limit ? parseInt(limit) : 20);
    }

    @UseGuards(AuthGuard('jwt'))
    @Post('swipe')
    swipeJob(@Request() req, @Body() body: { jobId: string; direction: 'RIGHT' | 'LEFT' }) {
        return this.jobService.swipeJob(req.user.id, body.jobId, body.direction);
    }

    @UseGuards(AuthGuard('jwt'))
    @Get('applications')
    getApplications(@Request() req) {
        return this.jobService.getApplications(req.user.id);
    }

    @UseGuards(AuthGuard('jwt'))
    @Get('applications/:id')
    getApplicationDetail(@Request() req) {
        const applicationId = req.params.id;
        return this.jobService.getApplicationById(applicationId, req.user.id);
    }

    @UseGuards(AuthGuard('jwt'))
    @Post('applications/:id/resume')
    resumeApplication(@Request() req) {
        const applicationId = req.params.id;
        return this.jobService.resumeApplication(applicationId, req.user.id);
    }

    @UseGuards(AuthGuard('jwt'))
    @Post('scrape')
    async triggerScrape() {
        return {
            message: 'Scrape triggered',
            jobsScraped: await this.jobScraperSchedulerService.triggerManualScraping(),
        };
    }

    @UseGuards(AuthGuard('jwt'))
    @Get('queue/status')
    async getQueueStatus() {
        return this.automationService.getQueueStats();
    }
}
