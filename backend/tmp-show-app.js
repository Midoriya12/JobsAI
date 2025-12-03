require('dotenv').config({path: __dirname + '/.env'});
const { PrismaClient } = require('./node_modules/@prisma/client');
const p = new PrismaClient();
(async () => {
  const id = '79908ca6-8ecf-451f-b694-e9f1c79dc093';
  const app = await p.application.findUnique({ where: { id }, include: { job: true, draft: true, user: true } });
  console.log(app ? { id: app.id, status: app.status, job: app.job?.title, company: app.job?.company, url: app.job?.url, draftFields: app.draft?.formSchema?.fields?.length, draftValues: app.draft ? Object.keys(app.draft.fieldValues||{}).length : 0, userResume: app.user?.resumeUrl } : 'not found');
  await p.$disconnect();
})();
