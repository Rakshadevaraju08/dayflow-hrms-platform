import React from 'react';
import { Download, FileText } from 'lucide-react';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { StatusBadge } from '../ui/StatusBadge';
import { formatCurrencyINR } from '../../lib/utils';

const formatPeriodLabel = (month, year) =>
  new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

export function PayslipDetailModal({ isOpen, payslip, onClose, onDownloadPdf }) {
  const periodLabel = payslip ? formatPeriodLabel(payslip.month, payslip.year) : '';
  const totalDeductions = payslip
    ? Number(payslip.deductions || 0) + Number(payslip.lopDeduction || 0)
    : 0;

  return (
    <Modal
      isOpen={Boolean(isOpen && payslip)}
      onClose={onClose}
      size="lg"
      headerClassName="bg-surface-50/50"
      title={payslip ? `Payslip — ${periodLabel}` : 'Payslip'}
      description={
        payslip
          ? `${payslip.employeeName || 'Employee'}${
              payslip.employeeCode ? ` (${payslip.employeeCode})` : ''
            }${payslip.department ? ` • ${payslip.department}` : ''}`
          : undefined
      }
      icon={
        <div className="w-10 h-10 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center">
          <FileText size={20} aria-hidden="true" />
        </div>
      }
    >
      {payslip && (
        <div className="p-6 space-y-5 text-sm">
          <div className="flex items-center justify-between">
            <StatusBadge status={payslip.status} />
            {payslip.paidAt && (
              <span className="text-xs text-surface-500">
                Paid on {new Date(payslip.paidAt).toLocaleDateString()}
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 p-4 rounded-xl bg-surface-50 border border-surface-100 text-center">
            <div>
              <p className="text-xs font-semibold text-surface-500">Working Days</p>
              <p className="text-lg font-bold text-surface-900">{payslip.workingDays}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-surface-500">Paid Days</p>
              <p className="text-lg font-bold text-green-700">{payslip.paidDays}</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-surface-500">LOP Days</p>
              <p className="text-lg font-bold text-red-600">{payslip.lopDays}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-surface-200 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-surface-500">
                Earnings
              </p>
              <div className="flex justify-between">
                <span className="text-surface-600">Basic Salary</span>
                <span className="font-semibold text-surface-900">
                  {formatCurrencyINR(payslip.basicSalary, { decimals: 2 })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-surface-600">Allowances</span>
                <span className="font-semibold text-surface-900">
                  {formatCurrencyINR(payslip.allowances, { decimals: 2 })}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-surface-100 font-bold">
                <span className="text-surface-900">Gross Salary</span>
                <span className="text-green-700">
                  {formatCurrencyINR(payslip.grossSalary, { decimals: 2 })}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-surface-200 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-surface-500">
                Deductions
              </p>
              <div className="flex justify-between">
                <span className="text-surface-600">Standard</span>
                <span className="font-semibold text-surface-900">
                  {formatCurrencyINR(payslip.deductions, { decimals: 2 })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-surface-600">LOP ({payslip.lopDays}d)</span>
                <span className="font-semibold text-red-600">
                  {formatCurrencyINR(payslip.lopDeduction, { decimals: 2 })}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-surface-100 font-bold">
                <span className="text-surface-900">Total Deductions</span>
                <span className="text-red-700">
                  {formatCurrencyINR(totalDeductions, { decimals: 2 })}
                </span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-brand-50 border border-brand-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-brand-700 uppercase">Net Payable</p>
              <p className="text-2xl font-bold text-brand-900">
                {formatCurrencyINR(payslip.netSalary, { decimals: 2 })}
              </p>
            </div>
            <Button onClick={() => onDownloadPdf(payslip)} className="w-full sm:w-auto">
              <Download size={16} className="mr-2" /> Download PDF
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
