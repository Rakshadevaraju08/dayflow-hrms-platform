import React, { useCallback, useEffect, useState } from 'react';
import {
  Edit2,
  Eye,
  Plus,
  RotateCcw,
  UserCheck,
  UserX,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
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
import { cn } from '../../lib/utils';
import { ErrorState } from '../../components/common/ErrorState';
import { EmptyState } from '../../components/common/EmptyState';
import { AvatarUpload } from '../../components/common/AvatarUpload';
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { EmployeeFormModal } from '../../components/admin/EmployeeFormModal';
import { EmployeeDetailDrawer } from '../../components/admin/EmployeeDetailDrawer';
import { employeeService } from '../../services/employeeService';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';

export function Employees() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [employees, setEmployees] = useState([]);
  const [stats, setStats] = useState(null);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState({
    department: '',
    employmentType: '',
    status: '',
    role: '',
    location: '',
  });
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const limit = 10;

  const [formModal, setFormModal] = useState({ open: false, mode: 'create', employee: null });
  const [formSubmitting, setFormSubmitting] = useState(false);

  const [drawerState, setDrawerState] = useState({ open: false, employee: null, loading: false });
  const [confirmState, setConfirmState] = useState({ open: false, employee: null, loading: false });

  const reloadStats = useCallback(() => {
    return employeeService
      .getStats()
      .then((res) => setStats(res.data))
      .catch(() => {});
  }, []);

  const buildQueryParams = useCallback(() => {
    const params = { page, limit, sortBy, sortOrder };
    if (debouncedSearch) params.search = debouncedSearch;
    if (filters.department) params.department = filters.department;
    if (filters.employmentType) params.employmentType = filters.employmentType;
    if (filters.status) params.status = filters.status;
    if (filters.role) params.role = filters.role;
    if (filters.location) params.location = filters.location;
    return params;
  }, [page, limit, sortBy, sortOrder, debouncedSearch, filters]);

  const reloadEmployees = useCallback(() => {
    return employeeService.getAllEmployees(buildQueryParams()).then((response) => {
      setEmployees(response.data || []);
      setMeta(response.meta || { total: 0, page: 1, limit, totalPages: 1 });
      setError(null);
    });
  }, [buildQueryParams, limit]);

  useEffect(() => {
    let active = true;
    employeeService
      .getStats()
      .then((res) => {
        if (active) setStats(res.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    employeeService
      .getAllEmployees(buildQueryParams())
      .then((response) => {
        if (!active) return;
        setEmployees(response.data || []);
        setMeta(response.meta || { total: 0, page: 1, limit, totalPages: 1 });
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load employees.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buildQueryParams, limit]);

  const handleFilterChange = (key, value) => {
    setLoading(true);
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const resetFilters = () => {
    setLoading(true);
    setSearchInput('');
    setDebouncedSearch('');
    setFilters({
      department: '',
      employmentType: '',
      status: '',
      role: '',
      location: '',
    });
    setSortBy('createdAt');
    setSortOrder('desc');
    setPage(1);
  };

  const handleSort = (column) => {
    setLoading(true);
    if (sortBy === column) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortOrder('asc');
    }
    setPage(1);
  };

  const openViewDrawer = async (emp) => {
    const userId = emp.user?.id || emp.userId;
    setDrawerState({ open: true, employee: emp, loading: true });
    try {
      const response = await employeeService.getEmployeeById(userId);
      setDrawerState({ open: true, employee: response.data, loading: false });
    } catch (err) {
      setDrawerState({ open: true, employee: emp, loading: false });
      toast.error(err.message || 'Failed to load full employee profile.');
    }
  };

  const openCreateModal = () => {
    setFormModal({ open: true, mode: 'create', employee: null });
  };

  const openEditModal = (emp) => {
    setDrawerState((prev) => ({ ...prev, open: false }));
    setFormModal({ open: true, mode: 'edit', employee: emp });
  };

  const handleFormSubmit = async (payload) => {
    setFormSubmitting(true);
    try {
      if (formModal.mode === 'create') {
        const response = await employeeService.createEmployee(payload);
        const created = response.data;
        toast.success(
          `Employee ${created?.employeeId || ''} created. Temporary credentials were emailed to ${
            created?.user?.email || payload.email
          }.`,
          'Employee Created'
        );
      } else {
        const userId = formModal.employee.user?.id || formModal.employee.userId;
        await employeeService.updateEmployee(userId, payload);
        toast.success('Employee profile updated successfully.');
      }
      setFormModal({ open: false, mode: 'create', employee: null });
      await Promise.all([reloadEmployees(), reloadStats()]);
    } catch (err) {
      toast.error(err.message || 'Failed to save employee.');
      throw err;
    } finally {
      setFormSubmitting(false);
    }
  };

  const openStatusDialog = (emp) => {
    setConfirmState({ open: true, employee: emp, loading: false });
  };

  const handleConfirmStatusChange = async () => {
    if (!confirmState.employee) return;
    const emp = confirmState.employee;
    const userId = emp.user?.id || emp.userId;
    const nextActive = emp.user?.isActive === false;

    setConfirmState((prev) => ({ ...prev, loading: true }));
    try {
      await employeeService.updateEmployeeStatus(userId, nextActive);
      toast.success(
        nextActive
          ? `${emp.user?.firstName} ${emp.user?.lastName} reactivated.`
          : `${emp.user?.firstName} ${emp.user?.lastName} deactivated.`
      );
      setConfirmState({ open: false, employee: null, loading: false });
      await Promise.all([reloadEmployees(), reloadStats()]);
    } catch (err) {
      setConfirmState((prev) => ({ ...prev, loading: false }));
      toast.error(err.message || 'Failed to update employee status.');
    }
  };

  const departmentOptions = (stats?.byDepartment || []).map((d) => d.department);
  const employmentTypeOptions = (stats?.byEmploymentType || []).map((t) => t.employmentType);
  const locationOptions = (stats?.byLocation || []).map((l) => l.location);

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    Object.values(filters).some(Boolean);

  const summary = [
    { label: 'Total Employees', value: stats?.total ?? meta.total },
    { label: 'Active', value: stats?.active ?? '—' },
    { label: 'On Leave', value: stats?.onLeaveToday ?? '—' },
    { label: 'New This Month', value: stats?.newThisMonth ?? '—' },
  ];

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-surface-900 mb-1">People</h1>
          <p className="text-surface-500 font-medium">Manage your organization&apos;s workforce.</p>
        </div>
        <Button className="shrink-0" onClick={openCreateModal}>
          <Plus size={18} className="mr-2" /> Add Employee
        </Button>
      </div>

      {/* Summary Metrics */}
      <div className="flex gap-8 border-y border-surface-200 py-4 overflow-x-auto hide-scrollbar">
        {summary.map((item, idx) => (
          <div
            key={item.label}
            className={cn('flex flex-col min-w-[120px]', idx !== 0 && 'pl-8 border-l border-surface-200')}
          >
            <span className="text-2xl font-bold text-surface-900">{item.value}</span>
            <span className="text-sm font-semibold text-surface-500">{item.label}</span>
          </div>
        ))}
      </div>

      {/* Main Content Area */}
      <div className="space-y-4">
        <div className="flex flex-col xl:flex-row gap-3 justify-between">
          <div className="flex flex-wrap gap-2 items-center">
            <Select
              variant="pill"
              aria-label="Filter by department"
              value={filters.department}
              onChange={(e) => handleFilterChange('department', e.target.value)}
            >
              <option value="">All Departments</option>
              {departmentOptions.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </Select>

            <Select
              variant="pill"
              aria-label="Filter by location"
              value={filters.location}
              onChange={(e) => handleFilterChange('location', e.target.value)}
            >
              <option value="">All Locations</option>
              {locationOptions.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </Select>

            <Select
              variant="pill"
              aria-label="Filter by employment type"
              value={filters.employmentType}
              onChange={(e) => handleFilterChange('employmentType', e.target.value)}
            >
              <option value="">All Types</option>
              {employmentTypeOptions.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </Select>

            <Select
              variant="pill"
              aria-label="Filter by status"
              value={filters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>

            <Select
              variant="pill"
              aria-label="Filter by role"
              value={filters.role}
              onChange={(e) => handleFilterChange('role', e.target.value)}
            >
              <option value="">All Roles</option>
              <option value="EMPLOYEE">Employee</option>
              <option value="HR">HR</option>
            </Select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 rounded-full transition-colors"
              >
                <RotateCcw size={13} /> Clear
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
            placeholder="Search name, email, or ID..."
            className="xl:w-72 shrink-0"
          />
        </div>

        {/* Table / States */}
        {loading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : error ? (
          <ErrorState
            message={error}
            onRetry={() => {
              setLoading(true);
              reloadEmployees()
                .catch((err) => setError(err.message || 'Failed to load employees.'))
                .finally(() => setLoading(false));
            }}
          />
        ) : employees.length === 0 ? (
          <EmptyState
            title="No employees found"
            description={
              hasActiveFilters
                ? 'No employees match the current search or filters.'
                : 'Get started by adding your first employee.'
            }
            actionLabel={hasActiveFilters ? 'Reset Filters' : 'Add Employee'}
            onAction={hasActiveFilters ? resetFilters : openCreateModal}
          />
        ) : (
          <Card className="border-transparent shadow-soft overflow-hidden bg-white">
            <Table>
              <TableHeader>
                <tr>
                  <TableHead
                    sortable
                    sortDirection={sortBy === 'name' ? sortOrder : false}
                    onSort={() => handleSort('name')}
                  >
                    Employee
                  </TableHead>
                  <TableHead
                    sortable
                    sortDirection={sortBy === 'employeeId' ? sortOrder : false}
                    onSort={() => handleSort('employeeId')}
                  >
                    ID
                  </TableHead>
                  <TableHead>Job Title</TableHead>
                  <TableHead
                    sortable
                    sortDirection={sortBy === 'department' ? sortOrder : false}
                    onSort={() => handleSort('department')}
                  >
                    Department
                  </TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead
                    sortable
                    sortDirection={sortBy === 'joiningDate' ? sortOrder : false}
                    onSort={() => handleSort('joiningDate')}
                  >
                    Joining Date
                  </TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead
                    sortable
                    sortDirection={sortBy === 'status' ? sortOrder : false}
                    onSort={() => handleSort('status')}
                  >
                    Status
                  </TableHead>
                  <TableHead align="right">Actions</TableHead>
                </tr>
              </TableHeader>
              <TableBody>
                {employees.map((emp) => {
                  const fullName = emp.user
                    ? `${emp.user.firstName} ${emp.user.lastName}`.trim()
                    : 'Unknown';
                  const email = emp.user?.email || 'N/A';
                  const isActive = emp.user?.isActive !== false;
                  const isSelf = emp.user?.id === currentUser?.id;

                  return (
                    <TableRow key={emp.user?.id || emp.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <AvatarUpload
                            src={emp.profilePicture}
                            name={fullName}
                            size="sm"
                            editable={false}
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-bold text-surface-900">{fullName}</p>
                              {emp.user?.role === 'HR' && (
                                <Badge variant="primary" className="text-[10px] px-1.5 py-0">
                                  HR
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs font-medium text-surface-500">{email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-semibold text-surface-600">
                        {emp.employeeId || 'Pending'}
                      </TableCell>
                      <TableCell className="text-surface-700 font-medium">
                        {emp.designation || '—'}
                      </TableCell>
                      <TableCell className="text-surface-600">{emp.department || '—'}</TableCell>
                      <TableCell className="text-surface-600">
                        {emp.location || (emp.city ? `${emp.city}, ${emp.state || ''}` : '—')}
                      </TableCell>
                      <TableCell className="text-surface-600">
                        {emp.joiningDate ? new Date(emp.joiningDate).toLocaleDateString() : '—'}
                      </TableCell>
                      <TableCell className="text-surface-600">{emp.employmentType || '—'}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <StatusBadge
                            status={isActive ? 'ACTIVE' : 'INACTIVE'}
                            className="px-2.5 py-1 text-xs"
                          />
                          {emp.onLeaveToday && (
                            <Badge variant="warning" className="px-2 py-0.5 text-[10px]">
                              On Leave
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell align="right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openViewDrawer(emp)}
                            className="p-2 text-surface-500 hover:text-brand-700 hover:bg-brand-50 rounded-lg transition-colors"
                            title="View profile"
                            aria-label={`View ${fullName}`}
                          >
                            <Eye size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(emp)}
                            className="p-2 text-surface-500 hover:text-surface-900 hover:bg-surface-100 rounded-lg transition-colors"
                            title="Edit employee"
                            aria-label={`Edit ${fullName}`}
                          >
                            <Edit2 size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openStatusDialog(emp)}
                            disabled={isSelf && isActive}
                            className={cn(
                              'p-2 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
                              isActive
                                ? 'text-surface-500 hover:text-red-600 hover:bg-red-50'
                                : 'text-surface-500 hover:text-green-600 hover:bg-green-50'
                            )}
                            title={
                              isSelf && isActive
                                ? 'You cannot deactivate yourself'
                                : isActive
                                ? 'Deactivate employee'
                                : 'Reactivate employee'
                            }
                            aria-label={
                              isActive ? `Deactivate ${fullName}` : `Reactivate ${fullName}`
                            }
                          >
                            {isActive ? <UserX size={16} /> : <UserCheck size={16} />}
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
              itemLabel="employees"
              onPageChange={(nextPage) => {
                setLoading(true);
                setPage(nextPage);
              }}
            />
          </Card>
        )}
      </div>

      {/* Add / Edit Modal */}
      <EmployeeFormModal
        key={`${formModal.mode}-${formModal.employee?.user?.id || 'new'}-${formModal.open}`}
        isOpen={formModal.open}
        mode={formModal.mode}
        employee={formModal.employee}
        currentUserId={currentUser?.id}
        onClose={() => setFormModal({ open: false, mode: 'create', employee: null })}
        onSubmit={handleFormSubmit}
        isSubmitting={formSubmitting}
      />

      {/* View Drawer */}
      <EmployeeDetailDrawer
        isOpen={drawerState.open}
        employee={drawerState.employee}
        loading={drawerState.loading}
        onClose={() => setDrawerState({ open: false, employee: null, loading: false })}
        onEdit={openEditModal}
        onUpdated={(updated) => {
          setDrawerState((prev) => ({ ...prev, employee: updated }));
          reloadEmployees();
          reloadStats();
        }}
      />

      {/* Deactivate / Reactivate Confirmation */}
      <ConfirmationDialog
        isOpen={confirmState.open}
        onClose={() => setConfirmState({ open: false, employee: null, loading: false })}
        onConfirm={handleConfirmStatusChange}
        isLoading={confirmState.loading}
        variant={confirmState.employee?.user?.isActive === false ? 'primary' : 'danger'}
        title={
          confirmState.employee?.user?.isActive === false
            ? 'Reactivate Employee?'
            : 'Deactivate Employee?'
        }
        message={
          confirmState.employee?.user?.isActive === false
            ? `${confirmState.employee?.user?.firstName} ${confirmState.employee?.user?.lastName} will regain access to Dayflow.`
            : `${confirmState.employee?.user?.firstName} ${confirmState.employee?.user?.lastName} will be signed out and blocked from logging in.`
        }
        confirmText={
          confirmState.employee?.user?.isActive === false ? 'Reactivate' : 'Deactivate'
        }
      />
    </div>
  );
}
