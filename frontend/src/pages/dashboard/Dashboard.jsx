import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Cake,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  IndianRupee,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DatePicker } from '../../components/ui/DatePicker';
import { Label } from '../../components/ui/Label';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { DashboardSkeleton } from '../../components/common/DashboardSkeleton';
import { ErrorState } from '../../components/common/ErrorState';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { dashboardService } from '../../services/dashboardService';
import { attendanceService } from '../../services/attendanceService';
import { leaveService } from '../../services/leaveService';
import { extractApiError } from '../../lib/errorUtils';
import { formatCurrencyINR } from '../../lib/utils';
import {
  formatLeaveDate,
  formatLeaveTypeLabel,
  getTodayDateKey,
  shiftDateKey,
} from '../../lib/leaveUtils';

const formatDurationFromMs = (ms) => {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000));
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hrs}h ${mins}m`;
};

const formatMinutes = (minutes) => {
  if (!minutes) return '0h 0m';
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
};

const formatTime = (dateStr) => {
  if (!dateStr) return '--:--';
  return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const formatMonthYear = (month, year) =>
  new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

export function Dashboard() {
  const { user } = useAuth();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [liveHours, setLiveHours] = useState('0h 0m');

  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [applyForm, setApplyForm] = useState({
    leaveType: 'PAID',
    startDate: '',
    endDate: '',
    remarks: '',
  });
  const [applyErrors, setApplyErrors] = useState({});
  const [applySubmitting, setApplySubmitting] = useState(false);

  const applyDashboardPayload = useCallback((payload) => {
    setData(payload);
    if (payload?.serverTime) {
      setClockOffsetMs(Date.parse(payload.serverTime) - Date.now());
    }
    const rec = payload?.today?.record;
    if (rec?.checkIn && rec?.checkOut) {
      setLiveHours(formatMinutes(rec.workMinutes));
    } else if (rec?.checkIn && payload?.serverTime) {
      setLiveHours(
        formatDurationFromMs(Date.parse(payload.serverTime) - Date.parse(rec.checkIn))
      );
    } else {
      setLiveHours('0h 0m');
    }
  }, []);

  const refreshDashboard = useCallback(
    ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
      }
      setError(null);
      return dashboardService
        .getEmployeeDashboard()
        .then((res) => {
          applyDashboardPayload(res.data);
        })
        .catch((err) => {
          setError(err.message || 'Failed to load dashboard.');
        })
        .finally(() => {
          if (!silent) setLoading(false);
        });
    },
    [applyDashboardPayload]
  );

  useEffect(() => {
    let active = true;
    dashboardService
      .getEmployeeDashboard()
      .then((res) => {
        if (active) {
          applyDashboardPayload(res.data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyDashboardPayload]);

  const activeCheckIn = data?.today?.record?.checkIn;
  const activeCheckOut = data?.today?.record?.checkOut;

  useEffect(() => {
    if (!activeCheckIn || activeCheckOut) return undefined;
    const tick = () => {
      setLiveHours(
        formatDurationFromMs(Date.now() + clockOffsetMs - Date.parse(activeCheckIn))
      );
    };
    tick();
    const timer = setInterval(tick, 30000);
    return () => clearInterval(timer);
  }, [activeCheckIn, activeCheckOut, clockOffsetMs]);

  const handleCheckIn = async () => {
    setActionLoading(true);
    try {
      await attendanceService.checkIn();
      toast.success('Checked in successfully.');
      await refreshDashboard({ silent: true });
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
      await refreshDashboard({ silent: true });
    } catch (err) {
      toast.error(err.message || 'Failed to check out.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleQuickApplyLeave = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!applyForm.startDate) errs.startDate = 'Start date is required.';
    if (!applyForm.endDate) errs.endDate = 'End date is required.';
    if (!applyForm.remarks.trim()) errs.remarks = 'Please enter a reason for leave.';
    if (Object.keys(errs).length > 0) {
      setApplyErrors(errs);
      return;
    }

    setApplyErrors({});
    setApplySubmitting(true);
    try {
      await leaveService.applyLeave({
        leaveType: applyForm.leaveType,
        startDate: applyForm.startDate,
        endDate: applyForm.endDate,
        remarks: applyForm.remarks.trim(),
      });
      toast.success('Leave request submitted.');
      setApplyModalOpen(false);
      setApplyForm({ leaveType: 'PAID', startDate: '', endDate: '', remarks: '' });
      await refreshDashboard({ silent: true });
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to submit leave request.');
      if (parsed.fieldErrors) setApplyErrors(parsed.fieldErrors);
      toast.error(parsed.message);
    } finally {
      setApplySubmitting(false);
    }
  };

  if (loading && !data) return <DashboardSkeleton />;
  if (error && !data) {
    return <ErrorState message={error} onRetry={() => refreshDashboard()} />;
  }

  const today = data?.today || {};
  const todayRecord = today.record || null;
  const monthAttendance = data?.monthAttendance || {};
  const paidBal = data?.leaveBalances?.PAID || { remaining: 0, allocated: 0, used: 0 };
  const sickBal = data?.leaveBalances?.SICK || { remaining: 0, allocated: 0, used: 0 };
  const lastPayslip = data?.lastPayslip || null;
  const upcomingHolidays = data?.upcomingHolidays || [];
  const nextApprovedLeave = data?.nextApprovedLeave || null;
  const birthdays = data?.celebrations?.birthdays || [];
  const anniversaries = data?.celebrations?.anniversaries || [];

  const attState = todayRecord
    ? todayRecord.checkOut
      ? 'COMPLETED'
      : todayRecord.checkIn
      ? 'CHECKED_IN'
      : 'RECORDED'
    : 'BEFORE';

  const canCheckIn =
    attState === 'BEFORE' && !today.isWeekend && !today.holiday && !today.onLeave;

  const todayLabel = today.date
    ? new Date(`${today.date}T00:00:00Z`).toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      })
    : '';

  const totalLeaveRemaining = paidBal.remaining + sickBal.remaining;

  const SUMMARY = [
    {
      label: 'Present Days',
      value: String(monthAttendance.present ?? 0),
      subtext: `${monthAttendance.halfDay ?? 0} half-day • Avg ${formatMinutes(
        monthAttendance.avgWorkMinutes ?? 0
      )}`,
      icon: CalendarCheck,
      iconClassName: 'bg-brand-50 text-brand-600',
    },
    {
      label: 'Leave Balance',
      value: `${totalLeaveRemaining} Days`,
      subtext: `Paid: ${paidBal.remaining} • Sick: ${sickBal.remaining}`,
      icon: Clock,
      iconClassName: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Pending Leaves',
      value: String(data?.pendingLeaveCount ?? 0),
      subtext: nextApprovedLeave
        ? `Next: ${formatLeaveDate(nextApprovedLeave.startDate)}`
        : 'No upcoming approved leave',
      icon: FileText,
      iconClassName: 'bg-surface-100 text-surface-600',
    },
    {
      label: 'Last Payslip',
      value: lastPayslip
        ? formatCurrencyINR(lastPayslip.netSalary)
        : data?.salaryStructure?.hasSalary
        ? formatCurrencyINR(data.salaryStructure.netSalary)
        : '—',
      subtext: lastPayslip
        ? `${formatMonthYear(lastPayslip.month, lastPayslip.year)} (${lastPayslip.status})`
        : data?.salaryStructure?.hasSalary
        ? 'Monthly structure'
        : 'Pending payroll setup',
      icon: IndianRupee,
      iconClassName: 'bg-green-50 text-green-600',
    },
  ];

  const todayKey = getTodayDateKey();
  const minAllowedStartKey = shiftDateKey(todayKey, -7);

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-surface-900 mb-1">
            Good morning, {user?.firstName || 'User'}
          </h1>
          <p className="text-surface-500 font-medium">Here&apos;s your live workday overview.</p>
        </div>
        <Link
          to="/notifications"
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-surface-200 text-xs font-semibold text-surface-600 hover:border-brand-300 transition-colors self-start sm:self-auto"
        >
          <Bell size={14} className="text-brand-600" aria-hidden="true" />
          <span>{data?.unreadNotificationCount ?? 0} Unread Notifications</span>
        </Link>
      </div>

      {/* Summary Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {SUMMARY.map((item) => (
          <StatCard key={item.label} {...item} />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Column */}
        <div className="lg:col-span-2 space-y-8">
          <Card className="overflow-hidden border-transparent shadow-soft">
            <div className="bg-brand-50/50 border-b border-surface-100 p-6 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-surface-900">Today&apos;s Attendance</h2>
                <p className="text-sm text-surface-500">{todayLabel}</p>
              </div>
              <div className="flex items-center gap-2">
                {todayRecord?.isLate && <StatusBadge status="LATE" />}
                <Badge
                  variant={attState === 'CHECKED_IN' ? 'primary' : 'default'}
                  className="px-3 py-1 text-sm"
                >
                  {today.holiday
                    ? today.holiday.name
                    : today.isWeekend
                    ? 'Weekend'
                    : attState === 'BEFORE'
                    ? 'Not Checked In'
                    : attState === 'CHECKED_IN'
                    ? 'Active'
                    : attState === 'COMPLETED'
                    ? 'Completed'
                    : todayRecord?.status}
                </Badge>
              </div>
            </div>

            <CardContent className="p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
                <div className="grid grid-cols-2 gap-8 flex-1">
                  <div>
                    <p className="text-xs font-semibold text-surface-500 uppercase tracking-wider mb-1">
                      Check-in Time
                    </p>
                    <p className="text-xl font-bold text-surface-900">
                      {formatTime(todayRecord?.checkIn)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-surface-500 uppercase tracking-wider mb-1">
                      Check-out Time
                    </p>
                    <p className="text-xl font-bold text-surface-900">
                      {formatTime(todayRecord?.checkOut)}
                    </p>
                  </div>
                </div>

                <div className="text-center md:text-right border-t md:border-t-0 md:border-l border-surface-100 pt-4 md:pt-0 md:pl-8">
                  <p className="text-xs font-semibold text-surface-500 uppercase tracking-wider mb-1">
                    Working Hours
                  </p>
                  <p className="text-2xl font-bold text-brand-600">{liveHours}</p>
                </div>
              </div>

              {/* Weekly Strip */}
              <div className="mb-8 p-4 rounded-2xl bg-surface-50 border border-surface-100 flex items-center justify-between overflow-x-auto gap-2">
                {(monthAttendance.weeklyDays || []).map((day) => {
                  const isPresent = day.status === 'PRESENT' || day.status === 'HALF_DAY';
                  const isLeave = day.status === 'LEAVE';
                  const isAbsent = day.status === 'ABSENT';
                  const isHoliday = day.status === 'HOLIDAY';
                  return (
                    <div key={day.label} className="flex flex-col items-center gap-2 shrink-0">
                      <div
                        title={day.status || 'No record'}
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                          isPresent
                            ? 'bg-green-100 text-green-700'
                            : isLeave
                            ? 'bg-brand-100 text-brand-700'
                            : isAbsent
                            ? 'bg-red-100 text-red-700'
                            : isHoliday
                            ? 'bg-purple-100 text-purple-700'
                            : day.isToday
                            ? 'bg-brand-600 text-white shadow-md'
                            : 'bg-surface-200 text-surface-500'
                        }`}
                      >
                        {isPresent ? <CheckCircle2 size={16} /> : day.label.charAt(0)}
                      </div>
                      <span className="text-[10px] font-bold text-surface-500 uppercase">
                        {day.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-center">
                {attState === 'BEFORE' && (
                  <Button
                    size="lg"
                    className="w-full sm:w-auto"
                    onClick={handleCheckIn}
                    disabled={actionLoading || !canCheckIn}
                  >
                    {today.holiday
                      ? `Holiday: ${today.holiday.name}`
                      : today.isWeekend
                      ? 'Weekend'
                      : today.onLeave
                      ? 'On Approved Leave'
                      : actionLoading
                      ? 'Checking in...'
                      : 'Check In Now'}
                  </Button>
                )}
                {attState === 'CHECKED_IN' && (
                  <div className="w-full flex flex-col sm:flex-row gap-4 items-center justify-between p-4 bg-brand-50 border border-brand-100 rounded-2xl">
                    <div className="flex items-center gap-3">
                      <div className="w-2 h-2 bg-brand-500 rounded-full animate-pulse" />
                      <span className="text-sm font-medium text-brand-800">
                        You are currently checked in.
                      </span>
                    </div>
                    <Button
                      variant="danger"
                      size="lg"
                      className="w-full sm:w-auto"
                      onClick={handleCheckOut}
                      disabled={actionLoading}
                    >
                      {actionLoading ? 'Checking out...' : 'Check Out'}
                    </Button>
                  </div>
                )}
                {attState === 'COMPLETED' && (
                  <div className="w-full text-center p-4 bg-surface-50 rounded-2xl border border-surface-200 text-surface-600 font-medium">
                    Attendance completed for today ({todayRecord?.status}).
                  </div>
                )}
                {attState === 'RECORDED' && (
                  <div className="w-full text-center p-4 bg-surface-50 rounded-2xl border border-surface-200 text-surface-600 font-medium">
                    Status today: {todayRecord?.status}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="border-transparent shadow-soft bg-white">
              <CardHeader className="pb-3 border-b border-surface-100 flex flex-row items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <CalendarDays size={16} className="text-brand-600" aria-hidden="true" /> Next Approved Leave
                </CardTitle>
                <Link to="/leave">
                  <Button variant="ghost" size="sm">
                    Manage
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="pt-4">
                {nextApprovedLeave ? (
                  <div className="p-4 rounded-xl bg-brand-50 border border-brand-100 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-surface-900">
                        {formatLeaveTypeLabel(nextApprovedLeave.leaveType)}
                      </span>
                      <Badge variant="success">
                        {nextApprovedLeave.days ?? 1} working day(s)
                      </Badge>
                    </div>
                    <p className="text-sm text-surface-700">
                      {formatLeaveDate(nextApprovedLeave.startDate)} –{' '}
                      {formatLeaveDate(nextApprovedLeave.endDate)}
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-surface-500 py-4">
                    No upcoming approved leave scheduled.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="border-transparent shadow-soft bg-white">
              <CardHeader className="pb-3 border-b border-surface-100">
                <CardTitle className="text-base flex items-center gap-2">
                  <Cake size={16} className="text-amber-500" aria-hidden="true" /> Birthdays &amp; Anniversaries
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-2">
                {birthdays.length === 0 && anniversaries.length === 0 ? (
                  <p className="text-sm text-surface-500 py-4">
                    No team birthdays or anniversaries this month.
                  </p>
                ) : (
                  <>
                    {birthdays.map((b, idx) => (
                      <div
                        key={`bday-${idx}`}
                        className="flex items-center justify-between text-sm py-1"
                      >
                        <span className="font-medium text-surface-800">{b.name}</span>
                        <Badge variant="warning">Birthday • Day {b.day}</Badge>
                      </div>
                    ))}
                    {anniversaries.map((a, idx) => (
                      <div
                        key={`anniv-${idx}`}
                        className="flex items-center justify-between text-sm py-1"
                      >
                        <span className="font-medium text-surface-800">{a.name}</span>
                        <Badge variant="primary">
                          {a.years} yr{a.years === 1 ? '' : 's'} • Day {a.day}
                        </Badge>
                      </div>
                    ))}
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Side Column */}
        <div className="space-y-6">
          <Card className="border-transparent shadow-soft">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setApplyErrors({});
                  setApplyModalOpen(true);
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl bg-brand-50/70 hover:bg-brand-100/70 transition-colors group text-left"
              >
                <span className="text-sm font-semibold text-brand-700 flex items-center gap-2">
                  <Calendar size={15} aria-hidden="true" /> Apply for Leave
                </span>
                <ArrowRight size={16} className="text-brand-600" aria-hidden="true" />
              </button>
              <Link
                to="/attendance"
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-surface-50 transition-colors group text-left"
              >
                <span className="text-sm font-medium text-surface-700 group-hover:text-brand-600 transition-colors">
                  Attendance Log &amp; Calendar
                </span>
                <ArrowRight
                  size={16}
                  className="text-surface-400 group-hover:text-brand-600 transition-colors"
                  aria-hidden="true"
                />
              </Link>
              <Link
                to="/salary"
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-surface-50 transition-colors group text-left"
              >
                <span className="text-sm font-medium text-surface-700 group-hover:text-brand-600 transition-colors">
                  View Payslips
                </span>
                <ArrowRight
                  size={16}
                  className="text-surface-400 group-hover:text-brand-600 transition-colors"
                  aria-hidden="true"
                />
              </Link>
              <Link
                to="/profile"
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-surface-50 transition-colors group text-left"
              >
                <span className="text-sm font-medium text-surface-700 group-hover:text-brand-600 transition-colors">
                  My Profile
                </span>
                <ArrowRight
                  size={16}
                  className="text-surface-400 group-hover:text-brand-600 transition-colors"
                  aria-hidden="true"
                />
              </Link>
            </CardContent>
          </Card>

          <Card className="border-transparent shadow-soft">
            <CardHeader className="pb-4 border-b border-surface-50">
              <CardTitle className="text-lg">Upcoming Holidays</CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              {upcomingHolidays.length === 0 ? (
                <p className="text-sm text-surface-500 text-center py-4">
                  No upcoming public holidays remaining.
                </p>
              ) : (
                upcomingHolidays.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-surface-50 border border-surface-100"
                  >
                    <span className="text-sm font-semibold text-surface-900">{h.name}</span>
                    <span className="text-xs font-medium text-brand-700">
                      {formatLeaveDate(h.date)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Quick Apply Leave Modal */}
      <Modal
        isOpen={applyModalOpen}
        onClose={() => setApplyModalOpen(false)}
        disableClose={applySubmitting}
        title="Quick Apply Leave"
        size="md"
      >
        <form onSubmit={handleQuickApplyLeave} className="p-6 space-y-4" noValidate>
          <Select
            id="quick-leaveType"
            label="Leave Type"
            variant="compact"
            value={applyForm.leaveType}
            onChange={(e) =>
              setApplyForm((prev) => ({ ...prev, leaveType: e.target.value }))
            }
            disabled={applySubmitting}
            error={applyErrors.leaveType}
          >
            <option value="PAID">Paid Leave ({paidBal.remaining} remaining)</option>
            <option value="SICK">Sick Leave ({sickBal.remaining} remaining)</option>
            <option value="UNPAID">Unpaid Leave</option>
          </Select>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DatePicker
              id="quick-startDate"
              label="Start Date"
              required
              min={minAllowedStartKey}
              value={applyForm.startDate}
              onChange={(e) => {
                setApplyForm((prev) => ({ ...prev, startDate: e.target.value }));
                if (applyErrors.startDate) setApplyErrors((p) => ({ ...p, startDate: undefined }));
              }}
              disabled={applySubmitting}
              error={applyErrors.startDate}
            />
            <DatePicker
              id="quick-endDate"
              label="End Date"
              required
              min={applyForm.startDate || minAllowedStartKey}
              value={applyForm.endDate}
              onChange={(e) => {
                setApplyForm((prev) => ({ ...prev, endDate: e.target.value }));
                if (applyErrors.endDate) setApplyErrors((p) => ({ ...p, endDate: undefined }));
              }}
              disabled={applySubmitting}
              error={applyErrors.endDate}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="quick-remarks">Remarks</Label>
            <textarea
              id="quick-remarks"
              rows={3}
              value={applyForm.remarks}
              disabled={applySubmitting}
              onChange={(e) => {
                setApplyForm((prev) => ({ ...prev, remarks: e.target.value }));
                if (applyErrors.remarks) setApplyErrors((p) => ({ ...p, remarks: undefined }));
              }}
              placeholder="Reason for leave..."
              aria-invalid={Boolean(applyErrors.remarks)}
              className={`flex w-full rounded-xl border ${
                applyErrors.remarks ? 'border-red-500' : 'border-surface-200'
              } bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500`}
              required
            />
            {applyErrors.remarks && (
              <p className="text-xs text-red-600 font-medium">{applyErrors.remarks}</p>
            )}
          </div>

          <div className="flex gap-3 pt-3 border-t border-surface-100">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setApplyModalOpen(false)}
              disabled={applySubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" className="flex-1" disabled={applySubmitting}>
              {applySubmitting ? 'Submitting...' : 'Submit Request'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
