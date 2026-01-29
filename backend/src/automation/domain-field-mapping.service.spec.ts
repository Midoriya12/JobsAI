import { Test, TestingModule } from '@nestjs/testing';
import { DomainFieldMappingService } from './domain-field-mapping.service';
import { PrismaService } from '../prisma/prisma.service';
import { AtsType } from '@prisma/client';

describe('DomainFieldMappingService', () => {
  let service: DomainFieldMappingService;
  let prisma: PrismaService;

  const mockPrisma = {
    domainFieldMapping: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      upsert: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DomainFieldMappingService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<DomainFieldMappingService>(DomainFieldMappingService);
    prisma = module.get<PrismaService>(PrismaService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getMappingsForDomain', () => {
    it('should return mappings sorted by confidence', async () => {
      const mockMappings = [
        { fieldKey: 'email', selector: 'input[type="email"]', confidence: 0.9, source: 'auto' },
        { fieldKey: 'phone', selector: 'input[type="tel"]', confidence: 1.0, source: 'auto' },
      ];
      mockPrisma.domainFieldMapping.findMany.mockResolvedValue(mockMappings);

      const result = await service.getMappingsForDomain('example.com');

      expect(mockPrisma.domainFieldMapping.findMany).toHaveBeenCalledWith({
        where: { domain: 'example.com' },
        orderBy: { confidence: 'desc' },
      });
      expect(result).toHaveLength(2);
      expect(result[0].fieldKey).toBe('email');
    });

    it('should return empty array for unknown domain', async () => {
      mockPrisma.domainFieldMapping.findMany.mockResolvedValue([]);

      const result = await service.getMappingsForDomain('unknown.com');

      expect(result).toEqual([]);
    });
  });

  describe('getMapping', () => {
    it('should return specific mapping', async () => {
      const mockMapping = {
        fieldKey: 'email',
        selector: 'input[type="email"]',
        confidence: 1.0,
        source: 'auto',
      };
      mockPrisma.domainFieldMapping.findUnique.mockResolvedValue(mockMapping);

      const result = await service.getMapping('example.com', 'email');

      expect(result).toEqual(mockMapping);
    });

    it('should return null for non-existent mapping', async () => {
      mockPrisma.domainFieldMapping.findUnique.mockResolvedValue(null);

      const result = await service.getMapping('example.com', 'nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('recordSuccess', () => {
    it('should create new mapping if not exists', async () => {
      mockPrisma.domainFieldMapping.findUnique.mockResolvedValue(null);
      mockPrisma.domainFieldMapping.create.mockResolvedValue({});

      await service.recordSuccess({
        domain: 'example.com',
        fieldKey: 'email',
        selector: 'input[type="email"]',
        atsType: AtsType.GREENHOUSE,
      });

      expect(mockPrisma.domainFieldMapping.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          domain: 'example.com',
          fieldKey: 'email',
          selector: 'input[type="email"]',
          successCount: 1,
          failureCount: 0,
          confidence: 1.0,
        }),
      });
    });

    it('should update existing mapping and increase confidence', async () => {
      mockPrisma.domainFieldMapping.findUnique.mockResolvedValue({
        successCount: 5,
        failureCount: 1,
        confidence: 0.83,
      });
      mockPrisma.domainFieldMapping.update.mockResolvedValue({});

      await service.recordSuccess({
        domain: 'example.com',
        fieldKey: 'email',
        selector: 'input[type="email"]',
      });

      expect(mockPrisma.domainFieldMapping.update).toHaveBeenCalledWith({
        where: { domain_fieldKey: { domain: 'example.com', fieldKey: 'email' } },
        data: expect.objectContaining({
          successCount: 6,
          confidence: expect.any(Number), // 6/7 ≈ 0.857
        }),
      });
    });
  });

  describe('recordFailure', () => {
    it('should decrease confidence on failure', async () => {
      mockPrisma.domainFieldMapping.findUnique.mockResolvedValue({
        successCount: 5,
        failureCount: 1,
        confidence: 0.83,
      });
      mockPrisma.domainFieldMapping.update.mockResolvedValue({});

      await service.recordFailure('example.com', 'email');

      expect(mockPrisma.domainFieldMapping.update).toHaveBeenCalledWith({
        where: { domain_fieldKey: { domain: 'example.com', fieldKey: 'email' } },
        data: expect.objectContaining({
          failureCount: 2,
          confidence: expect.any(Number), // 5/7 ≈ 0.714
        }),
      });
    });

    it('should delete mapping when confidence too low', async () => {
      mockPrisma.domainFieldMapping.findUnique.mockResolvedValue({
        successCount: 0,
        failureCount: 3,
        confidence: 0.0,
      });
      mockPrisma.domainFieldMapping.delete.mockResolvedValue({});

      await service.recordFailure('example.com', 'email');

      expect(mockPrisma.domainFieldMapping.delete).toHaveBeenCalled();
    });
  });
});

