const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const pending = await p.company.count({ where: { isActive: true, lastScrapedAt: null } });
  const total = await p.company.count({ where: { isActive: true } });
  const jobs = await p.job.count({ where: { isActive: true } });
  console.log('Current state:', { pending, total, jobs });
  await p.$disconnect();
})();
