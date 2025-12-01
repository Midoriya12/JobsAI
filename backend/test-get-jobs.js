const { PrismaService } = require('./dist/prisma/prisma.service.js');
const { JobService } = require('./dist/job/job.service.js');
const { AutomationService } = require('./dist/automation/automation.service.js');

// Mock AutomationService
class MockAutomationService {
  async queueApplication() {
    console.log('[Mock] Queuing application');
  }
}

async function testGetJobs() {
  const prisma = new PrismaService();
  const automationService = new MockAutomationService();
  const jobService = new JobService(prisma, automationService);

  try {
    console.log('Testing getJobs for user: 65ea99a1-976d-4242-a92b-4cf7780aa95f');
    console.log('Starting timer...\n');

    const startTime = Date.now();
    const jobs = await jobService.getJobs('65ea99a1-976d-4242-a92b-4cf7780aa95f', 20);
    const duration = Date.now() - startTime;

    console.log(`\n✓ SUCCESS! Got ${jobs.length} jobs in ${duration}ms`);

    if (jobs.length > 0) {
      console.log('\nFirst job:');
      console.log('  Title:', jobs[0].title);
      console.log('  Company:', jobs[0].company);
      console.log('  Location:', jobs[0].location);
      console.log('  Description length:', jobs[0].description.length, 'chars');
    }
  } catch (error) {
    console.error('\n✗ ERROR:', error.message);
    console.error(error.stack);
  } finally {
    await prisma.$disconnect();
  }
}

testGetJobs();
