import React from 'react';
import { Badge } from './Badge';
import { cn } from '../../lib/utils';

const STATUS_CONFIG = {
  PRESENT: { variant: 'success', label: 'Present' },
  ABSENT: { variant: 'danger', label: 'Absent' },
  HALF_DAY: { variant: 'warning', label: 'Half-day' },
  LEAVE: { variant: 'primary', label: 'Leave' },
  HOLIDAY: {
    variant: 'default',
    label: 'Holiday',
    className: 'bg-purple-100 text-purple-700 hover:bg-purple-200',
  },
  WEEKEND: { variant: 'default', label: 'Weekend' },
  LATE: { variant: 'warning', label: 'Late' },
  PENDING: { variant: 'warning', label: 'Pending' },
  APPROVED: { variant: 'success', label: 'Approved' },
  REJECTED: { variant: 'danger', label: 'Rejected' },
  CANCELLED: { variant: 'default', label: 'Cancelled' },
  DRAFT: { variant: 'warning', label: 'Draft' },
  FINALIZED: { variant: 'primary', label: 'Finalized' },
  PAID: { variant: 'success', label: 'Paid' },
  NOT_GENERATED: { variant: 'default', label: 'Not Generated' },
  ACTIVE: { variant: 'success', label: 'Active' },
  INACTIVE: { variant: 'danger', label: 'Inactive' },
};

export function StatusBadge({ status, label, className }) {
  const key = String(status || '').trim().toUpperCase();
  const meta = STATUS_CONFIG[key] || {
    variant: 'default',
    label: status || 'Unknown',
  };

  return (
    <Badge variant={meta.variant} className={cn(meta.className, className)}>
      {label || meta.label}
    </Badge>
  );
}
