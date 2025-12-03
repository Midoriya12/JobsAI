const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

(async () => {
  const companies = await p.company.count();
  const active = await p.company.count({ where: { isActive: true } });
  const scraped = await p.company.count({ where: { lastScrapedAt: { not: null } } });
  const jobs = await p.job.count();
  const activeJobs = await p.job.count({ where: { isActive: true } });

  console.log(JSON.stringify({
    companies,
    active,
    scraped,
    pending: active - scraped,
    jobs,
    activeJobs
  }, null, 2));

  await p.$disconnect();
})();
