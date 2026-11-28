import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ListChecks,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { Select } from '../../components/ui/Select';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { TableSkeleton } from '../../components/ui/Skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/Table';
import { Tabs } from '../../components/ui/Tabs';
import { AvatarUpload } from '../../components/common/AvatarUpload';
import { ErrorState } from '../../components/common/ErrorState';
import { EmptyState } from '../../components/common/EmptyState';
import { LeaveDecisionModal } from '../../components/admin/LeaveDecisionModal';
import { LeaveCalendarView } from '../../components/leave/LeaveCalendarView';
import { leaveService } from '../../services/leaveService';
import { employeeService } from '../../services/employeeService';
import { useToast } from '../../hooks/useToast';
import { formatLeaveDate, formatLeaveTypeLabel } from '../../lib/leaveUtils';
import { cn } from '../../lib/utils';

const VIEW_TABS = [
  { id: 'list', label: 'Requests', icon: ListChecks },
  { id: 'calendar', label: 'Leave Calendar', icon: CalendarDays },
];

export function AdminLeave() {
  const toast = useToast();

  const [viewMode, setViewMode] = useState('list');
  const [requests, setRequests] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [summary, setSummary] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    cancelled: 0,
    onLeaveToday: 0,
  });
  const [departments, setDepartments] = useState([]);

  const [statusTab, setStatusTab] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const limit = 10;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [calendarRefresh, setCalendarRefresh] = useState(0);

  const [decisionModal, setDecisionModal] = useState({
    open: false,
    mode: 'APPROVE',
    request: null,
    submitting: false,
  });

  useEffect(() => {
    let active = true;
    employeeService
      .getStats()
      .then((res) => {
        if (active) {
          setDepartments((res.data?.byDepartment || []).map((d) => d.department));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const buildSummaryParams = useCallback(() => {
    const params = {};
    if (typeFilter) params.type = typeFilter;
    if (departmentFilter) params.department = departmentFilter;
    if (debouncedSearch) params.search = debouncedSearch;
    return params;
  }, [typeFilter, departmentFilter, debouncedSearch]);

  const buildListParams = useCallback(() => {
    const params = { page, limit };
    if (statusTab !== 'ALL') params.status = statusTab;
    if (typeFilter) params.type = typeFilter;
    if (departmentFilter) params.department = departmentFilter;
    if (debouncedSearch) params.search = debouncedSearch;
    return params;
  }, [page, limit, statusTab, typeFilter, departmentFilter, debouncedSearch]);

  const reloadAll = useCallback(() => {
    return Promise.all([
      leaveService.getSummary(buildSummaryParams()),
      leaveService.getAllLeaves(buildListParams()),
    ]).then(([sumRes, listRes]) => {
      if (sumRes.data) setSummary(sumRes.data);
      setRequests(listRes.data || []);
      setMeta(listRes.meta || { total: 0, page: 1, limit, totalPages: 1 });
      setError(null);
    });
  }, [buildSummaryParams, buildListParams, limit]);

  useEffect(() => {
    let active = true;
    leaveService
      .getSummary(buildSummaryParams())
      .then((res) => {
        if (active && res.data) setSummary(res.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [buildSummaryParams]);

  useEffect(() => {
    let active = true;
    leaveService
      .getAllLeaves(buildListParams())
      .then((res) => {
        if (!active) return;
        setRequests(res.data || []);
        setMeta(res.meta || { total: 0, page: 1, limit, totalPages: 1 });
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load leave requests.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buildListParams, limit]);

  const openDecisionModal = (mode, req) => {
    setDecisionModal({
      open: true,
      mode,
      request: req,
      submitting: false,
    });
  };

  const handleDecisionConfirm = async (adminComment) => {
    if (!decisionModal.request) return;
    const { mode, request } = decisionModal;
    const targetId = request.id;

    setDecisionModal((prev) => ({ ...prev, submitting: true }));
    try {
      const res =
        mode === 'APPROVE'
          ? await leaveService.approveLeave(targetId, adminComment)
          : await leaveService.rejectLeave(targetId, adminComment);

      const updatedRecord = res.data;
      setRequests((prev) =>
        prev.map((item) => (item.id === targetId ? { ...item, ...updatedRecord } : item))
      );

      setDecisionModal({
        open: false,
        mode: 'APPROVE',
        request: null,
        submitting: false,
      });

      toast.success(
        mode === 'APPROVE' ? 'Leave request approved.' : 'Leave request rejected.'
      );
      setCalendarRefresh((n) => n + 1);
      await reloadAll();
    } catch (err) {
      setDecisionModal((prev) => ({ ...prev, submitting: false }));
      toast.error(
        err.message ||
          `Failed to ${mode === 'APPROVE' ? 'approve' : 'reject'} leave request.`
      );
    }
  };

  const resetFilters = () => {
    setLoading(true);
    setStatusTab('ALL');
    setTypeFilter('');
    setDepartmentFilter('');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
  };

  const statusTabItems = [
    { id: 'ALL', label: 'All', count: summary.total },
    { id: 'PENDING', label: 'Pending', count: summary.pending },
    { id: 'APPROVED', label: 'Approved', count: summary.approved },
    { id: 'REJECTED', label: 'Rejected', count: summary.rejected },
    { id: 'CANCELLED', label: 'Cancelled', count: summary.cancelled },
  ];

  const summaryCards = [
    { label: 'Pending Requests', value: summary.pending },
    { label: 'Approved', value: summary.approved },
    { label: 'Rejected', value: summary.rejected },
    { label: 'On Leave Today', value: summary.onLeaveToday },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-surface-900 mb-1">
            Leave Requests
          </h1>
          <p className="text-surface-500 font-medium">
            Review leave requests, inspect employee balances, and view the organization calendar.
          </p>
        </div>

        <Tabs
          items={VIEW_TABS}
          activeKey={viewMode}
          onChange={setViewMode}
          variant="segmented"
          ariaLabel="Leave view mode"
        />
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryCards.map((item) => (
          <StatCard key={item.label} label={item.label} value={item.value} />
        ))}
      </div>

      {viewMode === 'calendar' ? (
        <LeaveCalendarView isAdmin={true} refreshTrigger={calendarRefresh} />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col xl:flex-row gap-4 justify-between xl:items-center">
            <Tabs
              items={statusTabItems}
              activeKey={statusTab}
              onChange={(nextTab) => {
                setLoading(true);
                setStatusTab(nextTab);
                setPage(1);
              }}
              variant="pill"
              ariaLabel="Filter leave requests by status"
            />

            <div className="flex flex-wrap gap-2 items-center">
              <SearchInput
                value={searchInput}
                onChange={setSearchInput}
                onDebouncedChange={(val) => {
                  setLoading(true);
                  setDebouncedSearch(val);
                  setPage(1);
                }}
                placeholder="Search employee or ID..."
                className="sm:w-60"
              />

              <Select
                variant="pill"
                aria-label="Filter by leave type"
                value={typeFilter}
                onChange={(e) => {
                  setLoading(true);
                  setTypeFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Types</option>
                <option value="PAID">Paid</option>
                <option value="SICK">Sick</option>
                <option value="UNPAID">Unpaid</option>
              </Select>

              <Select
                variant="pill"
                aria-label="Filter by department"
                value={departmentFilter}
                onChange={(e) => {
                  setLoading(true);
                  setDepartmentFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Departments</option>
                {departments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </Select>

              {(statusTab !== 'ALL' || typeFilter || departmentFilter || debouncedSearch) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 rounded-full"
                >
                  <RotateCcw size={13} /> Reset
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <TableSkeleton rows={6} cols={8} />
          ) : error ? (
            <ErrorState
              message={error}
              onRetry={() => {
                setLoading(true);
                reloadAll()
                  .catch((err) => setError(err.message || 'Failed to load leave requests.'))
                  .finally(() => setLoading(false));
              }}
            />
          ) : requests.length === 0 ? (
            <EmptyState
              title="No leave requests found"
              description="Try switching tabs or clearing your active filters."
              actionLabel="Reset Filters"
              onAction={resetFilters}
            />
          ) : (
            <Card className="border-transparent shadow-soft overflow-hidden bg-white">
              <Table>
                <TableHeader>
                  <tr>
                    <TableHead>Employee</TableHead>
                    <TableHead>Leave Type</TableHead>
                    <TableHead>Date Range</TableHead>
                    <TableHead>Days</TableHead>
                    <TableHead>Balance</TableHead>
                    <TableHead>Remarks / HR Note</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead align="right">Actions</TableHead>
                  </tr>
                </TableHeader>
                <TableBody>
                  {requests.map((req) => {
                    const emp = req.employee || req.user;
                    const empName = emp
                      ? `${emp.firstName} ${emp.lastName}`.trim()
                      : 'Unknown';
                    const empId = emp?.profile?.employeeId || 'Pending';
                    const dept = emp?.profile?.department;
                    const typeBalance =
                      req.leaveType === 'UNPAID'
                        ? null
                        : req.employeeBalance?.[req.leaveType];
                    const lowBalance =
                      typeBalance && Number(req.days || 0) > Number(typeBalance.remaining);

                    return (
                      <TableRow key={req.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <AvatarUpload
                              src={emp?.profile?.profilePicture}
                              name={empName}
                              size="sm"
                              editable={false}
                            />
                            <div>
                              <p className="font-bold text-surface-900 leading-tight">
                                {empName}
                              </p>
                              <p className="text-[11px] text-surface-500 font-medium">
                                {empId}
                                {dept ? ` • ${dept}` : ''}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="font-medium text-surface-900">
                          {formatLeaveTypeLabel(req.leaveType)}
                        </TableCell>
                        <TableCell className="text-surface-600">
                          {formatLeaveDate(req.startDate)} – {formatLeaveDate(req.endDate)}
                        </TableCell>
                        <TableCell className="font-medium text-surface-700">
                          {req.days ?? '—'}
                        </TableCell>
                        <TableCell className="text-xs">
                          {req.leaveType === 'UNPAID' ? (
                            <span className="text-surface-400">No cap</span>
                          ) : typeBalance ? (
                            <span
                              className={cn(
                                'font-semibold',
                                lowBalance ? 'text-red-600' : 'text-surface-700'
                              )}
                            >
                              {typeBalance.remaining} / {typeBalance.allocated} left
                            </span>
                          ) : (
                            '—'
                          )}
                        </TableCell>
                        <TableCell className="max-w-[240px]">
                          <div className="space-y-0.5 whitespace-normal">
                            <p className="text-surface-700 text-xs line-clamp-2">
                              {req.remarks || '—'}
                            </p>
                            {req.adminComment && (
                              <p className="text-[11px] font-medium text-brand-700 line-clamp-2">
                                HR: {req.adminComment}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={req.status} />
                        </TableCell>
                        <TableCell align="right">
                          {req.status === 'PENDING' ? (
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openDecisionModal('APPROVE', req)}
                                className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg transition-colors border border-green-200"
                                title="Approve"
                                aria-label={`Approve leave for ${empName}`}
                              >
                                <CheckCircle2 size={16} />
                              </button>
                              <button
                                type="button"
                                onClick={() => openDecisionModal('REJECT', req)}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-red-200"
                                title="Reject"
                                aria-label={`Reject leave for ${empName}`}
                              >
                                <XCircle size={16} />
                              </button>
                            </div>
                          ) : (
                            <span className="text-surface-400 text-xs font-medium px-2">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              <Pagination
                page={meta.page}
                totalPages={meta.totalPages}
                total={meta.total}
                limit={meta.limit}
                itemLabel="requests"
                onPageChange={(nextPage) => {
                  setLoading(true);
                  setPage(nextPage);
                }}
              />
            </Card>
          )}
        </div>
      )}

      <LeaveDecisionModal
        isOpen={decisionModal.open}
        mode={decisionModal.mode}
        request={decisionModal.request}
        isSubmitting={decisionModal.submitting}
        onClose={() =>
          setDecisionModal({ open: false, mode: 'APPROVE', request: null, submitting: false })
        }
        onConfirm={handleDecisionConfirm}
      />
    </div>
  );
}
