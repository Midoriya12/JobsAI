const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

(async () => {
  console.log('\n🧪 TESTING DRAFT PREPARATION WORKFLOW\n');

  // 1. Check if orchestrator services are loaded
  console.log('1. Checking system components...');
  const jobs = await p.job.count({ where: { isActive: true } });
  console.log(`   ✅ ${jobs} active jobs in database`);

  // 2. Check if we have test users
  const users = await p.user.findMany({ take: 1 });
  if (users.length === 0) {
    console.log('   ⚠️  No users found - need to create test user first');
    console.log('   📝 Create user via: POST /auth/signup');
  } else {
    console.log(`   ✅ Found ${users.length} test user(s)`);

    // 3. Check for existing applications
    const apps = await p.application.findMany({
      where: { userId: users[0].id },
      include: { draft: true, job: true },
      orderBy: { createdAt: 'desc' },
      take: 5
    });

    if (apps.length === 0) {
      console.log('   ℹ️  No applications yet - swipe right on a job to create one');
    } else {
      console.log(`\n2. Found ${apps.length} application(s):\n`);

      apps.forEach((app, i) => {
        console.log(`   ${i + 1}. ${app.job.title} at ${app.job.company}`);
        console.log(`      Status: ${app.status}`);
        console.log(`      Has Draft: ${app.draft ? '✅ YES' : '❌ NO'}`);
        if (app.draft) {
          const fieldCount = Object.keys(app.draft.fieldValues).length;
          console.log(`      Draft Fields: ${fieldCount}`);
        }
        console.log('');
      });

      // Check queue status
      console.log('\n3. Checking BullMQ Queue Status:');
      console.log('   Use: GET /jobs/queue/status');
    }
  }

  console.log('\n📋 NEXT STEPS TO TEST:');
  console.log('   1. Create user: POST /auth/signup');
  console.log('   2. Login: POST /auth/login');
  console.log('   3. Get jobs: GET /jobs');
  console.log('   4. Swipe right: POST /jobs/swipe {jobId, direction: "RIGHT"}');
  console.log('   5. Check application: GET /jobs/applications/:id');
  console.log('   6. Get draft: GET /jobs/applications/:id/draft');
  console.log('   7. Test autofill: Use web/lib/autofill-client.ts\n');

  await p.$disconnect();
})();
