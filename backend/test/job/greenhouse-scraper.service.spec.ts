import { GreenhouseScraperService } from '../../src/job/greenhouse-scraper.service';

const mockPrisma = {
  job: {
    upsert: jest.fn(),
  },
};

const mockAtsDetector = {
  detect: jest.fn().mockReturnValue('GREENHOUSE'),
};

describe('GreenhouseScraperService', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    // Mock fetch globally
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        jobs: [
          {
            id: 123,
            title: 'Test Job',
            absolute_url: 'https://example.com/job/123',
            location: { name: 'Remote' },
          },
        ],
      }),
    }) as any;
  });

  it('saves jobs from greenhouse boards', async () => {
    const svc = new GreenhouseScraperService(mockPrisma as any, mockAtsDetector as any);
    const count = await svc.scrapeBoards();
    expect(count).toBeGreaterThan(0);
    expect(mockPrisma.job.upsert).toHaveBeenCalled();
  });
});
