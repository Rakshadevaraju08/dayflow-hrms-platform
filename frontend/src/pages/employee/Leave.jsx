import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ListChecks,
} from 'lucide-react';
import { Card, CardTitle } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DatePicker } from '../../components/ui/DatePicker';
import { Label } from '../../components/ui/Label';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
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
import { Tabs } from '../../components/ui/Tabs';
import { LoadingState } from '../../components/common/LoadingState';
import { ErrorState } from '../../components/common/ErrorState';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { LeaveCalendarView } from '../../components/leave/LeaveCalendarView';
import { leaveService } from '../../services/leaveService';
import { useToast } from '../../hooks/useToast';
import { extractApiError } from '../../lib/errorUtils';
import {
  countWorkingDays,
  formatLeaveDate,
  formatLeaveTypeLabel,
  getTodayDateKey,
  shiftDateKey,
  toDateKey,
} from '../../lib/leaveUtils';
import { cn } from '../../lib/utils';

const MAX_PAST_DAYS = 7;

const VIEW_TABS = [
  { id: 'list', label: 'My Leaves', icon: ListChecks },
  { id: 'calendar', label: 'Team Calendar', icon: CalendarDays },
];

const STATUS_PILLS = [
  { id: 'ALL', label: 'All' },
  { id: 'PENDING', label: 'Pending' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'REJECTED', label: 'Rejected' },
  { id: 'CANCELLED', label: 'Cancelled' },
];

