const prisma = require('../src/config/prisma');
const { resetAndSeedTestData } = require('./fixtures');

resetAndSeedTestData(prisma)
  .then(() => console.log('Seeded minimal Dayflow test fixtures.'))
  .catch((error) => {
    console.error('Failed to seed the Dayflow test database:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
