const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const job = await prisma.job.findFirst({
    where: { source: 'greenhouse' }
  });

  if (job) {
    console.log('='.repeat(80));
    console.log('GREENHOUSE JOB SAMPLE');
    console.log('='.repeat(80));
    console.log('\nTitle:', job.title);
    console.log('Company:', job.company);
    console.log('Location:', job.location);
    console.log('URL:', job.url);
    console.log('Description length:', job.description.length, 'characters');
    console.log('\n--- Description ---');
    console.log(job.description);
    console.log('='.repeat(80));
  } else {
    console.log('No Greenhouse jobs found');
  }
  await prisma.$disconnect();
}

main().catch(console.error);
