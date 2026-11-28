import {
  Bell,
  Check,
  Clock,
  IndianRupee,
  Megaphone,
  ShieldCheck,
  UserPlus,
  XCircle,
} from 'lucide-react';

export const formatRelativeTime = (dateInput) => {
  if (!dateInput) return '';
  const diffMs = Math.max(0, Date.now() - new Date(dateInput).getTime());
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateInput).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
};

export const getNotificationMeta = (type = '') => {
  const upper = String(type).toUpperCase();
  if (upper === 'LEAVE_APPROVED') {
    return { Icon: Check, iconClass: 'text-green-600', bgClass: 'bg-green-100' };
  }
  if (upper === 'LEAVE_REJECTED' || upper === 'LEAVE_CANCELLED') {
    return { Icon: XCircle, iconClass: 'text-red-600', bgClass: 'bg-red-100' };
  }
  if (upper === 'LEAVE_REQUEST') {
    return { Icon: Clock, iconClass: 'text-amber-600', bgClass: 'bg-amber-100' };
  }
  if (upper.startsWith('ATTENDANCE_')) {
    return { Icon: Clock, iconClass: 'text-brand-600', bgClass: 'bg-brand-100' };
  }
  if (upper.startsWith('PAYSLIP_') || upper.startsWith('PAYROLL_')) {
    return { Icon: IndianRupee, iconClass: 'text-green-700', bgClass: 'bg-green-100' };
  }
  if (upper === 'COMPANY_ANNOUNCEMENT' || upper === 'ANNOUNCEMENT') {
    return { Icon: Megaphone, iconClass: 'text-purple-600', bgClass: 'bg-purple-100' };
  }
  if (upper === 'PASSWORD_CHANGED') {
    return { Icon: ShieldCheck, iconClass: 'text-surface-700', bgClass: 'bg-surface-200' };
  }
  if (upper === 'WELCOME') {
    return { Icon: UserPlus, iconClass: 'text-brand-600', bgClass: 'bg-brand-100' };
  }
  return { Icon: Bell, iconClass: 'text-surface-600', bgClass: 'bg-surface-100' };
};
