/**
 * Domain Field Mapping Service
 * 
 * Implements the "learn on first contact" system for form field selectors.
 * 
 * When a user successfully fills a form field (or corrects a failed autofill),
 * we store the working selector for that domain + field combination. Future
 * applications to the same domain can use the known-good selector.
 * 
 * This creates a feedback loop:
 * 1. First application to a domain: Use ATS handler + generic heuristics
 * 2. User corrects any failed fields
 * 3. Extension reports working selectors back to backend
 * 4. Future applications use learned selectors first
 */

import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AtsType } from '@prisma/client';

export interface FieldMappingInput {
  domain: string;
  fieldKey: string;
  selector: string;
  atsType?: AtsType;
  fieldLabel?: string;
  fieldType?: string;
  source?: 'auto' | 'manual';
}

export interface LearnedMapping {
  fieldKey: string;
  selector: string;
  confidence: number;
  source: string;
}

@Injectable()
export class DomainFieldMappingService {
  private readonly logger = new Logger(DomainFieldMappingService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Get all learned field mappings for a domain.
   * Returns mappings sorted by confidence (highest first).
   */
  async getMappingsForDomain(domain: string): Promise<LearnedMapping[]> {
    const mappings = await this.prisma.domainFieldMapping.findMany({
      where: { domain },
      orderBy: { confidence: 'desc' },
    });

    return mappings.map(m => ({
      fieldKey: m.fieldKey,
      selector: m.selector,
      confidence: m.confidence,
      source: m.source,
    }));
  }

  /**
   * Get a specific field mapping for a domain.
   */
  async getMapping(domain: string, fieldKey: string): Promise<LearnedMapping | null> {
    const mapping = await this.prisma.domainFieldMapping.findUnique({
      where: { domain_fieldKey: { domain, fieldKey } },
    });

    if (!mapping) return null;

    return {
      fieldKey: mapping.fieldKey,
      selector: mapping.selector,
      confidence: mapping.confidence,
      source: mapping.source,
    };
  }

  /**
   * Record a successful field mapping (selector worked).
   * Increases successCount and recalculates confidence.
   */
  async recordSuccess(input: FieldMappingInput): Promise<void> {
    const { domain, fieldKey, selector, atsType, fieldLabel, fieldType, source = 'auto' } = input;

    try {
      // First, try to get existing mapping to calculate new confidence
      const existing = await this.prisma.domainFieldMapping.findUnique({
        where: { domain_fieldKey: { domain, fieldKey } },
      });

      if (existing) {
        const newSuccessCount = existing.successCount + 1;
        const totalAttempts = newSuccessCount + existing.failureCount;
        const newConfidence = Math.min(1.0, newSuccessCount / totalAttempts);

        await this.prisma.domainFieldMapping.update({
          where: { domain_fieldKey: { domain, fieldKey } },
          data: {
            selector,
            lastSeenAt: new Date(),
            successCount: newSuccessCount,
            confidence: newConfidence,
            source,
            fieldLabel,
            fieldType,
          },
        });
      } else {
        await this.prisma.domainFieldMapping.create({
          data: {
            domain,
            fieldKey,
            selector,
            atsType,
            successCount: 1,
            failureCount: 0,
            confidence: 1.0,
            source,
            fieldLabel,
            fieldType,
          },
        });
      }

      this.logger.log(`Recorded successful mapping: ${domain} / ${fieldKey} -> ${selector}`);
    } catch (error) {
      this.logger.warn(`Failed to record mapping: ${error.message}`);
    }
  }

  /**
   * Record a failed field mapping (selector didn't work).
   * Increases failureCount and recalculates confidence.
   * If confidence drops too low, the mapping is deleted.
   */
  async recordFailure(domain: string, fieldKey: string): Promise<void> {
    try {
      const mapping = await this.prisma.domainFieldMapping.findUnique({
        where: { domain_fieldKey: { domain, fieldKey } },
      });

      if (!mapping) return;

      const newFailureCount = mapping.failureCount + 1;
      const totalAttempts = mapping.successCount + newFailureCount;
      const newConfidence = totalAttempts > 0 ? mapping.successCount / totalAttempts : 0;

      if (newConfidence <= 0.1 && totalAttempts >= 3) {
        // Delete mapping if confidence is too low after multiple attempts
        await this.prisma.domainFieldMapping.delete({
          where: { domain_fieldKey: { domain, fieldKey } },
        });
        this.logger.log(`Deleted low-confidence mapping: ${domain} / ${fieldKey}`);
      } else {
        await this.prisma.domainFieldMapping.update({
          where: { domain_fieldKey: { domain, fieldKey } },
          data: {
            failureCount: newFailureCount,
            confidence: newConfidence,
          },
        });
        this.logger.log(`Decreased confidence for: ${domain} / ${fieldKey} (now ${newConfidence.toFixed(2)})`);
      }
    } catch (error) {
      this.logger.warn(`Failed to record failure: ${error.message}`);
    }
  }

  /**
   * Bulk record mappings from extension feedback.
   * Called when extension reports which selectors worked/failed.
   */
  async recordBulkFeedback(
    domain: string,
    atsType: AtsType | undefined,
    successes: Array<{ fieldKey: string; selector: string; fieldLabel?: string; fieldType?: string }>,
    failures: string[], // fieldKeys that failed
  ): Promise<void> {
    // Record successes
    for (const success of successes) {
      await this.recordSuccess({
        domain,
        fieldKey: success.fieldKey,
        selector: success.selector,
        atsType,
        fieldLabel: success.fieldLabel,
        fieldType: success.fieldType,
        source: 'auto',
      });
    }

    // Record failures
    for (const fieldKey of failures) {
      await this.recordFailure(domain, fieldKey);
    }
  }
}
