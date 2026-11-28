module.exports = {
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/test/bootstrap.js'],
  testMatch: ['<rootDir>/test/**/*.test.js'],
  globalSetup: '<rootDir>/test/globalSetup.js',
  setupFilesAfterEnv: ['<rootDir>/test/setup.js'],
  maxWorkers: 1,
  collectCoverageFrom: ['src/services/**/*.js', 'src/controllers/**/*.js', '!src/controllers/healthController.js'],
  coverageThreshold: { global: { lines: 70 } },
};
