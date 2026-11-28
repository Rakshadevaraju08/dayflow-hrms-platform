const prisma = require('../src/config/prisma');
const { resetAndSeedTestData } = require('./fixtures');

global.testUsers = {};

beforeEach(async () => {
  global.testUsers = await resetAndSeedTestData(prisma);
});

afterAll(async () => prisma.$disconnect());
