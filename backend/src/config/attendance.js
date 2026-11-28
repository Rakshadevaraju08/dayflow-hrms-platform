module.exports = {
  WORKDAY_START: { hour: 9, minute: 30 }, // 09:30 local time
  LATE_AFTER: { hour: 10, minute: 0 }, // 10:00 grace cutoff
  FULL_DAY_MINUTES: 480, // 8 hours
  HALF_DAY_MINUTES: 240, // 4 hours
  DEFAULT_ATTENDANCE_LIMIT: 20,
  ATTENDANCE_SOURCES: ['SELF', 'HR', 'SYSTEM'],
};
