/**
 * Extract YYYY-MM-DD from an ISO string or date-only string without shifting timezones.
 */
export const toDateKey = (value) => {
  if (!value) return '';
  if (typeof value === 'string') {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
    if (match) return match[1];
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
};

/**
 * Format a stored leave date (YYYY-MM-DD or UTC midnight ISO) safely in UTC.
 */
export const formatLeaveDate = (value) => {
  const key = toDateKey(value);
  if (!key) return '—';
  return new Date(`${key}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

/**
 * Today's YYYY-MM-DD key in local browser date.
 */
export const getTodayDateKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

/**
 * Shift a YYYY-MM-DD key by deltaDays in calendar days.
 */
export const shiftDateKey = (dateKey, deltaDays) => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey || '');
  if (!parts) return '';
  const d = new Date(
    Date.UTC(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]) + deltaDays)
  );
  return d.toISOString().slice(0, 10);
};

/**
 * Count working days, weekend days, and holiday days within [startKey, endKey].
 */
export const countWorkingDays = (startValue, endValue, holidayDateSet = new Set()) => {
  const startKey = toDateKey(startValue);
  const endKey = toDateKey(endValue);
  if (!startKey || !endKey) {
    return { totalDays: 0, workingDays: 0, excludedDays: 0, invalidRange: false };
  }

  const start = new Date(`${startKey}T00:00:00Z`);
  const end = new Date(`${endKey}T00:00:00Z`);
  if (end < start) {
    return { totalDays: 0, workingDays: 0, excludedDays: 0, invalidRange: true };
  }

  let totalDays = 0;
  let workingDays = 0;
  let excludedDays = 0;

  let cursor = new Date(start);
  while (cursor <= end) {
    totalDays += 1;
    const key = cursor.toISOString().slice(0, 10);
    const day = cursor.getUTCDay();
    if (day === 0 || day === 6 || holidayDateSet.has(key)) {
      excludedDays += 1;
    } else {
      workingDays += 1;
    }
    cursor = new Date(
      Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate() + 1)
    );
  }

  return { totalDays, workingDays, excludedDays, invalidRange: false };
};

export const formatLeaveTypeLabel = (leaveType) => {
  switch (String(leaveType || '').toUpperCase()) {
    case 'PAID':
      return 'Paid Leave';
    case 'SICK':
      return 'Sick Leave';
    case 'UNPAID':
      return 'Unpaid Leave';
    default:
      return leaveType || 'Leave';
  }
};
