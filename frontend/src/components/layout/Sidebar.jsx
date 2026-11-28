import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  User,
  CalendarCheck,
  Clock,
  CircleDollarSign,
  Users,
  Settings,
  LogOut,
  X,
  BarChart3,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useAuth } from '../../hooks/useAuth';
import { AvatarUpload } from '../common/AvatarUpload';
import { ConfirmationDialog } from '../common/ConfirmationDialog';

const EMPLOYEE_NAV = [
  { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { name: 'My Profile', path: '/profile', icon: User },
  { name: 'Attendance', path: '/attendance', icon: CalendarCheck },
  { name: 'Leave', path: '/leave', icon: Clock },
  { name: 'Salary', path: '/salary', icon: CircleDollarSign },
];

const ADMIN_NAV = [
  { name: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
  { name: 'Employees', path: '/admin/employees', icon: Users },
  { name: 'Attendance', path: '/admin/attendance', icon: CalendarCheck },
  { name: 'Leave Requests', path: '/leave-requests', icon: Clock },
  { name: 'Payroll', path: '/payroll', icon: CircleDollarSign },
  { name: 'Reports', path: '/admin/reports', icon: BarChart3 },
];

export function Sidebar({ onClose, className }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  const userRole = user?.role || 'EMPLOYEE';
  const navItems = userRole === 'HR' ? ADMIN_NAV : EMPLOYEE_NAV;
  const fullName =
    `${user?.firstName || ''} ${user?.lastName || ''}`.trim() ||
    user?.name ||
    'User';
  const roleLabel = userRole === 'HR' ? 'HR Administrator' : 'Employee';

  const handleConfirmLogout = () => {
    setLogoutConfirmOpen(false);
    logout();
    onClose?.();
    navigate('/login', { replace: true, state: null });
  };

  return (
    <aside
      aria-label="Primary Sidebar"
      className={cn(
        'flex flex-col h-full bg-white border-r border-surface-200 w-[260px]',
        className
      )}
    >
      {/* Brand Header */}
      <div className="flex items-center justify-between px-6 py-5 border-b border-surface-100">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-6 h-6 bg-brand-600 rounded-[6px] flex items-center justify-center text-white text-xs font-bold">
              D
            </div>
            <span className="text-xl font-bold tracking-tight text-surface-900">
              Dayflow
            </span>
          </div>
          <p className="text-[11px] text-surface-500 font-medium tracking-wide">
            Every workday, perfectly aligned.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-surface-400 hover:text-surface-700 hover:bg-surface-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
        >
          <X size={20} />
        </button>
      </div>

      {/* Signed-in User Summary */}
      <div className="px-5 py-4 border-b border-surface-100 flex items-center gap-3 bg-surface-50/40">
        <AvatarUpload
          src={user?.profilePicture}
          name={fullName}
          size="sm"
          editable={false}
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-surface-900 truncate">{fullName}</p>
          <p className="text-[11px] font-medium text-brand-700 truncate">{roleLabel}</p>
        </div>
      </div>

      {/* Navigation */}
      <nav aria-label="Main navigation" className="flex-1 px-4 py-5 space-y-1 overflow-y-auto">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={onClose}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 px-3.5 py-2.5 rounded-full text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                isActive
                  ? 'bg-brand-50 text-brand-700 font-semibold'
                  : 'text-surface-600 hover:bg-surface-50 hover:text-surface-900'
              )
            }
          >
            <item.icon size={18} className="stroke-[1.75] shrink-0" aria-hidden="true" />
            <span>{item.name}</span>
          </NavLink>
        ))}
      </nav>

      {/* Footer Nav */}
      <div className="p-4 border-t border-surface-100 space-y-1">
        <NavLink
          to="/settings"
          onClick={onClose}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 px-3.5 py-2.5 rounded-full text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
              isActive
                ? 'bg-brand-50 text-brand-700 font-semibold'
                : 'text-surface-600 hover:bg-surface-50 hover:text-surface-900'
            )
          }
        >
          <Settings size={18} className="stroke-[1.75] shrink-0" aria-hidden="true" />
          <span>Settings</span>
        </NavLink>
        <button
          type="button"
          onClick={() => setLogoutConfirmOpen(true)}
          className="flex w-full items-center gap-3 px-3.5 py-2.5 rounded-full text-sm font-medium text-surface-600 hover:bg-red-50 hover:text-red-600 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
        >
          <LogOut size={18} className="stroke-[1.75] shrink-0" aria-hidden="true" />
          <span>Logout</span>
        </button>
      </div>

      <ConfirmationDialog
        isOpen={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={handleConfirmLogout}
        title="Sign out of Dayflow?"
        message="You will be returned to the sign in screen."
        confirmText="Sign Out"
        cancelText="Stay Signed In"
        variant="danger"
      />
    </aside>
  );
}
