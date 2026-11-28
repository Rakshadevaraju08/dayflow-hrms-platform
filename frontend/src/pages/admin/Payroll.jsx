import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit2,
  Eye,
  Lock,
  Play,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Label } from '../../components/ui/Label';
import { Badge } from '../../components/ui/Badge';
import { DatePicker } from '../../components/ui/DatePicker';
import { Modal } from '../../components/ui/Modal';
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
import { ConfirmationDialog } from '../../components/common/ConfirmationDialog';
import { PayslipDetailModal } from '../../components/payroll/PayslipDetailModal';
import { payrollService } from '../../services/payrollService';
import { employeeService } from '../../services/employeeService';
import { useToast } from '../../hooks/useToast';
import { extractApiError } from '../../lib/errorUtils';
import { formatCurrencyINR } from '../../lib/utils';

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, idx) => ({
  value: idx + 1,
  label: new Date(Date.UTC(2026, idx, 1)).toLocaleDateString('en-US', {
    month: 'long',
    timeZone: 'UTC',
  }),
}));

const getDefaultRunPeriod = () => {
  const now = new Date();
  const prev = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1));
  return {
    month: prev.getUTCMonth() + 1,
    year: prev.getUTCFullYear(),
  };
};

const PAYROLL_TABS = [
  { id: 'structure', label: 'Salary Structure' },
  { id: 'run', label: 'Payroll Run' },
];

