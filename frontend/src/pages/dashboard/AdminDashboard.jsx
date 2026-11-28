import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Check,
  Clock,
  FileClock,
  Megaphone,
  UserCheck,
  UserMinus,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Label } from '../../components/ui/Label';
import { Modal } from '../../components/ui/Modal';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { DashboardSkeleton } from '../../components/common/DashboardSkeleton';
import { ErrorState } from '../../components/common/ErrorState';
import { SendAnnouncementModal } from '../../components/admin/SendAnnouncementModal';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { dashboardService } from '../../services/dashboardService';
import { leaveService } from '../../services/leaveService';
import { extractApiError } from '../../lib/errorUtils';
import { formatCurrencyINR } from '../../lib/utils';
import { formatLeaveDate, formatLeaveTypeLabel } from '../../lib/leaveUtils';

const ACTION_LABELS = {
  EMPLOYEE_CREATED: 'Created employee account',
  EMPLOYEE_UPDATED: 'Updated employee profile',
  EMPLOYEE_DEACTIVATED: 'Deactivated employee',
  EMPLOYEE_REACTIVATED: 'Reactivated employee',
  SALARY_CHANGED: 'Updated salary structure',
  LEAVE_APPLIED: 'Submitted leave request',
  LEAVE_APPROVED: 'Approved leave request',
  LEAVE_REJECTED: 'Rejected leave request',
  LEAVE_CANCELLED: 'Cancelled leave request',
  ATTENDANCE_MANUAL_UPSERT: 'Updated attendance record',
  ATTENDANCE_DELETED: 'Deleted attendance record',
  ATTENDANCE_MARK_ABSENT: 'Ran daily absent check',
  PAYROLL_GENERATED: 'Generated monthly payroll',
  PAYSLIP_FINALIZED: 'Finalized payslip',
  PAYSLIP_PAID: 'Marked payslip paid',
  PAYROLL_BULK_FINALIZED: 'Finalized monthly payroll',
  PAYROLL_BULK_PAID: 'Marked monthly payroll paid',
  AVATAR_UPDATED: 'Updated profile photo',
  DOCUMENT_UPLOADED: 'Uploaded document',
  DOCUMENT_DELETED: 'Deleted document',
};

const formatPeriodLabel = (month, year) =>
  new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

