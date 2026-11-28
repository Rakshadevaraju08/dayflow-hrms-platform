import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DatePicker } from '../../components/ui/DatePicker';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/Table';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorState } from '../../components/common/ErrorState';
import { attendanceService } from '../../services/attendanceService';
import { useToast } from '../../hooks/useToast';
import { cn } from '../../lib/utils';

const formatDurationFromMs = (ms) => {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
};

const formatMinutes = (minutes) => {
  if (minutes === null || minutes === undefined) return '—';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs}h ${mins}m`;
};

const formatTime = (dateStr) => {
  if (!dateStr) return '--:--';
  return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const shiftMonth = (monthStr, delta) => {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

const formatMonthLabel = (monthStr) => {
  const [y, m] = monthStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

const CALENDAR_CELL_STYLES = {
  PRESENT: 'bg-green-50 border-green-200 text-green-900',
  HALF_DAY: 'bg-amber-50 border-amber-200 text-amber-900',
  ABSENT: 'bg-red-50 border-red-200 text-red-900',
  LEAVE: 'bg-brand-50 border-brand-200 text-brand-900',
  HOLIDAY: 'bg-purple-50 border-purple-200 text-purple-900',
  WEEKEND: 'bg-surface-50 border-surface-100 text-surface-400',
};

const STATUS_LABELS = {
  PRESENT: 'Present',
  HALF_DAY: 'Half-day',
  ABSENT: 'Absent',
  LEAVE: 'Leave',
  HOLIDAY: 'Holiday',
  WEEKEND: 'Weekend',
};

const EMPTY_MONTH_DATA = {
  records: [],
  summary: {
    present: 0,
    halfDay: 0,
    absent: 0,
    leave: 0,
    late: 0,
    totalWorkMinutes: 0,
    avgWorkMinutes: 0,
  },
  calendar: [],
};

export function Attendance() {
  const toast = useToast();

  const [todayInfo, setTodayInfo] = useState(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [elapsedText, setElapsedText] = useState('0h 00m 00s');

  const [month, setMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [monthData, setMonthData] = useState(EMPTY_MONTH_DATA);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);

  const refreshAttendance = useCallback((targetMonth) => {
    return Promise.all([
      attendanceService.getToday(),
      attendanceService.getMyAttendance({ month: targetMonth }),
    ]).then(([todayRes, monthRes]) => {
      const tData = todayRes.data;
      setTodayInfo(tData);
      if (tData?.serverTime) {
        setClockOffsetMs(Date.parse(tData.serverTime) - Date.now());
      }
      setMonthData(monthRes.data || EMPTY_MONTH_DATA);
      setError(null);
    });
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      attendanceService.getToday(),
      attendanceService.getMyAttendance({ month }),
    ])
      .then(([todayRes, monthRes]) => {
        if (!active) return;
        const tData = todayRes.data;
        setTodayInfo(tData);
        if (tData?.serverTime) {
          setClockOffsetMs(Date.parse(tData.serverTime) - Date.now());
        }
        setMonthData(monthRes.data || EMPTY_MONTH_DATA);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load attendance.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [month]);

  const activeCheckIn = todayInfo?.record?.checkIn;
  const activeCheckOut = todayInfo?.record?.checkOut;

  useEffect(() => {
    if (!activeCheckIn || activeCheckOut) return undefined;

    const updateTimer = () => {
      const serverNowMs = Date.now() + clockOffsetMs;
      setElapsedText(formatDurationFromMs(serverNowMs - Date.parse(activeCheckIn)));
    };
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [activeCheckIn, activeCheckOut, clockOffsetMs]);

  const handleCheckIn = async () => {
    setActionLoading(true);
    try {
      await attendanceService.checkIn();
      toast.success('Checked in successfully.');
      await refreshAttendance(month);
    } catch (err) {
      toast.error(err.message || 'Failed to check in.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCheckOut = async () => {
    setActionLoading(true);
    try {
      await attendanceService.checkOut();
      toast.success('Checked out successfully.');
      await refreshAttendance(month);
    } catch (err) {
      toast.error(err.message || 'Failed to check out.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleMonthChange = (nextMonth) => {
    if (!nextMonth) return;
    setLoading(true);
    setMonth(nextMonth);
  };

  if (loading) return <LoadingState message="Loading attendance..." />;
  if (error) {
    return (
      <ErrorState
        message={error}
        onRetry={() => {
          setLoading(true);
          refreshAttendance(month)
            .catch((err) => setError(err.message || 'Failed to load attendance.'))
            .finally(() => setLoading(false));
        }}
      />
    );
  }

  const todayRecord = todayInfo?.record || null;
  let attendanceState = 'BEFORE';
  if (todayRecord?.checkOut) attendanceState = 'COMPLETED';
  else if (todayRecord?.checkIn) attendanceState = 'CHECKED_IN';
  else if (todayRecord) attendanceState = 'RECORDED';

  const todayDisplay = todayInfo?.date
    ? new Date(`${todayInfo.date}T00:00:00Z`).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '';

  const summaryCards = [
    { label: 'Present', value: monthData.summary.present, tone: 'text-green-700' },
    { label: 'Half Day', value: monthData.summary.halfDay, tone: 'text-amber-700' },
    { label: 'Absent', value: monthData.summary.absent, tone: 'text-red-700' },
    { label: 'On Leave', value: monthData.summary.leave, tone: 'text-brand-700' },
    { label: 'Late Check-ins', value: monthData.summary.late, tone: 'text-orange-700' },
    {
      label: 'Avg Work Hours',
      value: formatMinutes(monthData.summary.avgWorkMinutes),
      tone: 'text-surface-900',
    },
  ];

  const firstDayOfMonth = monthData.calendar[0]?.dayOfWeek;
  const leadingEmptyCount =
    firstDayOfMonth === undefined ? 0 : (firstDayOfMonth + 6) % 7;

  const canAttemptCheckIn =
    attendanceState === 'BEFORE' &&
    !todayInfo?.isWeekend &&
    !todayInfo?.holiday &&
    !todayInfo?.onLeave;

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-surface-900 mb-1">
          My Attendance
        </h1>
        <p className="text-surface-500 font-medium">
          Track daily check-ins, working hours, and monthly attendance.
        </p>
      </div>

      {/* Month Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {summaryCards.map((item) => (
          <StatCard
            key={item.label}
            label={item.label}
            value={item.value}
            valueClassName={cn('text-2xl', item.tone)}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Today Card */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="border-transparent shadow-soft bg-white overflow-hidden">
            <div className="bg-brand-50 p-6 flex flex-col gap-1 border-b border-brand-100">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-brand-900">Today&apos;s Attendance</h2>
                {todayRecord?.isLate && <StatusBadge status="LATE" />}
              </div>
              <p className="text-sm font-medium text-brand-700/80">{todayDisplay}</p>
            </div>

            <CardContent className="p-6">
              <div className="flex flex-col items-center justify-center py-5 mb-4">
                <div
                  className={cn(
                    'w-20 h-20 rounded-full flex items-center justify-center mb-4 shadow-sm',
                    attendanceState === 'BEFORE'
                      ? 'bg-surface-100 text-surface-400'
                      : attendanceState === 'CHECKED_IN'
                      ? 'bg-brand-100 text-brand-600'
                      : 'bg-green-100 text-green-600'
                  )}
                >
                  {attendanceState === 'BEFORE' ? (
                    <Clock size={32} aria-hidden="true" />
                  ) : attendanceState === 'CHECKED_IN' ? (
                    <div className="w-4 h-4 rounded-full bg-brand-500 animate-pulse" />
                  ) : (
                    <CheckCircle2 size={32} aria-hidden="true" />
                  )}
                </div>

                <h3 className="text-2xl font-bold text-surface-900 mb-1 tabular-nums">
                  {attendanceState === 'BEFORE'
                    ? 'Not Checked In'
                    : attendanceState === 'CHECKED_IN'
                    ? elapsedText
                    : attendanceState === 'COMPLETED'
                    ? todayRecord?.workingHours || formatMinutes(todayRecord?.workMinutes)
                    : STATUS_LABELS[todayRecord?.status] || todayRecord?.status}
                </h3>
                <p className="text-sm font-medium text-surface-500 text-center">
                  {todayInfo?.holiday
                    ? `Public Holiday: ${todayInfo.holiday.name}`
                    : todayInfo?.isWeekend
                    ? 'Weekend — no check-in required'
                    : todayInfo?.onLeave
                    ? 'You are on approved leave today'
                    : attendanceState === 'BEFORE'
                    ? 'Ready to start your workday?'
                    : attendanceState === 'CHECKED_IN'
                    ? 'Live working time'
                    : 'Attendance completed for today'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-6 p-4 bg-surface-50 rounded-2xl border border-surface-100">
                <div className="text-center border-r border-surface-200">
                  <p className="text-xs font-semibold text-surface-500 uppercase tracking-wider mb-1">
                    Check-in
                  </p>
                  <p className="text-lg font-bold text-surface-900">
                    {formatTime(todayRecord?.checkIn)}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-xs font-semibold text-surface-500 uppercase tracking-wider mb-1">
                    Check-out
                  </p>
                  <p className="text-lg font-bold text-surface-900">
                    {formatTime(todayRecord?.checkOut)}
                  </p>
                </div>
              </div>

              {todayRecord?.note && (
                <div className="mb-4 p-3 rounded-xl bg-surface-50 border border-surface-200 text-xs text-surface-600">
                  Note: <span className="font-medium text-surface-800">{todayRecord.note}</span>
                </div>
              )}

              <div className="flex justify-center">
                {attendanceState === 'BEFORE' && (
                  <Button
                    size="lg"
                    className="w-full"
                    onClick={handleCheckIn}
                    disabled={actionLoading || !canAttemptCheckIn}
                  >
                    {actionLoading
                      ? 'Checking in...'
                      : todayInfo?.holiday
                      ? 'Public Holiday'
                      : todayInfo?.isWeekend
                      ? 'Weekend'
                      : todayInfo?.onLeave
                      ? 'On Approved Leave'
                      : 'Check In Now'}
                  </Button>
                )}
                {attendanceState === 'CHECKED_IN' && (
                  <Button
                    variant="danger"
                    size="lg"
                    className="w-full"
                    onClick={handleCheckOut}
                    disabled={actionLoading}
                  >
                    {actionLoading ? 'Checking out...' : 'Check Out'}
                  </Button>
                )}
                {attendanceState === 'COMPLETED' && (
                  <Button size="lg" variant="outline" className="w-full" disabled>
                    Checked Out ({todayRecord?.status === 'HALF_DAY' ? 'Half-day' : 'Present'})
                  </Button>
                )}
                {attendanceState === 'RECORDED' && (
                  <Button size="lg" variant="outline" className="w-full" disabled>
                    Marked: {STATUS_LABELS[todayRecord?.status] || todayRecord?.status}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Monthly Calendar Grid */}
        <div className="lg:col-span-2">
          <Card className="border-transparent shadow-soft bg-white h-full flex flex-col">
            <CardHeader className="border-b border-surface-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <CalendarIcon size={18} className="text-brand-600" aria-hidden="true" />
                <CardTitle className="text-lg">{formatMonthLabel(month)}</CardTitle>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleMonthChange(shiftMonth(month, -1))}
                  aria-label="Previous month"
                >
                  <ChevronLeft size={16} />
                </Button>
                <DatePicker
                  type="month"
                  variant="pill"
                  aria-label="Select month"
                  value={month}
                  onChange={(e) => handleMonthChange(e.target.value)}
                  className="h-8 text-sm"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleMonthChange(shiftMonth(month, 1))}
                  aria-label="Next month"
                >
                  <ChevronRight size={16} />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-6 flex-1 flex flex-col justify-between gap-4">
              <div className="overflow-x-auto pb-2">
                <div className="min-w-[480px]">
                  <div className="grid grid-cols-7 gap-2 mb-2 text-center text-xs font-bold text-surface-500 uppercase">
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                      <div key={d}>{d}</div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-2">
                    {Array.from({ length: leadingEmptyCount }).map((_, idx) => (
                      <div key={`empty-${idx}`} className="min-h-[68px]" />
                    ))}

                    {monthData.calendar.map((day) => {
                      const dayNum = Number.parseInt(day.date.slice(8, 10), 10);
                      const cellClass =
                        CALENDAR_CELL_STYLES[day.status] ||
                        'bg-white border-surface-200 text-surface-700';
                      const isToday = day.date === todayInfo?.date;

                      return (
                        <div
                          key={day.date}
                          title={
                            day.holidayName
                              ? `${day.date}: ${day.holidayName}`
                              : `${day.date}: ${STATUS_LABELS[day.status] || 'No record'}`
                          }
                          className={cn(
                            'min-h-[68px] rounded-xl border p-2 flex flex-col justify-between transition-colors',
                            cellClass,
                            isToday && 'ring-2 ring-brand-500'
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold">{dayNum}</span>
                            {day.isLate && (
                              <span
                                className="w-2 h-2 rounded-full bg-orange-500"
                                title="Late check-in"
                              />
                            )}
                          </div>
                          <div className="text-[10px] font-semibold leading-tight truncate">
                            {day.holidayName
                              ? day.holidayName
                              : day.status
                              ? STATUS_LABELS[day.status]
                              : '—'}
                          </div>
                          {day.workMinutes !== null && day.workMinutes !== undefined && (
                            <div className="text-[10px] opacity-75">
                              {formatMinutes(day.workMinutes)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-3 border-t border-surface-100 text-xs text-surface-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-green-200 border border-green-300" /> Present
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-amber-200 border border-amber-300" /> Half-day
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-red-200 border border-red-300" /> Absent
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-brand-200 border border-brand-300" /> Leave
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-purple-200 border border-purple-300" /> Holiday
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> Late
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* History Table */}
      <Card className="border-transparent shadow-soft overflow-hidden bg-white">
        <div className="p-6 border-b border-surface-100 flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-lg">
            Attendance Records — {formatMonthLabel(month)}
          </CardTitle>
          <span className="text-sm text-surface-500">
            Total worked:{' '}
            <strong className="text-surface-900">
              {formatMinutes(monthData.summary.totalWorkMinutes)}
            </strong>
          </span>
        </div>

        <Table>
          <TableHeader>
            <tr>
              <TableHead>Date</TableHead>
              <TableHead>Check-in</TableHead>
              <TableHead>Check-out</TableHead>
              <TableHead>Work Hours</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Note</TableHead>
            </tr>
          </TableHeader>
          <TableBody>
            {monthData.records.length > 0 ? (
              monthData.records.map((record) => (
                <TableRow key={record.id}>
                  <TableCell className="font-medium text-surface-900">{record.date}</TableCell>
                  <TableCell className="text-surface-600">{formatTime(record.checkIn)}</TableCell>
                  <TableCell className="text-surface-600">{formatTime(record.checkOut)}</TableCell>
                  <TableCell className="font-medium text-surface-700">
                    {record.workingHours || '—'}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={record.status} />
                      {record.isLate && <Badge variant="warning">Late</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="text-surface-500 max-w-xs truncate">
                    {record.note ||
                      (record.source !== 'SELF' ? `Marked by ${record.source}` : '—')}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="px-6 py-8 text-center text-surface-500">
                  No attendance records found for {formatMonthLabel(month)}.
                </td>
              </tr>
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