export function AdminPayroll() {
  const toast = useToast();

  const [activeTab, setActiveTab] = useState('structure');
  const [departments, setDepartments] = useState([]);

  // Salary Structure Tab
  const [employees, setEmployees] = useState([]);
  const [structureMeta, setStructureMeta] = useState({
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1,
  });
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [structurePage, setStructurePage] = useState(1);
  const [structureLoading, setStructureLoading] = useState(true);
  const [structureError, setStructureError] = useState(null);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [selectedEmp, setSelectedEmp] = useState(null);
  const [formData, setFormData] = useState({
    basicSalary: '',
    allowances: '',
    deductions: '',
    salaryEffectiveDate: '',
  });
  const [editErrors, setEditErrors] = useState({});
  const [editStatus, setEditStatus] = useState('idle');

  // Payroll Run Tab
  const defaultPeriod = getDefaultRunPeriod();
  const [runMonth, setRunMonth] = useState(defaultPeriod.month);
  const [runYear, setRunYear] = useState(defaultPeriod.year);
  const [payslips, setPayslips] = useState([]);
  const [runSummary, setRunSummary] = useState({
    headcount: 0,
    totalGross: 0,
    totalNet: 0,
    totalLopDeduction: 0,
    totalLopDays: 0,
    statusCounts: { draft: 0, finalized: 0, paid: 0 },
  });
  const [runLoading, setRunLoading] = useState(false);
  const [runError, setRunError] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [bulkAction, setBulkAction] = useState({ open: false, type: null, loading: false });
  const [rowActionId, setRowActionId] = useState(null);
  const [selectedPayslip, setSelectedPayslip] = useState(null);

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

  const buildStructureParams = useCallback(() => {
    const params = { page: structurePage, limit: 15 };
    if (debouncedSearch) params.search = debouncedSearch;
    if (departmentFilter) params.department = departmentFilter;
    return params;
  }, [structurePage, debouncedSearch, departmentFilter]);

  const reloadStructures = useCallback(() => {
    return payrollService.getAllPayroll(buildStructureParams()).then((res) => {
      setEmployees(res.data || []);
      setStructureMeta(res.meta || { total: 0, page: 1, limit: 15, totalPages: 1 });
      setStructureError(null);
    });
  }, [buildStructureParams]);

  useEffect(() => {
    let active = true;
    payrollService
      .getAllPayroll(buildStructureParams())
      .then((res) => {
        if (!active) return;
        setEmployees(res.data || []);
        setStructureMeta(res.meta || { total: 0, page: 1, limit: 15, totalPages: 1 });
        setStructureError(null);
      })
      .catch((err) => {
        if (active) setStructureError(err.message || 'Failed to load payroll data.');
      })
      .finally(() => {
        if (active) setStructureLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buildStructureParams]);

  const reloadPayrollRun = useCallback((targetMonth, targetYear) => {
    return Promise.all([
      payrollService.getPayslips({ month: targetMonth, year: targetYear, limit: 100 }),
      payrollService.getSummary({ month: targetMonth, year: targetYear }),
    ]).then(([slipsRes, sumRes]) => {
      setPayslips(slipsRes.data || []);
      if (sumRes.data) setRunSummary(sumRes.data);
      setRunError(null);
    });
  }, []);

  useEffect(() => {
    if (activeTab !== 'run') return undefined;
    let active = true;
    Promise.all([
      payrollService.getPayslips({ month: runMonth, year: runYear, limit: 100 }),
      payrollService.getSummary({ month: runMonth, year: runYear }),
    ])
      .then(([slipsRes, sumRes]) => {
        if (!active) return;
        setPayslips(slipsRes.data || []);
        if (sumRes.data) setRunSummary(sumRes.data);
        setRunError(null);
      })
      .catch((err) => {
        if (active) setRunError(err.message || 'Failed to load monthly payroll run.');
      })
      .finally(() => {
        if (active) setRunLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, runMonth, runYear]);

  const openEditModal = (emp) => {
    setSelectedEmp(emp);
    setFormData({
      basicSalary: (emp.basicSalary ?? 0).toString(),
      allowances: (emp.allowances ?? 0).toString(),
      deductions: (emp.deductions ?? 0).toString(),
      salaryEffectiveDate: emp.salaryEffectiveDate
        ? new Date(emp.salaryEffectiveDate).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0],
    });
    setEditErrors({});
    setEditStatus('idle');
    setEditModalOpen(true);
  };

  const handleSalarySubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (formData.basicSalary === '' || Number(formData.basicSalary) < 0) {
      errs.basicSalary = 'Basic salary must be 0 or higher.';
    }
    if (formData.allowances === '' || Number(formData.allowances) < 0) {
      errs.allowances = 'Allowances must be 0 or higher.';
    }
    if (formData.deductions === '' || Number(formData.deductions) < 0) {
      errs.deductions = 'Deductions must be 0 or higher.';
    }
    if (!formData.salaryEffectiveDate) {
      errs.salaryEffectiveDate = 'Effective date is required.';
    }
    if (Object.keys(errs).length > 0) {
      setEditErrors(errs);
      return;
    }

    setEditErrors({});
    setEditStatus('loading');
    try {
      await payrollService.updatePayroll(selectedEmp.employeeId, {
        basicSalary: Number(formData.basicSalary),
        allowances: Number(formData.allowances),
        deductions: Number(formData.deductions),
        salaryEffectiveDate: formData.salaryEffectiveDate,
      });
      setEditStatus('success');
      toast.success('Salary structure updated successfully.');
      await reloadStructures();
      setTimeout(() => setEditModalOpen(false), 700);
    } catch (err) {
      setEditStatus('idle');
      const parsed = extractApiError(err, 'Failed to update salary structure.');
      if (parsed.fieldErrors) setEditErrors(parsed.fieldErrors);
      toast.error(parsed.message);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await payrollService.generatePayroll({
        month: Number(runMonth),
        year: Number(runYear),
      });
      const genSummary = res.data;
      toast.success(
        `Generated ${genSummary.generatedCount} DRAFT payslip(s) (${genSummary.workingDays} working days).`
      );
      await reloadPayrollRun(runMonth, runYear);
    } catch (err) {
      toast.error(err.message || 'Failed to generate monthly payroll.');
    } finally {
      setGenerating(false);
    }
  };

  const handleBulkConfirm = async () => {
    if (!bulkAction.type) return;
    setBulkAction((prev) => ({ ...prev, loading: true }));
    try {
      if (bulkAction.type === 'FINALIZE') {
        const res = await payrollService.bulkFinalizePayslips({
          month: Number(runMonth),
          year: Number(runYear),
        });
        toast.success(`Finalized ${res.data?.updatedCount ?? 0} payslip(s).`);
      } else if (bulkAction.type === 'PAY') {
        const res = await payrollService.bulkPayPayslips({
          month: Number(runMonth),
          year: Number(runYear),
        });
        toast.success(`Marked ${res.data?.updatedCount ?? 0} payslip(s) as PAID.`);
      }
      setBulkAction({ open: false, type: null, loading: false });
      await reloadPayrollRun(runMonth, runYear);
    } catch (err) {
      setBulkAction((prev) => ({ ...prev, loading: false }));
      toast.error(err.message || 'Bulk action failed.');
    }
  };

  const handleRowFinalize = async (slip) => {
    setRowActionId(slip.id);
    try {
      await payrollService.finalizePayslip(slip.id);
      toast.success(`Finalized payslip for ${slip.employeeName}.`);
      await reloadPayrollRun(runMonth, runYear);
    } catch (err) {
      toast.error(err.message || 'Failed to finalize payslip.');
    } finally {
      setRowActionId(null);
    }
  };

  const handleRowPay = async (slip) => {
    setRowActionId(slip.id);
    try {
      await payrollService.payPayslip(slip.id);
      toast.success(`Marked payslip as PAID for ${slip.employeeName}.`);
      await reloadPayrollRun(runMonth, runYear);
    } catch (err) {
      toast.error(err.message || 'Failed to mark payslip as paid.');
    } finally {
      setRowActionId(null);
    }
  };

  const handleDownloadPdf = async (slip) => {
    setRowActionId(slip.id);
    try {
      await payrollService.downloadPayslipPdf(slip.id);
      toast.success(`Downloaded PDF payslip for ${slip.employeeName}.`);
    } catch (err) {
      toast.error(err.message || 'Failed to download payslip PDF.');
    } finally {
      setRowActionId(null);
    }
  };

  const currentGross = Number(formData.basicSalary || 0) + Number(formData.allowances || 0);
  const currentNet = currentGross - Number(formData.deductions || 0);

  const currentPeriodYear = new Date().getFullYear();
  const yearOptions = [currentPeriodYear - 1, currentPeriodYear, currentPeriodYear + 1];

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-surface-900 mb-1">
            Payroll Management
          </h1>
          <p className="text-surface-500 font-medium">
            Manage employee salary structures and run monthly payroll with LOP calculations.
          </p>
        </div>

        <Tabs
          items={PAYROLL_TABS}
          activeKey={activeTab}
          onChange={(nextTab) => {
            if (nextTab === 'run') setRunLoading(true);
            setActiveTab(nextTab);
          }}
          variant="segmented"
          ariaLabel="Payroll management sections"
        />
      </div>

      {/* TAB 1: SALARY STRUCTURE */}
      {activeTab === 'structure' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 justify-between">
            <div className="flex flex-wrap gap-2 items-center">
              <Select
                variant="pill"
                aria-label="Filter by department"
                value={departmentFilter}
                onChange={(e) => {
                  setStructureLoading(true);
                  setDepartmentFilter(e.target.value);
                  setStructurePage(1);
                }}
              >
                <option value="">All Departments</option>
                {departments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </Select>

              {(departmentFilter || debouncedSearch) && (
                <button
                  type="button"
                  onClick={() => {
                    setStructureLoading(true);
                    setDepartmentFilter('');
                    setSearchInput('');
                    setDebouncedSearch('');
                    setStructurePage(1);
                  }}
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
                setStructureLoading(true);
                setDebouncedSearch(val);
                setStructurePage(1);
              }}
              placeholder="Search employee or ID..."
              className="sm:w-72"
            />
          </div>

          {structureLoading ? (
            <TableSkeleton rows={6} cols={6} />
          ) : structureError ? (
            <ErrorState
              message={structureError}
              onRetry={() => {
                setStructureLoading(true);
                reloadStructures()
                  .catch((err) => setStructureError(err.message || 'Failed to load payroll data.'))
                  .finally(() => setStructureLoading(false));
              }}
            />
          ) : employees.length === 0 ? (
            <EmptyState
              title="No active employees found"
              description="Try clearing your search or department filter."
            />
          ) : (
            <Card className="border-transparent shadow-soft overflow-hidden bg-white">
              <Table>
                <TableHeader>
                  <tr>
                    <TableHead>Employee</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead align="right">Basic Salary</TableHead>
                    <TableHead align="right">Allowances</TableHead>
                    <TableHead align="right">Deductions</TableHead>
                    <TableHead align="right">Net Salary</TableHead>
                    <TableHead align="right">Actions</TableHead>
                  </tr>
                </TableHeader>
                <TableBody>
                  {employees.map((emp) => (
                    <TableRow key={emp.employeeId}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <AvatarUpload
                            src={emp.profilePicture}
                            name={emp.name || 'User'}
                            size="sm"
                            editable={false}
                          />
                          <div>
                            <p className="font-bold text-surface-900 leading-tight">
                              {emp.name || 'Unknown'}
                            </p>
                            <p className="text-[11px] text-surface-500 font-medium">
                              {emp.employeeCode ? `${emp.employeeCode} • ` : ''}
                              {emp.email}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-surface-600 font-medium">
                        {emp.department || '—'}
                      </TableCell>
                      <TableCell align="right" className="font-medium text-surface-900">
                        {emp.hasSalary ? (
                          formatCurrencyINR(emp.basicSalary)
                        ) : (
                          <Badge variant="warning">Not set</Badge>
                        )}
                      </TableCell>
                      <TableCell align="right" className="text-surface-600">
                        {emp.hasSalary ? formatCurrencyINR(emp.allowances || 0) : '—'}
                      </TableCell>
                      <TableCell align="right" className="text-red-600">
                        {emp.hasSalary ? formatCurrencyINR(emp.deductions || 0) : '—'}
                      </TableCell>
                      <TableCell align="right" className="font-bold text-brand-700">
                        {emp.hasSalary ? formatCurrencyINR(emp.netSalary) : '—'}
                      </TableCell>
                      <TableCell align="right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEditModal(emp)}
                        >
                          <Edit2 size={14} className="mr-1.5" />
                          {emp.hasSalary ? 'Edit' : 'Set Salary'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <Pagination
                page={structureMeta.page}
                totalPages={structureMeta.totalPages}
                total={structureMeta.total}
                limit={structureMeta.limit}
                itemLabel="employees"
                onPageChange={(nextPage) => {
                  setStructureLoading(true);
                  setStructurePage(nextPage);
                }}
              />
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: PAYROLL RUN */}
      {activeTab === 'run' && (
        <div className="space-y-6">
          <Card className="border-transparent shadow-soft bg-white">
            <CardContent className="p-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="flex flex-wrap items-end gap-3">
                <Select
                  id="payroll-month"
                  label="Month"
                  variant="compact"
                  value={runMonth}
                  onChange={(e) => {
                    setRunLoading(true);
                    setRunMonth(Number(e.target.value));
                  }}
                >
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </Select>

                <Select
                  id="payroll-year"
                  label="Year"
                  variant="compact"
                  value={runYear}
                  onChange={(e) => {
                    setRunLoading(true);
                    setRunYear(Number(e.target.value));
                  }}
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={handleGenerate} disabled={generating || runLoading}>
                  <Play size={15} className="mr-1.5" />
                  {generating ? 'Generating...' : 'Generate Payroll'}
                </Button>

                <Button
                  variant="outline"
                  disabled={runSummary.statusCounts?.draft === 0 || runLoading}
                  onClick={() => setBulkAction({ open: true, type: 'FINALIZE', loading: false })}
                >
                  <Lock size={15} className="mr-1.5" /> Finalize All (
                  {runSummary.statusCounts?.draft || 0})
                </Button>

                <Button
                  variant="outline"
                  disabled={runSummary.statusCounts?.finalized === 0 || runLoading}
                  onClick={() => setBulkAction({ open: true, type: 'PAY', loading: false })}
                >
                  <Wallet size={15} className="mr-1.5" /> Mark Paid (
                  {runSummary.statusCounts?.finalized || 0})
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Totals Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Headcount"
              value={runSummary.headcount}
              subtext={`${runSummary.statusCounts?.draft || 0} Draft • ${
                runSummary.statusCounts?.finalized || 0
              } Finalized • ${runSummary.statusCounts?.paid || 0} Paid`}
            />
            <StatCard
              label="Total Gross"
              value={formatCurrencyINR(runSummary.totalGross, { decimals: 2 })}
            />
            <StatCard
              label="Total LOP Deduction"
              value={formatCurrencyINR(runSummary.totalLopDeduction, { decimals: 2 })}
              valueClassName="text-red-600"
              subtext={`${runSummary.totalLopDays} total LOP day(s)`}
            />
            <StatCard
              label="Total Net Payable"
              value={formatCurrencyINR(runSummary.totalNet, { decimals: 2 })}
              valueClassName="text-brand-700"
            />
          </div>

          {runLoading ? (
            <TableSkeleton rows={6} cols={7} />
          ) : runError ? (
            <ErrorState
              message={runError}
              onRetry={() => {
                setRunLoading(true);
                reloadPayrollRun(runMonth, runYear)
                  .catch((err) => setRunError(err.message || 'Failed to load monthly payroll run.'))
                  .finally(() => setRunLoading(false));
              }}
            />
          ) : payslips.length === 0 ? (
            <EmptyState
              title="No payslips generated for this period"
              description="Click Generate Payroll to compute DRAFT payslips from attendance and leave records."
              actionLabel="Generate Payroll"
              onAction={handleGenerate}
            />
          ) : (
            <Card className="border-transparent shadow-soft overflow-hidden bg-white">
              <Table>
                <TableHeader>
                  <tr>
                    <TableHead>Employee</TableHead>
                    <TableHead>Paid / Working</TableHead>
                    <TableHead align="right">LOP Days</TableHead>
                    <TableHead align="right">Gross</TableHead>
                    <TableHead align="right">LOP Deduction</TableHead>
                    <TableHead align="right">Net Pay</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead align="right">Actions</TableHead>
                  </tr>
                </TableHeader>
                <TableBody>
                  {payslips.map((slip) => (
                    <TableRow key={slip.id}>
                      <TableCell>
                        <p className="font-bold text-surface-900">{slip.employeeName}</p>
                        <p className="text-[11px] text-surface-500 font-medium">
                          {slip.employeeCode ? `${slip.employeeCode} • ` : ''}
                          {slip.department || '—'}
                        </p>
                      </TableCell>
                      <TableCell className="text-surface-700 font-medium">
                        {slip.paidDays} / {slip.workingDays}
                      </TableCell>
                      <TableCell align="right" className="font-semibold text-red-600">
                        {slip.lopDays}
                      </TableCell>
                      <TableCell align="right" className="text-surface-700">
                        {formatCurrencyINR(slip.grossSalary, { decimals: 2 })}
                      </TableCell>
                      <TableCell align="right" className="text-red-600">
                        {formatCurrencyINR(slip.lopDeduction, { decimals: 2 })}
                      </TableCell>
                      <TableCell align="right" className="font-bold text-brand-700">
                        {formatCurrencyINR(slip.netSalary, { decimals: 2 })}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={slip.status} />
                      </TableCell>
                      <TableCell align="right">
                        <div className="inline-flex items-center gap-1.5">
                          {slip.status === 'DRAFT' && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={rowActionId === slip.id}
                              onClick={() => handleRowFinalize(slip)}
                            >
                              Finalize
                            </Button>
                          )}
                          {slip.status === 'FINALIZED' && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={rowActionId === slip.id}
                              onClick={() => handleRowPay(slip)}
                            >
                              Mark Paid
                            </Button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedPayslip(slip)}
                            className="p-2 text-surface-500 hover:text-surface-900 hover:bg-surface-100 rounded-lg transition-colors"
                            title="View breakdown"
                            aria-label={`View payslip for ${slip.employeeName}`}
                          >
                            <Eye size={16} />
                          </button>
                          <button
                            type="button"
                            disabled={rowActionId === slip.id}
                            onClick={() => handleDownloadPdf(slip)}
                            className="p-2 text-surface-500 hover:text-brand-600 hover:bg-brand-50 rounded-lg transition-colors"
                            title="Download PDF"
                            aria-label={`Download PDF for ${slip.employeeName}`}
                          >
                            <Download size={16} />
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>
      )}

      {/* Edit Salary Structure Modal */}
      <Modal
        isOpen={Boolean(editModalOpen && selectedEmp)}
        onClose={() => setEditModalOpen(false)}
        disableClose={editStatus === 'loading'}
        headerClassName="bg-surface-50/50"
        title="Edit Salary Structure"
        description={selectedEmp ? `${selectedEmp.name} (${selectedEmp.email})` : undefined}
        size="md"
      >
        {selectedEmp && (
          <form onSubmit={handleSalarySubmit} className="p-6 space-y-5" noValidate>
            {editStatus === 'success' && (
              <div className="p-3 bg-green-50 border border-green-100 text-green-700 rounded-lg text-sm font-medium flex items-center gap-2">
                <CheckCircle2 size={16} /> Salary updated successfully!
              </div>
            )}

            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="sal-basic">Basic Salary (₹)</Label>
                <Input
                  id="sal-basic"
                  type="number"
                  value={formData.basicSalary}
                  onChange={(e) => {
                    setFormData((prev) => ({ ...prev, basicSalary: e.target.value }));
                    if (editErrors.basicSalary)
                      setEditErrors((p) => ({ ...p, basicSalary: undefined }));
                  }}
                  disabled={editStatus !== 'idle'}
                  required
                  min="0"
                />
                {editErrors.basicSalary && (
                  <p className="text-xs text-red-600">{editErrors.basicSalary}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sal-allowances">Allowances (₹)</Label>
                <Input
                  id="sal-allowances"
                  type="number"
                  value={formData.allowances}
                  onChange={(e) => {
                    setFormData((prev) => ({ ...prev, allowances: e.target.value }));
                    if (editErrors.allowances)
                      setEditErrors((p) => ({ ...p, allowances: undefined }));
                  }}
                  disabled={editStatus !== 'idle'}
                  required
                  min="0"
                />
                {editErrors.allowances && (
                  <p className="text-xs text-red-600">{editErrors.allowances}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sal-deductions">Deductions (₹)</Label>
                <Input
                  id="sal-deductions"
                  type="number"
                  value={formData.deductions}
                  onChange={(e) => {
                    setFormData((prev) => ({ ...prev, deductions: e.target.value }));
                    if (editErrors.deductions)
                      setEditErrors((p) => ({ ...p, deductions: undefined }));
                  }}
                  disabled={editStatus !== 'idle'}
                  required
                  min="0"
                />
                {editErrors.deductions && (
                  <p className="text-xs text-red-600">{editErrors.deductions}</p>
                )}
              </div>

              <DatePicker
                id="sal-effectiveDate"
                label="Salary Effective Date"
                required
                value={formData.salaryEffectiveDate}
                onChange={(e) => {
                  setFormData((prev) => ({
                    ...prev,
                    salaryEffectiveDate: e.target.value,
                  }));
                  if (editErrors.salaryEffectiveDate)
                    setEditErrors((p) => ({ ...p, salaryEffectiveDate: undefined }));
                }}
                disabled={editStatus !== 'idle'}
                error={editErrors.salaryEffectiveDate}
              />

              <div className="mt-6 p-4 bg-brand-50 rounded-xl border border-brand-100 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="font-medium text-brand-700">Gross Salary</span>
                  <span className="font-bold text-brand-800">
                    {formatCurrencyINR(currentGross)}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="font-medium text-brand-700">Net Salary</span>
                  <span className="font-bold text-brand-900">
                    {formatCurrencyINR(currentNet)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex gap-3 pt-4 border-t border-surface-100">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setEditModalOpen(false)}
                disabled={editStatus !== 'idle'}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1" disabled={editStatus !== 'idle'}>
                {editStatus === 'loading' ? 'Saving...' : 'Confirm & Save'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <PayslipDetailModal
        isOpen={Boolean(selectedPayslip)}
        payslip={selectedPayslip}
        onClose={() => setSelectedPayslip(null)}
        onDownloadPdf={handleDownloadPdf}
      />

      <ConfirmationDialog
        isOpen={bulkAction.open}
        onClose={() => setBulkAction({ open: false, type: null, loading: false })}
        onConfirm={handleBulkConfirm}
        isLoading={bulkAction.loading}
        variant="default"
        title={
          bulkAction.type === 'FINALIZE'
            ? 'Finalize All Draft Payslips?'
            : 'Mark Finalized Payslips as Paid?'
        }
        message={
          bulkAction.type === 'FINALIZE'
            ? `Finalizing makes ${
                runSummary.statusCounts?.draft || 0
              } payslip(s) visible to employees and locks them from regeneration.`
            : `This will mark ${
                runSummary.statusCounts?.finalized || 0
              } finalized payslip(s) as PAID and record the payout timestamp.`
        }
        confirmText={bulkAction.type === 'FINALIZE' ? 'Finalize All' : 'Mark Paid'}
      />
    </div>
  );
}
