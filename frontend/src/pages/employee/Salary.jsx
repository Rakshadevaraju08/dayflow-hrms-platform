import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  Eye,
  FileText,
  IndianRupee,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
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
import { PayslipDetailModal } from '../../components/payroll/PayslipDetailModal';
import { payrollService } from '../../services/payrollService';
import { useToast } from '../../hooks/useToast';
import { formatCurrencyINR } from '../../lib/utils';

const formatMonthYear = (month, year) =>
  new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

export function Salary() {
  const toast = useToast();

  const [salaryData, setSalaryData] = useState(null);
  const [payslips, setPayslips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [selectedPayslip, setSelectedPayslip] = useState(null);

  const retryLoad = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([payrollService.getMyPayroll(), payrollService.getMyPayslips()])
      .then(([salaryRes, payslipsRes]) => {
        setSalaryData(salaryRes.data || null);
        setPayslips(payslipsRes.data || []);
      })
      .catch((err) => {
        setError(err.message || 'Failed to load salary and payslip information.');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([payrollService.getMyPayroll(), payrollService.getMyPayslips()])
      .then(([salaryRes, payslipsRes]) => {
        if (!active) return;
        setSalaryData(salaryRes.data || null);
        setPayslips(payslipsRes.data || []);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Failed to load salary and payslip information.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const currentYear = new Date().getFullYear();

  const ytd = useMemo(() => {
    const yearPayslips = payslips.filter((p) => p.year === currentYear);
    return yearPayslips.reduce(
      (acc, p) => ({
        count: acc.count + 1,
        gross: acc.gross + Number(p.grossSalary || 0),
        deductions: acc.deductions + Number(p.deductions || 0) + Number(p.lopDeduction || 0),
        net: acc.net + Number(p.netSalary || 0),
      }),
      { count: 0, gross: 0, deductions: 0, net: 0 }
    );
  }, [payslips, currentYear]);

  const handleDownloadPdf = async (payslip) => {
    if (!payslip) return;
    setDownloadingId(payslip.id);
    try {
      await payrollService.downloadPayslipPdf(payslip.id);
      toast.success(
        `Downloaded payslip for ${formatMonthYear(payslip.month, payslip.year)}.`
      );
    } catch (err) {
      toast.error(err.message || 'Failed to download payslip PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) return <LoadingState message="Loading salary details..." />;
  if (error) return <ErrorState message={error} onRetry={retryLoad} />;

  const hasSalary = Boolean(salaryData?.hasSalary);
  const basicSalary = salaryData?.basicSalary || 0;
  const allowancesAmount = salaryData?.allowances || 0;
  const deductionsAmount = salaryData?.deductions || 0;
  const grossSalary = salaryData?.grossSalary || 0;
  const netSalary = salaryData?.netSalary || 0;

  const effectiveDate = salaryData?.salaryEffectiveDate
    ? new Date(salaryData.salaryEffectiveDate).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : 'Not Specified';

  const latestPayslip = payslips[0] || null;

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-surface-900 mb-1">
            My Salary &amp; Payslips
          </h1>
          <p className="text-surface-500 font-medium">
            View your compensation structure, YTD earnings, and finalized payslips.
          </p>
        </div>
        <Button
          variant="outline"
          className="shrink-0 bg-white"
          disabled={!latestPayslip || downloadingId === latestPayslip?.id}
          onClick={() => handleDownloadPdf(latestPayslip)}
        >
          <Download size={18} className="mr-2" />
          {downloadingId && downloadingId === latestPayslip?.id
            ? 'Downloading...'
            : latestPayslip
            ? 'Download Latest Payslip'
            : 'No Payslips Yet'}
        </Button>
      </div>

      {/* Main Net Salary & YTD Highlight */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 border-transparent shadow-soft bg-gradient-to-r from-brand-600 to-brand-800 text-white overflow-hidden relative">
          <div className="absolute top-0 right-0 p-8 opacity-10">
            <IndianRupee size={120} aria-hidden="true" />
          </div>
          <CardContent className="p-8 relative z-10 flex flex-col justify-between h-full gap-6">
            <div>
              <p className="text-brand-100 font-medium mb-1 uppercase tracking-wider text-xs">
                Current Monthly Structure (Net)
              </p>
              <h2 className="text-4xl font-bold mb-2">
                {hasSalary ? formatCurrencyINR(netSalary) : 'Not Configured'}
              </h2>
              <p className="text-brand-200 text-sm flex items-center gap-1.5">
                <Calendar size={14} aria-hidden="true" /> Effective from {effectiveDate}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-white/15 text-sm">
              <div>
                <p className="text-brand-200 text-xs">Basic Salary</p>
                <p className="font-bold">
                  {hasSalary ? formatCurrencyINR(basicSalary) : '—'}
                </p>
              </div>
              <div>
                <p className="text-brand-200 text-xs">Allowances</p>
                <p className="font-bold">
                  {hasSalary ? formatCurrencyINR(allowancesAmount) : '—'}
                </p>
              </div>
              <div>
                <p className="text-brand-200 text-xs">Deductions</p>
                <p className="font-bold">
                  {hasSalary ? formatCurrencyINR(deductionsAmount) : '—'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* YTD Earnings Card */}
        <Card className="border-transparent shadow-soft bg-white">
          <CardHeader className="border-b border-surface-100 pb-4">
            <CardTitle className="text-lg">YTD Earnings ({currentYear})</CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <div>
              <span className="text-xs font-semibold text-surface-500 uppercase block">
                Net Paid / Finalized
              </span>
              <span className="text-3xl font-bold text-surface-900">
                {formatCurrencyINR(ytd.net, { decimals: 2 })}
              </span>
              <span className="text-xs text-surface-500 block mt-1">
                Across {ytd.count} finalized payslip{ytd.count === 1 ? '' : 's'}
              </span>
            </div>

            <div className="space-y-2 pt-3 border-t border-surface-100 text-sm">
              <div className="flex justify-between">
                <span className="text-surface-600 flex items-center gap-1.5">
                  <TrendingUp size={14} className="text-green-600" aria-hidden="true" /> Gross YTD
                </span>
                <span className="font-semibold text-surface-900">
                  {formatCurrencyINR(ytd.gross, { decimals: 2 })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-surface-600 flex items-center gap-1.5">
                  <TrendingDown size={14} className="text-red-500" aria-hidden="true" /> Deductions &amp; LOP YTD
                </span>
                <span className="font-semibold text-red-600">
                  {formatCurrencyINR(ytd.deductions, { decimals: 2 })}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Salary Breakdown Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="border-transparent shadow-soft bg-white">
          <CardHeader className="border-b border-surface-100 pb-4">
            <CardTitle className="text-lg flex items-center gap-2 text-surface-900">
              <TrendingUp size={18} className="text-green-500" aria-hidden="true" /> Monthly Earnings Structure
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-surface-100">
              <div className="flex justify-between items-center p-5">
                <span className="font-semibold text-surface-900">Basic Salary</span>
                <span className="font-bold text-surface-900">
                  {hasSalary ? formatCurrencyINR(basicSalary) : '—'}
                </span>
              </div>
              <div className="flex justify-between items-center p-5 bg-surface-50/50">
                <span className="font-medium text-surface-600">Total Allowances</span>
                <span className="font-semibold text-surface-900">
                  {hasSalary ? formatCurrencyINR(allowancesAmount) : '—'}
                </span>
              </div>
            </div>
            <div className="flex justify-between items-center p-5 bg-green-50 border-t border-green-100">
              <span className="font-bold text-green-900">Gross Monthly Salary</span>
              <span className="font-bold text-green-700 text-lg">
                {hasSalary ? formatCurrencyINR(grossSalary) : '—'}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-transparent shadow-soft bg-white">
          <CardHeader className="border-b border-surface-100 pb-4">
            <CardTitle className="text-lg flex items-center gap-2 text-surface-900">
              <TrendingDown size={18} className="text-red-500" aria-hidden="true" /> Monthly Deductions Structure
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-surface-100">
              <div className="flex justify-between items-center p-5 bg-surface-50/50">
                <span className="font-medium text-surface-600">Standard Monthly Deductions</span>
                <span className="font-semibold text-surface-900">
                  {hasSalary ? formatCurrencyINR(deductionsAmount) : '—'}
                </span>
              </div>
              <div className="flex justify-between items-center p-5">
                <span className="text-xs text-surface-500">
                  Loss of Pay (LOP) deductions are calculated per payroll period based on unpaid leave and absences.
                </span>
              </div>
            </div>
            <div className="flex justify-between items-center p-5 bg-red-50 border-t border-red-100">
              <span className="font-bold text-red-900">Base Monthly Deductions</span>
              <span className="font-bold text-red-700 text-lg">
                {hasSalary ? formatCurrencyINR(deductionsAmount) : '—'}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Payslip History Table */}
      <Card className="border-transparent shadow-soft overflow-hidden bg-white">
        <CardHeader className="border-b border-surface-100 pb-4">
          <CardTitle className="text-lg flex items-center gap-2">
            <FileText size={18} className="text-brand-600" aria-hidden="true" /> Payslip History
          </CardTitle>
        </CardHeader>
        <Table>
          <TableHeader>
            <tr>
              <TableHead>Month</TableHead>
              <TableHead>Paid / Working Days</TableHead>
              <TableHead align="right">Gross</TableHead>
              <TableHead align="right">Deductions + LOP</TableHead>
              <TableHead align="right">Net Pay</TableHead>
              <TableHead>Status</TableHead>
              <TableHead align="right">Actions</TableHead>
            </tr>
          </TableHeader>
          <TableBody>
            {payslips.length > 0 ? (
              payslips.map((slip) => {
                const totalDed =
                  Number(slip.deductions || 0) + Number(slip.lopDeduction || 0);
                return (
                  <TableRow key={slip.id}>
                    <TableCell className="font-semibold text-surface-900">
                      {formatMonthYear(slip.month, slip.year)}
                    </TableCell>
                    <TableCell className="text-surface-600">
                      <span>
                        {slip.paidDays} / {slip.workingDays}
                      </span>
                      {slip.lopDays > 0 && (
                        <span className="ml-2 text-xs font-semibold text-red-600">
                          ({slip.lopDays}d LOP)
                        </span>
                      )}
                    </TableCell>
                    <TableCell align="right" className="text-surface-700">
                      {formatCurrencyINR(slip.grossSalary, { decimals: 2 })}
                    </TableCell>
                    <TableCell align="right" className="text-red-600 font-medium">
                      {formatCurrencyINR(totalDed, { decimals: 2 })}
                    </TableCell>
                    <TableCell align="right" className="font-bold text-brand-700">
                      {formatCurrencyINR(slip.netSalary, { decimals: 2 })}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={slip.status} />
                    </TableCell>
                    <TableCell align="right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedPayslip(slip)}
                        >
                          <Eye size={14} className="mr-1.5" /> View
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={downloadingId === slip.id}
                          onClick={() => handleDownloadPdf(slip)}
                        >
                          <Download size={14} className="mr-1.5" />
                          {downloadingId === slip.id ? '...' : 'PDF'}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} className="px-6 py-10 text-center text-surface-500">
                  No finalized or paid payslips available yet.
                </td>
              </tr>
            )}
          </TableBody>
        </Table>
      </Card>

      <PayslipDetailModal
        isOpen={Boolean(selectedPayslip)}
        payslip={selectedPayslip}
        onClose={() => setSelectedPayslip(null)}
        onDownloadPdf={handleDownloadPdf}
      />
    </div>
  );
}
