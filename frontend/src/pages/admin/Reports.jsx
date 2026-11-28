import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, RotateCcw } from 'lucide-react';
import { Card, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { DatePicker } from '../../components/ui/DatePicker';
import { Select } from '../../components/ui/Select';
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
import { ErrorState } from '../../components/common/ErrorState';
import { EmptyState } from '../../components/common/EmptyState';
import { reportService } from '../../services/reportService';
import { employeeService } from '../../services/employeeService';
import { useToast } from '../../hooks/useToast';
import { formatCurrencyINR } from '../../lib/utils';

const REPORT_TYPES = [
  { id: 'attendance', label: 'Attendance Report', icon: FileSpreadsheet },
  { id: 'leave', label: 'Leave Report', icon: FileSpreadsheet },
  { id: 'payroll', label: 'Payroll Report', icon: FileSpreadsheet },
];

const CURRENCY_KEYS = new Set([
  'basicSalary',
  'allowances',
  'grossSalary',
  'deductions',
  'lopDeduction',
  'netSalary',
]);

export function Reports() {
  const toast = useToast();

  const [reportType, setReportType] = useState('attendance');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [department, setDepartment] = useState('');
  const [departments, setDepartments] = useState([]);

  const [reportData, setReportData] = useState({
    columns: [],
    rows: [],
    totalCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [downloading, setDownloading] = useState(false);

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

  const buildFilterParams = useCallback(() => {
    const params = {};
    if (from) params.from = from;
    if (to) params.to = to;
    if (department) params.department = department;
    return params;
  }, [from, to, department]);

  const reloadPreview = useCallback(() => {
    return reportService
      .getReport(reportType, { ...buildFilterParams(), limit: 50 })
      .then((res) => {
        setReportData(res.data || { columns: [], rows: [], totalCount: 0 });
        setError(null);
      });
  }, [reportType, buildFilterParams]);

  useEffect(() => {
    let active = true;
    reportService
      .getReport(reportType, { ...buildFilterParams(), limit: 50 })
      .then((res) => {
        if (!active) return;
        setReportData(res.data || { columns: [], rows: [], totalCount: 0 });
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load report preview.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportType, buildFilterParams]);

  const handleDownloadCsv = async () => {
    setDownloading(true);
    try {
      await reportService.downloadCsv(reportType, buildFilterParams());
      toast.success('CSV report downloaded.');
    } catch (err) {
      toast.error(err.message || 'Failed to export CSV report.');
    } finally {
      setDownloading(false);
    }
  };

  const handleReset = () => {
    setLoading(true);
    setFrom('');
    setTo('');
    setDepartment('');
  };

  const renderCell = (colKey, val) => {
    if (val === null || val === undefined || val === '') return '—';
    if (CURRENCY_KEYS.has(colKey)) {
      return formatCurrencyINR(val, { decimals: 2 });
    }
    return String(val);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-surface-900 mb-1">
            HR Reports
          </h1>
          <p className="text-surface-500 font-medium">
            Preview attendance, leave, and payroll datasets and export Excel-ready CSV files.
          </p>
        </div>

        <Button
          onClick={handleDownloadCsv}
          disabled={downloading || loading || reportData.totalCount === 0}
        >
          <Download size={16} className="mr-2" />
          {downloading ? 'Exporting...' : 'Download CSV'}
        </Button>
      </div>

      {/* Filters Card */}
      <Card className="border-transparent shadow-soft bg-white">
        <CardContent className="p-6 space-y-5">
          <Tabs
            items={REPORT_TYPES}
            activeKey={reportType}
            onChange={(nextType) => {
              setLoading(true);
              setReportType(nextType);
            }}
            variant="pill"
            ariaLabel="Report dataset type"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <DatePicker
              id="report-from"
              label="From Date"
              variant="compact"
              value={from}
              onChange={(e) => {
                setLoading(true);
                setFrom(e.target.value);
              }}
            />

            <DatePicker
              id="report-to"
              label="To Date"
              variant="compact"
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setLoading(true);
                setTo(e.target.value);
              }}
            />

            <Select
              id="report-dept"
              label="Department"
              variant="compact"
              aria-label="Filter by department"
              value={department}
              onChange={(e) => {
                setLoading(true);
                setDepartment(e.target.value);
              }}
            >
              <option value="">All Departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </Select>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              {(from || to || department) && (
                <Button variant="outline" onClick={handleReset}>
                  <RotateCcw size={14} className="mr-1.5" /> Reset
                </Button>
              )}
              <span className="text-xs font-semibold text-surface-500">
                Showing {reportData.rows.length} of {reportData.totalCount} row(s)
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Preview Table */}
      {loading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            setLoading(true);
            reloadPreview()
              .catch((err) => setError(err.message || 'Failed to load report preview.'))
              .finally(() => setLoading(false));
          }}
        />
      ) : reportData.rows.length === 0 ? (
        <EmptyState
          title="No matching records"
          description="Try widening the date range or selecting another department."
          actionLabel={from || to || department ? 'Reset Filters' : undefined}
          onAction={from || to || department ? handleReset : undefined}
        />
      ) : (
        <Card className="border-transparent shadow-soft overflow-hidden bg-white">
          <div className="px-6 py-4 border-b border-surface-100 flex flex-wrap items-center justify-between gap-2 text-xs text-surface-500 font-semibold">
            <span>Preview (up to first 50 rows)</span>
            <span>Total matching records: {reportData.totalCount}</span>
          </div>
          <Table>
            <TableHeader>
              <tr>
                {reportData.columns.map((col) => (
                  <TableHead key={col.key} className="px-5 py-3.5">
                    {col.label}
                  </TableHead>
                ))}
              </tr>
            </TableHeader>
            <TableBody>
              {reportData.rows.map((row, idx) => (
                <TableRow key={idx}>
                  {reportData.columns.map((col) => (
                    <TableCell key={col.key} className="px-5 py-3.5 text-surface-700">
                      {renderCell(col.key, row[col.key])}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