export function Leave() {
  const toast = useToast();

  const [viewMode, setViewMode] = useState('list');
  const [leaves, setLeaves] = useState([]);
  const [balance, setBalance] = useState(null);
  const [holidays, setHolidays] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);

  const [isApplying, setIsApplying] = useState(false);
  const [formData, setFormData] = useState({
    leaveType: 'PAID',
    startDate: '',
    endDate: '',
    remarks: '',
  });
  const [submitStatus, setSubmitStatus] = useState('idle');
  const [errors, setErrors] = useState({});

  const [cancelState, setCancelState] = useState({
    open: false,
    leave: null,
    loading: false,
  });

  const refreshLeaveData = useCallback(() => {
    const currentYear = new Date().getFullYear();
    return Promise.all([
      leaveService.getMyLeaves(),
      leaveService.getMyBalance(currentYear),
      leaveService.getHolidays({ year: currentYear }),
      leaveService.getHolidays({ year: currentYear + 1 }),
    ]).then(([leavesRes, balanceRes, thisYearHolidaysRes, nextYearHolidaysRes]) => {
      setLeaves(leavesRes.data || []);
      setBalance(balanceRes.data || null);
      setHolidays([
        ...(thisYearHolidaysRes.data || []),
        ...(nextYearHolidaysRes.data || []),
      ]);
      setFetchError(null);
    });
  }, []);

  useEffect(() => {
    let active = true;
    const currentYear = new Date().getFullYear();
    Promise.all([
      leaveService.getMyLeaves(),
      leaveService.getMyBalance(currentYear),
      leaveService.getHolidays({ year: currentYear }),
      leaveService.getHolidays({ year: currentYear + 1 }),
    ])
      .then(([leavesRes, balanceRes, thisYearHolidaysRes, nextYearHolidaysRes]) => {
        if (!active) return;
        setLeaves(leavesRes.data || []);
        setBalance(balanceRes.data || null);
        setHolidays([
          ...(thisYearHolidaysRes.data || []),
          ...(nextYearHolidaysRes.data || []),
        ]);
        setFetchError(null);
      })
      .catch((err) => {
        if (active) setFetchError(err.message || 'Failed to load leave information.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const holidayDateSet = useMemo(
    () => new Set(holidays.map((h) => h.date)),
    [holidays]
  );

  const todayKey = getTodayDateKey();
  const minAllowedStartKey = shiftDateKey(todayKey, -MAX_PAST_DAYS);

  const durationInfo = useMemo(
    () => countWorkingDays(formData.startDate, formData.endDate, holidayDateSet),
    [formData.startDate, formData.endDate, holidayDateSet]
  );

  const selectedBalance =
    formData.leaveType === 'UNPAID' ? null : balance?.[formData.leaveType] || null;
  const remainingForSelected = selectedBalance?.remaining ?? null;
  const exceedsBalance =
    formData.leaveType !== 'UNPAID' &&
    remainingForSelected !== null &&
    durationInfo.workingDays > remainingForSelected;
  const isTooOldStart =
    Boolean(formData.startDate) && formData.startDate < minAllowedStartKey;
  const hasZeroWorkingDays =
    Boolean(formData.startDate) &&
    Boolean(formData.endDate) &&
    !durationInfo.invalidRange &&
    durationInfo.workingDays === 0;

  const canCancelLeave = (record) => {
    if (record.status === 'PENDING') return true;
    if (record.status === 'APPROVED') {
      return toDateKey(record.startDate) > todayKey;
    }
    return false;
  };

  const handleOpenApplyModal = () => {
    setFormData({
      leaveType: 'PAID',
      startDate: '',
      endDate: '',
      remarks: '',
    });
    setErrors({});
    setSubmitStatus('idle');
    setIsApplying(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const newErrors = {};
    if (!formData.startDate) newErrors.startDate = 'Start date is required';
    else if (isTooOldStart) {
      newErrors.startDate = `Start date cannot be more than ${MAX_PAST_DAYS} days in the past`;
    }

    if (!formData.endDate) newErrors.endDate = 'End date is required';
    else if (durationInfo.invalidRange) {
      newErrors.endDate = 'End date cannot be before start date';
    } else if (durationInfo.workingDays === 0) {
      newErrors.endDate = 'Range must include at least 1 working day';
    }

    if (exceedsBalance) {
      newErrors.leaveType = `Requested ${durationInfo.workingDays} day(s) exceeds remaining ${formData.leaveType.toLowerCase()} balance (${remainingForSelected} day(s))`;
    }

    if (!formData.remarks.trim()) {
      newErrors.remarks = 'Please provide remarks explaining your leave reason';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    setSubmitStatus('loading');

    try {
      await leaveService.applyLeave({
        leaveType: formData.leaveType,
        startDate: formData.startDate,
        endDate: formData.endDate,
        remarks: formData.remarks.trim(),
      });

      setSubmitStatus('success');
      toast.success('Leave request submitted successfully.');
      await refreshLeaveData();

      setTimeout(() => {
        setIsApplying(false);
        setSubmitStatus('idle');
      }, 600);
    } catch (err) {
      setSubmitStatus('idle');
      const parsed = extractApiError(err, 'Failed to submit leave request.');
      if (parsed.fieldErrors) setErrors(parsed.fieldErrors);
      toast.error(parsed.message);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelState.leave) return;
    setCancelState((prev) => ({ ...prev, loading: true }));
    try {
      await leaveService.cancelLeave(cancelState.leave.id);
      toast.success('Leave request cancelled.');
      setCancelState({ open: false, leave: null, loading: false });
      await refreshLeaveData();
    } catch (err) {
      setCancelState((prev) => ({ ...prev, loading: false }));
      toast.error(err.message || 'Failed to cancel leave request.');
    }
  };

  if (loading) return <LoadingState message="Loading leave details..." />;
  if (fetchError) {
    return (
      <ErrorState
        message={fetchError}
        onRetry={() => {
          setLoading(true);
          refreshLeaveData()
            .catch((err) => setFetchError(err.message || 'Failed to load leave information.'))
            .finally(() => setLoading(false));
        }}
      />
    );
  }

  const paid = balance?.PAID || { allocated: 18, used: 0, remaining: 18 };
  const sick = balance?.SICK || { allocated: 12, used: 0, remaining: 12 };
  const pendingCount = leaves.filter((l) => l.status === 'PENDING').length;
  const approvedCount = leaves.filter((l) => l.status === 'APPROVED').length;

  const filteredLeaves =
    statusFilter === 'ALL'
      ? leaves
      : leaves.filter((l) => l.status === statusFilter);

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-surface-900 mb-1">
            Leave Management
          </h1>
          <p className="text-surface-500 font-medium">
            Track your Paid &amp; Sick balances, apply for leave, and view team availability.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Tabs
            items={VIEW_TABS}
            activeKey={viewMode}
            onChange={setViewMode}
            variant="segmented"
            ariaLabel="Leave view mode"
          />

          <Button className="shrink-0" onClick={handleOpenApplyModal}>
            <Calendar size={18} className="mr-2" /> Apply for Leave
          </Button>
        </div>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Paid Leave Balance"
          value={`${paid.remaining} Days`}
          subtext={`${paid.used} used of ${paid.allocated} allocated (${balance?.year})`}
          rightBadge={<Badge variant="primary">PAID</Badge>}
        />
        <StatCard
          label="Sick Leave Balance"
          value={`${sick.remaining} Days`}
          subtext={`${sick.used} used of ${sick.allocated} allocated (${balance?.year})`}
          rightBadge={<Badge variant="warning">SICK</Badge>}
        />
        <StatCard
          label="Requests Summary"
          value={`${pendingCount} Pending`}
          subtext={`${approvedCount} approved request${approvedCount === 1 ? '' : 's'}`}
        />
      </div>

      {viewMode === 'calendar' ? (
        <LeaveCalendarView isAdmin={false} />
      ) : (
        <Card className="border-transparent shadow-soft overflow-hidden bg-white">
          <div className="p-6 border-b border-surface-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <CardTitle className="text-lg">Leave History</CardTitle>
            <Tabs
              items={STATUS_PILLS}
              activeKey={statusFilter}
              onChange={setStatusFilter}
              variant="pill"
              ariaLabel="Filter leave history by status"
            />
          </div>

          <Table>
            <TableHeader>
              <tr>
                <TableHead>Leave Type</TableHead>
                <TableHead>Start Date</TableHead>
                <TableHead>End Date</TableHead>
                <TableHead>Working Days</TableHead>
                <TableHead>Remarks</TableHead>
                <TableHead>HR Comment</TableHead>
                <TableHead>Status</TableHead>
                <TableHead align="right">Actions</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {filteredLeaves.length > 0 ? (
                filteredLeaves.map((record) => {
                  const displayDays =
                    record.days ??
                    countWorkingDays(record.startDate, record.endDate, holidayDateSet)
                      .workingDays;
                  const cancellable = canCancelLeave(record);

                  return (
                    <TableRow key={record.id}>
                      <TableCell className="font-medium text-surface-900">
                        {formatLeaveTypeLabel(record.leaveType)}
                      </TableCell>
                      <TableCell className="text-surface-600">
                        {formatLeaveDate(record.startDate)}
                      </TableCell>
                      <TableCell className="text-surface-600">
                        {formatLeaveDate(record.endDate)}
                      </TableCell>
                      <TableCell className="font-medium text-surface-700">
                        {displayDays}
                      </TableCell>
                      <TableCell className="text-surface-600 max-w-[220px] truncate">
                        {record.remarks || '—'}
                      </TableCell>
                      <TableCell className="text-surface-600 max-w-[220px] truncate">
                        {record.adminComment || '—'}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={record.status} />
                      </TableCell>
                      <TableCell align="right">
                        {cancellable ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setCancelState({ open: true, leave: record, loading: false })
                            }
                          >
                            Cancel
                          </Button>
                        ) : (
                          <span className="text-surface-400 text-xs">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-surface-500">
                    No leave history found.
                  </td>
                </tr>
              )}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Apply Leave Modal */}
      <Modal
        isOpen={isApplying}
        onClose={() => setIsApplying(false)}
        disableClose={submitStatus === 'loading'}
        title="Apply for Leave"
        size="md"
      >
        <form onSubmit={handleSubmit} className="p-6 space-y-5" noValidate>
          {submitStatus === 'success' && (
            <div className="p-3 bg-green-50 border border-green-100 text-green-700 rounded-lg text-sm font-medium flex items-center gap-2">
              <CheckCircle2 size={16} /> Leave request submitted successfully!
            </div>
          )}

          <div className="space-y-4">
            <Select
              id="apply-leave-type"
              label="Leave Type"
              variant="compact"
              value={formData.leaveType}
              onChange={(e) => {
                setFormData((prev) => ({ ...prev, leaveType: e.target.value }));
                if (errors.leaveType) setErrors((p) => ({ ...p, leaveType: undefined }));
              }}
              disabled={submitStatus !== 'idle'}
              error={errors.leaveType}
            >
              <option value="PAID">Paid Leave ({paid.remaining} remaining)</option>
              <option value="SICK">Sick Leave ({sick.remaining} remaining)</option>
              <option value="UNPAID">Unpaid Leave (No balance limit)</option>
            </Select>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <DatePicker
                id="apply-startDate"
                label="Start Date"
                min={minAllowedStartKey}
                value={formData.startDate}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, startDate: e.target.value }));
                  if (errors.startDate) setErrors((p) => ({ ...p, startDate: undefined }));
                }}
                disabled={submitStatus !== 'idle'}
                error={
                  errors.startDate ||
                  (isTooOldStart
                    ? `Cannot start more than ${MAX_PAST_DAYS} days in the past.`
                    : undefined)
                }
              />
              <DatePicker
                id="apply-endDate"
                label="End Date"
                min={formData.startDate || minAllowedStartKey}
                value={formData.endDate}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, endDate: e.target.value }));
                  if (errors.endDate) setErrors((p) => ({ ...p, endDate: undefined }));
                }}
                disabled={submitStatus !== 'idle'}
                error={errors.endDate}
              />
            </div>

            {formData.startDate && formData.endDate && !durationInfo.invalidRange && (
              <div
                className={cn(
                  'p-3 rounded-xl text-sm border space-y-1',
                  hasZeroWorkingDays || exceedsBalance
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-brand-50 border-brand-100 text-brand-900'
                )}
              >
                <div className="flex justify-between font-semibold">
                  <span>
                    Working Days: {durationInfo.workingDays} day
                    {durationInfo.workingDays === 1 ? '' : 's'}
                  </span>
                  {formData.leaveType === 'UNPAID' ? (
                    <span>Unpaid</span>
                  ) : (
                    <span>Remaining: {remainingForSelected} day(s)</span>
                  )}
                </div>
                {durationInfo.excludedDays > 0 && (
                  <p className="text-xs opacity-80">
                    Excludes {durationInfo.excludedDays} weekend/holiday day(s) out of{' '}
                    {durationInfo.totalDays} calendar day(s).
                  </p>
                )}
                {hasZeroWorkingDays && (
                  <p className="text-xs font-semibold flex items-center gap-1.5 pt-1">
                    <AlertTriangle size={14} /> Selected dates have 0 working days.
                  </p>
                )}
                {exceedsBalance && (
                  <p className="text-xs font-semibold flex items-center gap-1.5 pt-1">
                    <AlertTriangle size={14} /> Insufficient {formData.leaveType.toLowerCase()}{' '}
                    balance ({remainingForSelected} day(s) remaining).
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="apply-remarks">Remarks</Label>
              <textarea
                id="apply-remarks"
                value={formData.remarks}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, remarks: e.target.value }));
                  if (errors.remarks) setErrors((p) => ({ ...p, remarks: undefined }));
                }}
                disabled={submitStatus !== 'idle'}
                rows={3}
                placeholder="Briefly state the reason for your leave..."
                aria-invalid={Boolean(errors.remarks)}
                className={`flex w-full rounded-xl border ${
                  errors.remarks
                    ? 'border-red-500 focus-visible:ring-red-500'
                    : 'border-surface-200 focus-visible:ring-brand-500'
                } bg-white px-3 py-2 text-sm placeholder:text-surface-400 focus-visible:outline-none focus-visible:ring-2 disabled:opacity-50 shadow-sm`}
              />
              {errors.remarks && (
                <p className="text-xs text-red-600 font-medium">{errors.remarks}</p>
              )}
            </div>
          </div>

          <div className="flex gap-3 pt-4 border-t border-surface-100">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setIsApplying(false)}
              disabled={submitStatus !== 'idle'}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="flex-1"
              disabled={
                submitStatus !== 'idle' ||
                hasZeroWorkingDays ||
                exceedsBalance ||
                isTooOldStart
              }
            >
              {submitStatus === 'loading' ? 'Submitting...' : 'Submit Request'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={cancelState.open}
        onClose={() => setCancelState({ open: false, leave: null, loading: false })}
        onConfirm={handleConfirmCancel}
        isLoading={cancelState.loading}
        title="Cancel Leave Request?"
        message={
          cancelState.leave?.status === 'APPROVED'
            ? `This will cancel your approved ${formatLeaveTypeLabel(
                cancelState.leave?.leaveType
              ).toLowerCase()} leave (${formatLeaveDate(
                cancelState.leave?.startDate
              )} – ${formatLeaveDate(
                cancelState.leave?.endDate
              )}), restore your leave balance, and remove LEAVE attendance entries.`
            : `This will withdraw your pending ${formatLeaveTypeLabel(
                cancelState.leave?.leaveType
              ).toLowerCase()} leave request.`
        }
        confirmText="Yes, Cancel Leave"
      />
    </div>
  );
}
