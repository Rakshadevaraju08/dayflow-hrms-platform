import React, { useCallback, useEffect, useState } from 'react';
import { Download, Edit2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DatePicker } from '../../components/ui/DatePicker';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { Select } from '../../components/ui/Select';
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
import { AvatarUpload } from '../../components/common/AvatarUpload';
import { ErrorState } from '../../components/common/ErrorState';
import { EmptyState } from '../../components/common/EmptyState';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { ManualAttendanceModal } from '../../components/admin/ManualAttendanceModal';
import { attendanceService } from '../../services/attendanceService';
import { employeeService } from '../../services/employeeService';
import { useToast } from '../../hooks/useToast';
import { cn } from '../../lib/utils';

const formatTime = (dateStr) => {
  if (!dateStr) return '--:--';
  return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export function AdminAttendance() {
  const toast = useToast();

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState(null);
  const [records, setRecords] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [departments, setDepartments] = useState([]);
  const [employeesList, setEmployeesList] = useState([]);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const limit = 15;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);

  const [modalState, setModalState] = useState({ open: false, record: null, submitting: false });
  const [deleteState, setDeleteState] = useState({ open: false, record: null, loading: false });

  useEffect(() => {
    let active = true;
    Promise.all([
      employeeService.getStats(),
      employeeService.getAllEmployees({ limit: 100 }),
    ])
      .then(([statsRes, empsRes]) => {
        if (!active) return;
        setDepartments((statsRes.data?.byDepartment || []).map((d) => d.department));
        setEmployeesList(empsRes.data || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const buildParams = useCallback(() => {
    const params = { page, limit };
    if (selectedDate) params.date = selectedDate;
    if (departmentFilter) params.department = departmentFilter;
    if (statusFilter) params.status = statusFilter;
    if (debouncedSearch) params.search = debouncedSearch;
    return params;
  }, [page, limit, selectedDate, departmentFilter, statusFilter, debouncedSearch]);

  const reloadAll = useCallback(() => {
    return Promise.all([
      attendanceService.getAllAttendance(buildParams()),
      attendanceService.getSummary(selectedDate || undefined),
    ]).then(([attRes, sumRes]) => {
      setRecords(attRes.data || []);
      setMeta(attRes.meta || { total: 0, page: 1, limit, totalPages: 1 });
      setSummary(sumRes.data);
      setError(null);
    });
  }, [buildParams, limit, selectedDate]);

  useEffect(() => {
    let active = true;
    attendanceService
      .getSummary(selectedDate || undefined)
      .then((res) => {
        if (active) setSummary(res.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedDate]);

  useEffect(() => {
    let active = true;
    attendanceService
      .getAllAttendance(buildParams())
      .then((res) => {
        if (!active) return;
        setRecords(res.data || []);
        setMeta(res.meta || { total: 0, page: 1, limit, totalPages: 1 });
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
  }, [buildParams, limit]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const params = {};
      if (selectedDate) params.date = selectedDate;
      if (departmentFilter) params.department = departmentFilter;
      if (statusFilter) params.status = statusFilter;
      if (debouncedSearch) params.search = debouncedSearch;
      await attendanceService.exportCsv(params);
      toast.success('Attendance CSV exported.');
    } catch (err) {
      toast.error(err.message || 'Failed to export CSV.');
    } finally {
      setExporting(false);
    }
  };

  const handleManualSubmit = async (payload) => {
    setModalState((prev) => ({ ...prev, submitting: true }));
    try {
      await attendanceService.upsertManual(payload);
      toast.success('Attendance record saved.');
      setModalState({ open: false, record: null, submitting: false });
      await reloadAll();
    } catch (err) {
      setModalState((prev) => ({ ...prev, submitting: false }));
      toast.error(err.message || 'Failed to save attendance record.');
      throw err;
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteState.record) return;
    setDeleteState((prev) => ({ ...prev, loading: true }));
    try {
      await attendanceService.deleteRecord(deleteState.record.id);
      toast.success('Attendance record deleted.');
      setDeleteState({ open: false, record: null, loading: false });
      await reloadAll();
    } catch (err) {
      setDeleteState((prev) => ({ ...prev, loading: false }));
      toast.error(err.message || 'Failed to delete attendance record.');
    }
  };

  const resetFilters = () => {
    setLoading(true);
    setSelectedDate(new Date().toISOString().slice(0, 10));
    setDepartmentFilter('');
    setStatusFilter('');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
  };

  const summaryItems = [
    { label: 'Present', value: summary?.present ?? 0 },
    { label: 'Half-day', value: summary?.halfDay ?? 0 },
    { label: 'Absent', value: summary?.absent ?? 0 },
    { label: 'On Leave', value: summary?.onLeave ?? 0 },
    { label: 'Late', value: summary?.late ?? 0 },
    { label: 'Not Checked In', value: summary?.notCheckedIn ?? 0 },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-3xl font-bold tracking-tight text-surface-900">
              Company Attendance
            </h1>
            {summary?.holiday && (
              <Badge variant="primary">Holiday: {summary.holiday}</Badge>
            )}
            {summary?.isWeekend && !summary?.holiday && (
              <StatusBadge status="WEEKEND" />
            )}
          </div>
          <p className="text-surface-500 font-medium mt-1">
            Monitor daily attendance, manage overrides, and export reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="outline" onClick={handleExport} disabled={exporting}>
            <Download size={16} className="mr-2" />
            {exporting ? 'Exporting...' : 'Export CSV'}
          </Button>
          <Button onClick={() => setModalState({ open: true, record: null, submitting: false })}>
            <Plus size={16} className="mr-2" /> Mark Attendance
          </Button>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="flex gap-8 border-y border-surface-200 py-4 overflow-x-auto hide-scrollbar">
        {summaryItems.map((item, idx) => (
          <div
            key={item.label}
            className={cn(
              'flex flex-col min-w-[110px]',
              idx !== 0 && 'pl-8 border-l border-surface-200'
            )}
          >
            <span className="text-2xl font-bold text-surface-900">{item.value}</span>
            <span className="text-sm font-semibold text-surface-500">{item.label}</span>
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col xl:flex-row gap-3 justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="flex items-center gap-1.5">
            <DatePicker
              variant="pill"
              aria-label="Filter by date"
              value={selectedDate}
              onChange={(e) => {
                setLoading(true);
                setSelectedDate(e.target.value);
                setPage(1);
              }}
            />
            {selectedDate && (
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setSelectedDate('');
                  setPage(1);
                }}
                className="px-3 py-1.5 text-xs font-semibold bg-surface-100 hover:bg-surface-200 rounded-full text-surface-700"
              >
                All Dates
              </button>
            )}
          </div>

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

          <Select
            variant="pill"
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setLoading(true);
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            <option value="PRESENT">Present</option>
            <option value="HALF_DAY">Half-day</option>
            <option value="ABSENT">Absent</option>
            <option value="LEAVE">Leave</option>
          </Select>

          {(departmentFilter || statusFilter || debouncedSearch || !selectedDate) && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 rounded-full"
            >
              <RotateCcw size={13} /> Reset
            </button>
          )}
        </div>

        <SearchInput
          value={searchInput}
          onChange={setSearchInput}
          onDebouncedChange={(val) => {
            setLoading(true);
            setDebouncedSearch(val);
            setPage(1);
          }}
          placeholder="Search employee or ID..."
          className="xl:w-72 shrink-0"
        />
      </div>

      {/* Attendance Table */}
      {loading ? (
        <TableSkeleton rows={6} cols={8} />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true);
            reloadAll()
              .catch((err) => setError(err.message || 'Failed to load attendance.'))
              .finally(() => setLoading(false));
          }}
        />
      ) : records.length === 0 ? (
        <EmptyState
          title="No attendance records found"
          description="Try selecting another date or clearing your active filters."
          actionLabel="Reset Filters"
          onAction={resetFilters}
        />
      ) : (
        <Card className="border-transparent shadow-soft overflow-hidden bg-white">
          <Table>
            <TableHeader>
              <tr>
                <TableHead>Employee</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Check-in</TableHead>
                <TableHead>Check-out</TableHead>
                <TableHead>Hours</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Source / Note</TableHead>
                <TableHead align="right">Actions</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {records.map((record) => {
                const empName = record.user
                  ? `${record.user.firstName} ${record.user.lastName}`.trim()
                  : 'Unknown';
                const empCode = record.user?.profile?.employeeId;

                return (
                  <TableRow key={record.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <AvatarUpload
                          src={record.user?.profile?.profilePicture}
                          name={empName}
                          size="sm"
                          editable={false}
                        />
                        <div>
                          <p className="font-bold text-surface-900">{empName}</p>
                          <p className="text-xs text-surface-500">
                            {empCode ? `${empCode} • ` : ''}
                            {record.user?.email || ''}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-surface-600 font-medium">
                      {record.user?.profile?.department || '—'}
                    </TableCell>
                    <TableCell className="font-medium text-surface-900">{record.date}</TableCell>
                    <TableCell className="text-surface-600">{formatTime(record.checkIn)}</TableCell>
                    <TableCell className="text-surface-600">{formatTime(record.checkOut)}</TableCell>
                    <TableCell className="text-surface-700 font-medium">
                      {record.workingHours || '—'}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={record.status} />
                        {record.isLate && <StatusBadge status="LATE" />}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-surface-500 max-w-[200px] truncate">
                      <span className="font-semibold text-surface-700">{record.source}</span>
                      {record.note ? ` • ${record.note}` : ''}
                    </TableCell>
                    <TableCell align="right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setModalState({ open: true, record, submitting: false })
                          }
                          className="p-2 text-surface-500 hover:text-surface-900 hover:bg-surface-100 rounded-lg transition-colors"
                          title="Edit attendance"
                          aria-label={`Edit attendance for ${empName}`}
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteState({ open: true, record, loading: false })
                          }
                          className="p-2 text-surface-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete attendance"
                          aria-label={`Delete attendance for ${empName}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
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
            itemLabel="records"
            onPageChange={(nextPage) => {
              setLoading(true);
              setPage(nextPage);
            }}
          />
        </Card>
      )}

      <ManualAttendanceModal
        isOpen={modalState.open}
        record={modalState.record}
        defaultDate={selectedDate}
        employees={employeesList}
        onClose={() => setModalState({ open: false, record: null, submitting: false })}
        onSubmit={handleManualSubmit}
        isSubmitting={modalState.submitting}
      />

      <ConfirmationDialog
        isOpen={deleteState.open}
        onClose={() => setDeleteState({ open: false, record: null, loading: false })}
        onConfirm={handleConfirmDelete}
        isLoading={deleteState.loading}
        title="Delete Attendance Record?"
        message={`This will permanently remove the attendance record for ${deleteState.record?.date}.`}
        confirmText="Delete"
      />
    </div>
  );
}
