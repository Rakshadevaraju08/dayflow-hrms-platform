const cron = require('node-cron');
const env = require('../config/env');
const attendanceService = require('../services/attendanceService');

const startAttendanceCron = () => {
  const task = cron.schedule(
    '30 23 * * *',
    async () => {
      try {
        const result = await attendanceService.markAbsentForDate();
        console.log(
          `[cron] mark-absent (${result.date}): created=${result.createdCount}${
            result.skipped ? ` skipped=${result.reason}` : ''
          }`
        );
      } catch (error) {
        console.error('[cron] mark-absent failed:', error);
      }
    },
    {
      timezone: env.APP_TIMEZONE,
    }
  );

  return task;
};

module.exports = { startAttendanceCron };
