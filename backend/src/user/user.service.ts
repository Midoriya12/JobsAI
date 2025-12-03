import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { OpenAIService } from '../openai/openai.service';

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);

  constructor(
    private prisma: PrismaService,
    private storageService: StorageService,
    private openaiService: OpenAIService,
  ) {}

  async getProfile(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        location: true,
        resumeUrl: true,
        phone: true,
        linkedinUrl: true,
        githubUrl: true,
        portfolioUrl: true,
        currentCompany: true,
        currentTitle: true,
        targetRole: true,
        experienceLevel: true,
        yearsExperience: true,
        preferredLocations: true,
        workAuthorization: true,
        visaSponsorshipNeeded: true,
        openToRelocation: true,
        skills: true,
        education: true,
        certifications: true,
        salaryExpectation: true,
        willingToRelocate: true,
        onboardingComplete: true,
        qnaWhyThisRole: true,
        qnaTellMeAboutYourself: true,
        qnaStrengths: true,
        qnaProjectHighlight: true,
        qnaCareerGoals: true,
        createdAt: true,
        updatedAt: true,
        applicationProfile: true,
      },
    });
  }

  async updateProfile(userId: string, data: any) {
    return this.prisma.user.update({
      where: { id: userId },
      data,
    });
  }

  async uploadResume(userId: string, file: Express.Multer.File) {
    try {
      // Upload to S3
      const resumeUrl = await this.storageService.uploadResume(userId, file);

      // Update user record with resume URL
      await this.prisma.user.update({
        where: { id: userId },
        data: { resumeUrl },
      });

      this.logger.log(`Resume uploaded for user ${userId}: ${resumeUrl}`);

      return { resumeUrl };
    } catch (error) {
      this.logger.error('Error uploading resume:', error);
      throw error;
    }
  }

  async saveResume(userId: string, filePath: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { resumeUrl: filePath },
    });
  }

  async getOrCreateApplicationProfile(userId: string) {
    const existing = await this.prisma.applicationProfile.findUnique({
      where: { userId },
    });
    if (existing) return existing;

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    return this.prisma.applicationProfile.create({
      data: {
        userId,
        fullName: user?.name ?? user?.email ?? 'Applicant',
        email: user?.email,
        phone: user?.phone,
        location: user?.location ?? user?.preferredLocations?.[0],
        workAuthorization: user?.workAuthorization,
        visaSponsorshipNeeded: user?.visaSponsorshipNeeded ?? false,
        openToRelocation:
          user?.openToRelocation ?? user?.willingToRelocate ?? false,
        preferredLocations: user?.preferredLocations ?? [],
        salaryExpectation: user?.salaryExpectation,
        github: user?.githubUrl,
        linkedin: user?.linkedinUrl,
        portfolioUrl: user?.portfolioUrl,
        defaultResumeUrl: user?.resumeUrl,
        qna: {
          why_this_role: user?.qnaWhyThisRole,
          tell_me_about_yourself: user?.qnaTellMeAboutYourself,
          strengths: user?.qnaStrengths,
          project_highlight: user?.qnaProjectHighlight,
          career_goals: user?.qnaCareerGoals,
        },
      },
    });
  }

  async updateApplicationProfile(userId: string, data: any) {
    await this.getOrCreateApplicationProfile(userId);
    return this.prisma.applicationProfile.update({
      where: { userId },
      data,
    });
  }
}
