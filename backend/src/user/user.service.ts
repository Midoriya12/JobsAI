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
                skills: true,
                education: true,
                certifications: true,
                salaryExpectation: true,
                willingToRelocate: true,
                onboardingComplete: true,
                createdAt: true,
                updatedAt: true,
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
}
