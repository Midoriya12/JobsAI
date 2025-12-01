const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function getUser() {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        onboardingComplete: true,
      }
    });

    console.log('Found', users.length, 'users:');
    users.forEach((user, i) => {
      console.log(`\n${i + 1}. Name: ${user.name}`);
      console.log(`   Email: ${user.email}`);
      console.log(`   ID: ${user.id}`);
      console.log(`   Onboarding Complete: ${user.onboardingComplete}`);
    });

  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

getUser();
