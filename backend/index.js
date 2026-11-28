const env = require('./src/config/env');
const app = require('./src/app');
const prisma = require('./src/config/prisma');
const { startAttendanceCron } = require('./src/jobs/attendanceCron');

const attendanceCronTask = startAttendanceCron();

const server = app.listen(env.PORT, () => {
  console.log(`Server is running on port ${env.PORT}`);
});

let isShuttingDown = false;

const shutdown = async (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);

  if (attendanceCronTask) {
    attendanceCronTask.stop();
  }

  server.close(async (serverErr) => {
    if (serverErr) {
      console.error('Error closing HTTP server:', serverErr);
    }
    try {
      await prisma.$disconnect();
      process.exit(serverErr ? 1 : 0);
    } catch (disconnectErr) {
      console.error('Error disconnecting Prisma client:', disconnectErr);
      process.exit(1);
    }
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
