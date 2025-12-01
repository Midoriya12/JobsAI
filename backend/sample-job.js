const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const job = await prisma.job.findFirst();
  if (job) {
    console.log('Sample Job Data:');
    console.log('Title:', job.title);
    console.log('Company:', job.company);
    console.log('Location:', job.location);
    console.log('Description length:', job.description.length);
    console.log('Description preview:', job.description.substring(0, 300) + '...');
    console.log('URL:', job.url);
    console.log('Source:', job.source);
  } else {
    console.log('No jobs found in database');
  }
  await prisma.$disconnect();
}

main().catch(console.error);
