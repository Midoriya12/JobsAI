const { PrismaClient } = require('./node_modules/@prisma/client');
const p = new PrismaClient();

(async () => {
  console.log('\n🔍 CRAWL VERIFICATION REPORT\n');
  console.log('=' .repeat(60));

  const companies = await p.company.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' }
  });

  const scraped = companies.filter(c => c.lastScrapedAt !== null);
  const pending = companies.filter(c => c.lastScrapedAt === null);
  const totalJobs = await p.job.count();
  const activeJobs = await p.job.count({ where: { isActive: true } });

  console.log(`\n📊 OVERALL STATS:`);
  console.log(`   Total Companies: ${companies.length}`);
  console.log(`   ✅ Scraped: ${scraped.length} (${((scraped.length/companies.length)*100).toFixed(1)}%)`);
  console.log(`   ❌ Pending: ${pending.length}`);
  console.log(`   📦 Total Jobs: ${totalJobs} (${activeJobs} active)`);

  // Group by ATS type
  const byAts = {};
  for (const c of scraped) {
    if (!byAts[c.atsType]) byAts[c.atsType] = { count: 0, jobs: 0, companies: [] };
    byAts[c.atsType].count++;
    byAts[c.atsType].jobs += c.jobCount;
    byAts[c.atsType].companies.push(c.name);
  }

  console.log(`\n📈 BY ATS TYPE:`);
  for (const [ats, stats] of Object.entries(byAts)) {
    console.log(`   ${ats.padEnd(12)}: ${stats.count} companies, ${stats.jobs} jobs`);
  }

  // Show improvements from previous crawl
  const greenhouse = scraped.filter(c => c.atsType === 'GREENHOUSE');
  const workday = scraped.filter(c => c.atsType === 'WORKDAY');
  const previousGreenhouse = 20; // From previous test
  const previousWorkday = 0;

  console.log(`\n🆕 IMPROVEMENTS:`);
  if (greenhouse.length > previousGreenhouse) {
    console.log(`   ✅ Greenhouse: +${greenhouse.length - previousGreenhouse} companies (retry logic working!)`);
  }
  if (workday.length > previousWorkday) {
    console.log(`   ✅ Workday: +${workday.length - previousWorkday} companies (multi-site retry working!)`);
  }

  if (pending.length > 0) {
    console.log(`\n❌ STILL FAILING (${pending.length} companies):`);
    const failedByType = {};
    for (const c of pending) {
      if (!failedByType[c.atsType]) failedByType[c.atsType] = [];
      failedByType[c.atsType].push(`${c.name} (${c.scrapeErrors} errors)`);
    }
    for (const [ats, companies] of Object.entries(failedByType)) {
      console.log(`\n   ${ats}:`);
      companies.forEach(c => console.log(`     - ${c}`));
    }
  }

  console.log(`\n✅ SUCCESSFULLY SCRAPED (${scraped.length} companies):`);
  scraped.sort((a, b) => b.jobCount - a.jobCount).slice(0, 10).forEach((c, i) => {
    console.log(`   ${(i+1).toString().padStart(2)}. ${c.name.padEnd(20)} (${c.atsType.padEnd(10)}) → ${c.jobCount.toString().padStart(4)} jobs`);
  });

  console.log(`\n` + '=' .repeat(60));
  console.log(`Report generated: ${new Date().toLocaleString()}\n`);

  await p.$disconnect();
})();
