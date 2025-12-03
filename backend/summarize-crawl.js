const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

(async () => {
  const companies = await p.company.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' }
  });

  const scraped = companies.filter(c => c.lastScrapedAt !== null);
  const pending = companies.filter(c => c.lastScrapedAt === null);

  console.log('\n=== ATS CRAWL SUMMARY ===\n');
  console.log(`Total Companies: ${companies.length}`);
  console.log(`Scraped: ${scraped.length}`);
  console.log(`Pending: ${pending.length}`);
  console.log(`Total Jobs: ${companies.reduce((sum, c) => sum + c.jobCount, 0)}\n`);

  console.log('✅ SUCCESSFULLY SCRAPED:');
  scraped.forEach(c => {
    console.log(`  ${c.name.padEnd(20)} (${c.atsType.padEnd(10)}) → ${c.jobCount.toString().padStart(4)} jobs`);
  });

  if (pending.length > 0) {
    console.log('\n❌ NOT SCRAPED YET:');
    pending.forEach(c => {
      console.log(`  ${c.name.padEnd(20)} (${c.atsType.padEnd(10)}) → ${c.scrapeErrors} errors`);
    });
  }

  const byAts = companies.reduce((acc, c) => {
    if (!acc[c.atsType]) acc[c.atsType] = { count: 0, jobs: 0 };
    acc[c.atsType].count++;
    acc[c.atsType].jobs += c.jobCount;
    return acc;
  }, {});

  console.log('\n📊 BY ATS TYPE:');
  Object.entries(byAts).forEach(([ats, stats]) => {
    console.log(`  ${ats.padEnd(15)}: ${stats.count} companies, ${stats.jobs} jobs`);
  });

  await p.$disconnect();
})();