function AttendanceTrendSvgChart({ data = [] }) {
  if (!data || data.length === 0) {
    return (
      <p className="text-sm text-surface-500 text-center py-8">
        No working-day attendance trend available yet.
      </p>
    );
  }

  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.present + d.halfDay, d.absent))
  );
  const svgWidth = 560;
  const svgHeight = 200;
  const paddingLeft = 28;
  const paddingBottom = 28;
  const paddingTop = 14;
  const chartHeight = svgHeight - paddingTop - paddingBottom;
  const slotWidth = (svgWidth - paddingLeft) / data.length;
  const barWidth = Math.min(20, slotWidth * 0.28);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end gap-4 text-xs font-medium text-surface-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-brand-600 inline-block" />
          Present / Half-day
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-red-400 inline-block" />
          Absent
        </span>
      </div>

      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="w-full h-48 overflow-visible"
        role="img"
        aria-label="Last 7 working days attendance trend"
      >
        {[0, 0.5, 1].map((ratio) => {
          const y = paddingTop + chartHeight * (1 - ratio);
          const tickVal = Math.round(maxVal * ratio);
          return (
            <g key={ratio}>
              <line
                x1={paddingLeft}
                y1={y}
                x2={svgWidth}
                y2={y}
                stroke="#e2e8f0"
                strokeDasharray="3 3"
              />
              <text
                x={paddingLeft - 6}
                y={y + 4}
                textAnchor="end"
                className="fill-surface-400 text-[10px]"
              >
                {tickVal}
              </text>
            </g>
          );
        })}

        {data.map((item, idx) => {
          const presentCount = item.present + item.halfDay;
          const absentCount = item.absent;
          const pHeight = (presentCount / maxVal) * chartHeight;
          const aHeight = (absentCount / maxVal) * chartHeight;
          const centerX = paddingLeft + idx * slotWidth + slotWidth / 2;

          return (
            <g key={item.date}>
              <rect
                x={centerX - barWidth - 2}
                y={paddingTop + chartHeight - pHeight}
                width={barWidth}
                height={Math.max(0, pHeight)}
                rx={4}
                className="fill-brand-600"
              >
                <title>{`${item.label}: ${presentCount} present/half-day`}</title>
              </rect>
              <rect
                x={centerX + 2}
                y={paddingTop + chartHeight - aHeight}
                width={barWidth}
                height={Math.max(0, aHeight)}
                rx={4}
                className="fill-red-400"
              >
                <title>{`${item.label}: ${absentCount} absent`}</title>
              </rect>
              <text
                x={centerX}
                y={svgHeight - 6}
                textAnchor="middle"
                className="fill-surface-500 text-[11px] font-medium"
              >
                {item.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function AdminDashboard() {
  const { user } = useAuth();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionId, setActionId] = useState(null);
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [rejectModal, setRejectModal] = useState({
    open: false,
    request: null,
    adminComment: '',
    error: '',
    submitting: false,
  });

  const refreshDashboard = useCallback(({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    return dashboardService
      .getAdminDashboard()
      .then((res) => {
        setData(res.data || null);
      })
      .catch((err) => {
        setError(err.message || 'Failed to load dashboard data.');
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, []);

  useEffect(() => {
    let active = true;
    dashboardService
      .getAdminDashboard()
      .then((res) => {
        if (active) {
          setData(res.data || null);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load dashboard data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleApproveLeave = async (req) => {
    setActionId(req.id);
    try {
      await leaveService.approveLeave(req.id);
      toast.success('Leave request approved.');
      await refreshDashboard({ silent: true });
    } catch (err) {
      toast.error(err.message || 'Failed to approve leave request.');
    } finally {
      setActionId(null);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectModal.request) return;
    if (!rejectModal.adminComment.trim()) {
      setRejectModal((prev) => ({
        ...prev,
        error: 'Please provide a rejection reason.',
      }));
      return;
    }

    setRejectModal((prev) => ({ ...prev, submitting: true, error: '' }));
    try {
      await leaveService.rejectLeave(
        rejectModal.request.id,
        rejectModal.adminComment.trim()
      );
      setRejectModal({
        open: false,
        request: null,
        adminComment: '',
        error: '',
        submitting: false,
      });
      toast.success('Leave request rejected.');
      await refreshDashboard({ silent: true });
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to reject leave request.');
      setRejectModal((prev) => ({
        ...prev,
        submitting: false,
        error: parsed.fieldErrors?.adminComment || parsed.message,
      }));
      toast.error(parsed.message);
    }
  };

  if (loading && !data) return <DashboardSkeleton />;
  if (error && !data) {
    return <ErrorState message={error} onRetry={() => refreshDashboard()} />;
  }

  const headcount = data?.headcount || { total: 0, active: 0, inactive: 0, newThisMonth: 0 };
  const todayAttendance = data?.todayAttendance || {
    present: 0,
    halfDay: 0,
    absent: 0,
    onLeave: 0,
    late: 0,
    notCheckedIn: 0,
  };
  const pendingLeaves = data?.pendingLeaves || { count: 0, items: [] };
  const departments = data?.departmentDistribution || [];
  const attendanceTrend = data?.attendanceTrend || [];
  const payrollSnapshot = data?.payrollSnapshot || {
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    status: 'NOT_GENERATED',
    headcount: 0,
    totalGross: 0,
    totalNet: 0,
  };
  const recentActivity = data?.recentActivity || [];

  const totalDeptCount = Math.max(
    1,
    departments.reduce((sum, d) => sum + d.count, 0)
  );

  const SUMMARY = [
    {
      label: 'Active Headcount',
      value: String(headcount.active),
      subtext: `${headcount.total} total • ${headcount.newThisMonth} joined this month`,
      icon: Users,
      iconClassName: 'bg-brand-50 text-brand-600',
    },
    {
      label: 'Present Today',
      value: String(todayAttendance.present),
      subtext: `${todayAttendance.halfDay} half-day • ${todayAttendance.late} late • ${todayAttendance.notCheckedIn} pending`,
      icon: UserCheck,
      iconClassName: 'bg-green-50 text-green-600',
    },
    {
      label: 'On Leave / Absent',
      value: `${todayAttendance.onLeave} / ${todayAttendance.absent}`,
      subtext: todayAttendance.holiday
        ? `Holiday: ${todayAttendance.holiday}`
        : todayAttendance.isWeekend
        ? 'Weekend'
        : 'Today’s absences & leave',
      icon: UserMinus,
      iconClassName: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Pending Leaves',
      value: String(pendingLeaves.count),
      subtext: 'Awaiting HR decision',
      icon: FileClock,
      iconClassName: 'bg-surface-100 text-surface-600',
    },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-surface-900 mb-1">
            Good morning, {user?.firstName || 'Admin'}
          </h1>
          <p className="text-surface-500 font-medium">
            Real-time workforce metrics, attendance trends, and approvals.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Button
            variant="primary"
            size="sm"
            onClick={() => setAnnounceOpen(true)}
          >
            <Megaphone size={15} className="mr-2" /> Send Announcement
          </Button>
          <Link to="/admin/reports">
            <Button variant="outline" size="sm" className="bg-white">
              <BarChart3 size={15} className="mr-2" /> Open Reports
            </Button>
          </Link>
        </div>
      </div>

      {/* Summary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {SUMMARY.map((item) => (
          <StatCard key={item.label} layout="inline" {...item} />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Column */}
        <div className="lg:col-span-2 space-y-8">
          <Card className="border-transparent shadow-soft bg-white">
            <CardHeader className="flex flex-row items-center justify-between pb-4 border-b border-surface-100">
              <div>
                <CardTitle className="text-lg">Attendance Trend (Last 7 Working Days)</CardTitle>
                <p className="text-xs text-surface-500 mt-0.5">
                  Daily checked-in vs absent employee counts
                </p>
              </div>
              <Link to="/admin/attendance">
                <Button variant="ghost" size="sm">
                  Attendance Log
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-6">
              <AttendanceTrendSvgChart data={attendanceTrend} />
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="border-transparent shadow-soft bg-white">
              <CardHeader className="flex flex-row items-center justify-between pb-4 border-b border-surface-100">
                <CardTitle className="text-base">Department Distribution</CardTitle>
                <Link to="/admin/employees">
                  <Button variant="ghost" size="sm">
                    Directory
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="pt-5 space-y-3.5">
                {departments.length === 0 ? (
                  <p className="text-sm text-surface-500 py-4 text-center">
                    No active employees found.
                  </p>
                ) : (
                  departments.map((dept) => {
                    const pct = Math.round((dept.count / totalDeptCount) * 100);
                    return (
                      <div key={dept.department} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold">
                          <span className="text-surface-700">{dept.department}</span>
                          <span className="text-surface-500">
                            {dept.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-surface-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-brand-600 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            <Card className="border-transparent shadow-soft bg-white">
              <CardHeader className="flex flex-row items-center justify-between pb-4 border-b border-surface-100">
                <CardTitle className="text-base flex items-center gap-2">
                  <Wallet size={16} className="text-brand-600" aria-hidden="true" /> Current Month Payroll
                </CardTitle>
                <Link to="/payroll">
                  <Button variant="ghost" size="sm">
                    Manage
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="pt-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-surface-700">
                    {formatPeriodLabel(payrollSnapshot.month, payrollSnapshot.year)}
                  </span>
                  <StatusBadge status={payrollSnapshot.status} />
                </div>

                {payrollSnapshot.headcount === 0 ? (
                  <div className="p-4 rounded-xl bg-surface-50 border border-surface-100 text-xs text-surface-600 space-y-2">
                    <p>No payslips have been generated for this month yet.</p>
                    <Link to="/payroll" className="inline-block font-semibold text-brand-700">
                      Run monthly payroll →
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-surface-500">Employees Processed</span>
                      <span className="font-semibold text-surface-900">
                        {payrollSnapshot.headcount}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-surface-500">Total Gross</span>
                      <span className="font-semibold text-surface-900">
                        {formatCurrencyINR(payrollSnapshot.totalGross)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-surface-100">
                      <span className="font-semibold text-surface-700">Total Net</span>
                      <span className="font-bold text-brand-700 text-lg">
                        {formatCurrencyINR(payrollSnapshot.totalNet)}
                      </span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Side Column */}
        <div className="space-y-8">
          <Card className="border-transparent shadow-soft">
            <CardHeader className="pb-4 border-b border-surface-50 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2 text-surface-900">
                <Clock size={18} className="text-amber-500" aria-hidden="true" />
                <CardTitle className="text-lg">Pending Approvals</CardTitle>
              </div>
              <Link to="/leave-requests">
                <Button variant="ghost" size="sm">
                  View All
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              {pendingLeaves.items.map((req) => {
                const emp = req.employee;
                return (
                  <div
                    key={req.id}
                    className="p-4 rounded-2xl bg-surface-50 border border-surface-100"
                  >
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <div>
                        <p className="font-semibold text-surface-900">
                          {emp?.firstName} {emp?.lastName}
                        </p>
                        <p className="text-xs font-medium text-surface-500">
                          {formatLeaveTypeLabel(req.leaveType)}
                          {req.days ? ` • ${req.days} working day(s)` : ''}
                        </p>
                      </div>
                      <StatusBadge status={req.status} />
                    </div>
                    <p className="text-xs text-surface-600 mb-1 flex items-center gap-1.5">
                      <Clock size={12} aria-hidden="true" /> {formatLeaveDate(req.startDate)} –{' '}
                      {formatLeaveDate(req.endDate)}
                    </p>
                    {req.remainingBalance !== null && req.remainingBalance !== undefined && (
                      <p className="text-[11px] font-medium text-surface-500 mb-2">
                        Remaining {req.leaveType.toLowerCase()} balance: {req.remainingBalance}{' '}
                        day(s)
                      </p>
                    )}
                    {req.remarks && (
                      <p className="text-xs text-surface-600 italic mb-3 line-clamp-2">
                        &ldquo;{req.remarks}&rdquo;
                      </p>
                    )}
                    <div className="flex gap-2 mt-3">
                      <Button
                        variant="primary"
                        size="sm"
                        className="flex-1 h-8 text-xs font-semibold"
                        disabled={actionId === req.id}
                        onClick={() => handleApproveLeave(req)}
                      >
                        <Check size={14} className="mr-1" /> Approve
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1 h-8 text-xs font-semibold"
                        disabled={actionId === req.id}
                        onClick={() =>
                          setRejectModal({
                            open: true,
                            request: req,
                            adminComment: '',
                            error: '',
                            submitting: false,
                          })
                        }
                      >
                        <X size={14} className="mr-1" /> Reject
                      </Button>
                    </div>
                  </div>
                );
              })}
              {pendingLeaves.items.length === 0 && (
                <p className="text-sm text-surface-500 text-center py-4">
                  No pending leave requests.
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="border-transparent shadow-soft">
            <CardHeader className="pb-4 border-b border-surface-50">
              <CardTitle className="text-lg">Recent Activity</CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              {recentActivity.length === 0 ? (
                <p className="text-sm text-surface-500 text-center py-4">
                  No audit activity recorded yet.
                </p>
              ) : (
                recentActivity.map((item) => (
                  <div key={item.id} className="flex gap-3">
                    <div className="w-8 h-8 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                      <Activity size={14} className="stroke-[2]" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-surface-900 leading-snug">
                        <span className="font-semibold">{item.actorName}</span>{' '}
                        {(ACTION_LABELS[item.action] || item.action).toLowerCase()}
                      </p>
                      <p className="text-xs text-surface-500 mt-0.5">
                        {item.entity} •{' '}
                        {new Date(item.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Reject Reason Modal */}
      <Modal
        isOpen={rejectModal.open}
        onClose={() =>
          setRejectModal({
            open: false,
            request: null,
            adminComment: '',
            error: '',
            submitting: false,
          })
        }
        disableClose={rejectModal.submitting}
        title="Reject Leave Request"
        icon={<XCircle className="text-red-500" size={22} aria-hidden="true" />}
        size="md"
      >
        <form onSubmit={handleRejectSubmit} className="p-6 space-y-5" noValidate>
          <div className="p-3 bg-surface-50 rounded-xl border border-surface-200 text-sm">
            <p className="font-bold text-surface-900">
              {rejectModal.request?.employee?.firstName}{' '}
              {rejectModal.request?.employee?.lastName} (
              {formatLeaveTypeLabel(rejectModal.request?.leaveType)})
            </p>
            <p className="text-surface-600 mt-1">
              {formatLeaveDate(rejectModal.request?.startDate)} –{' '}
              {formatLeaveDate(rejectModal.request?.endDate)}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="dash-reject-comment">
              HR Comment <span className="text-red-500">*</span>
            </Label>
            <textarea
              id="dash-reject-comment"
              value={rejectModal.adminComment}
              onChange={(e) =>
                setRejectModal((prev) => ({
                  ...prev,
                  adminComment: e.target.value,
                  error: '',
                }))
              }
              disabled={rejectModal.submitting}
              rows={3}
              placeholder="Provide a reason for rejecting this leave request..."
              aria-invalid={Boolean(rejectModal.error)}
              className={`flex w-full rounded-xl border ${
                rejectModal.error ? 'border-red-500' : 'border-surface-200'
              } bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-50 shadow-sm`}
              required
            />
            {rejectModal.error && (
              <p className="text-xs text-red-600 font-medium">{rejectModal.error}</p>
            )}
          </div>

          <div className="flex gap-3 pt-4 border-t border-surface-100">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() =>
                setRejectModal({
                  open: false,
                  request: null,
                  adminComment: '',
                  error: '',
                  submitting: false,
                })
              }
              disabled={rejectModal.submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              className="flex-1"
              disabled={rejectModal.submitting || !rejectModal.adminComment.trim()}
            >
              {rejectModal.submitting ? 'Rejecting...' : 'Reject Request'}
            </Button>
          </div>
        </form>
      </Modal>

      <SendAnnouncementModal
        isOpen={announceOpen}
        onClose={() => setAnnounceOpen(false)}
        onSent={() => refreshDashboard({ silent: true })}
      />
    </div>
  );
}
