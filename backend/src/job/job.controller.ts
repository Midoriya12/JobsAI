import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  UseGuards,
  Request,
  Query,
} from '@nestjs/common';
import { JobService } from './job.service';
import { AuthGuard } from '@nestjs/passport';
import { JobScraperSchedulerService } from './job-scraper-scheduler.service';
import { AutomationService } from '../automation/automation.service';
import { DomainFieldMappingService } from '../automation/domain-field-mapping.service';
import { AtsType } from '@prisma/client';

@Controller('jobs')
export class JobController {
  constructor(
    private readonly jobService: JobService,
    private readonly jobScraperSchedulerService: JobScraperSchedulerService,
    private readonly automationService: AutomationService,
    private readonly domainMappings: DomainFieldMappingService,
  ) {}

  @UseGuards(AuthGuard('jwt'))
  @Get()
  getJobs(@Request() req, @Query('limit') limit?: string) {
    return this.jobService.getJobs(req.user.id, limit ? parseInt(limit) : 20);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('swipe')
  swipeJob(
    @Request() req,
    @Body() body: { jobId: string; direction: 'RIGHT' | 'LEFT' },
  ) {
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
    @Post('applications/:id/prepare')
    prepareApplication(@Request() req) {
        const applicationId = req.params.id;
        return this.jobService.prepareApplication(applicationId, req.user.id);
    }

    @UseGuards(AuthGuard('jwt'))
    @Post('applications/:id/resume')
    resumeApplication(@Request() req) {
        const applicationId = req.params.id;
        return this.jobService.resumeApplication(applicationId, req.user.id);
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('applications/:id/draft')
  getApplicationDraft(@Request() req) {
    const applicationId = req.params.id;
    return this.jobService.getApplicationDraft(applicationId, req.user.id);
  }

  @UseGuards(AuthGuard('jwt'))
  @Patch('applications/:id/draft')
  updateDraftFieldValues(
    @Request() req,
    @Body() body: { fieldUpdates: Record<string, string> },
  ) {
    const applicationId = req.params.id;
    return this.jobService.updateDraftFieldValues(
      applicationId,
      req.user.id,
      body.fieldUpdates,
    );
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('applications/:id/open')
  markOpened(@Request() req) {
    const applicationId = req.params.id;
    return this.jobService.markUserOpened(applicationId, req.user.id);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('applications/:id/submitted')
  markSubmitted(@Request() req) {
    const applicationId = req.params.id;
    return this.jobService.markSubmitted(applicationId, req.user.id);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('applications/:id/retry')
  retryApplication(@Request() req) {
    const applicationId = req.params.id;
    return this.jobService.resumeApplication(applicationId, req.user.id);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('scrape')
  async triggerScrape() {
    return {
      message: 'Scrape triggered',
      jobsScraped:
        await this.jobScraperSchedulerService.triggerManualScraping(),
    };
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('queue/status')
  async getQueueStatus() {
    return this.automationService.getQueueStats();
  }

  // ============================================================================
  // Extension API Endpoints
  // ============================================================================

  /**
   * Report field mapping feedback from the browser extension.
   * Called after autofill to record which selectors worked/failed.
   */
  @UseGuards(AuthGuard('jwt'))
  @Post('applications/:id/field-feedback')
  async reportFieldFeedback(
    @Request() req,
    @Body() body: {
      domain: string;
      atsType?: AtsType;
      successes: Array<{
        fieldKey: string;
        selector: string;
        fieldLabel?: string;
        fieldType?: string;
      }>;
      failures: string[]; // fieldKeys that failed
    },
  ) {
    await this.domainMappings.recordBulkFeedback(
      body.domain,
      body.atsType,
      body.successes,
      body.failures,
    );
    return { success: true, message: 'Feedback recorded' };
  }

  /**
   * Get learned field mappings for a domain.
   * Used by extension to get known-good selectors before autofill.
   */
  @UseGuards(AuthGuard('jwt'))
  @Get('field-mappings')
  async getFieldMappings(@Query('domain') domain: string) {
    if (!domain) {
      return { mappings: [] };
    }
    const mappings = await this.domainMappings.getMappingsForDomain(domain);
    return { mappings };
  }
}
