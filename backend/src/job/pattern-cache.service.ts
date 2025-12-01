import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PatternCacheService {
  constructor(private prisma: PrismaService) {}

  async get(companyName: string) {
    const cached = await this.prisma.scraperPattern.findUnique({
      where: { companyName },
    });

    if (!cached) return null;

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    if (cached.lastVerified < sevenDaysAgo) return null;

    return cached;
  }

  async save(companyName: string, careerUrl: string, pattern: any) {
    await this.prisma.scraperPattern.upsert({
      where: { companyName },
      update: {
        pattern,
        careerUrl,
        lastVerified: new Date(),
        successCount: { increment: 1 },
      },
      create: {
        companyName,
        careerUrl,
        pattern,
        lastVerified: new Date(),
        successCount: 1,
        failureCount: 0,
      },
    });
  }

  async invalidate(companyName: string) {
    try {
      await this.prisma.scraperPattern.update({
        where: { companyName },
        data: { failureCount: { increment: 1 } },
      });
    } catch {
      // ignore if missing
    }
  }

  async getAll() {
    return this.prisma.scraperPattern.findMany();
  }
}
