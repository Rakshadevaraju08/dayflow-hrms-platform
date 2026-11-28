import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  Settings,
  User,
} from 'lucide-react';
import { NotificationsDropdown } from '../ui/NotificationsDropdown';
import { AvatarUpload } from '../common/AvatarUpload';
import { ConfirmationDialog } from '../common/ConfirmationDialog';
import { useAuth } from '../../hooks/useAuth';
import { getDefaultHomeRoute } from '../../lib/routeUtils';

export function Header({ onOpenSidebar, pageTitle = 'Dashboard', breadcrumbSection = 'Workspace' }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const menuRef = useRef(null);

  const fullName =
    `${user?.firstName || ''} ${user?.lastName || ''}`.trim() ||
    user?.name ||
    'User';
  const roleLabel = user?.role === 'HR' ? 'HR Admin' : 'Employee';
  const homePath = getDefaultHomeRoute(user?.role);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-surface-200 bg-white px-4 lg:px-8 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-surface-500 hover:text-surface-900 hover:bg-surface-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
        >
          <Menu size={22} />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 min-w-0">
          <Link
            to={homePath}
            className="hidden sm:inline text-xs font-semibold text-surface-400 hover:text-surface-700 transition-colors truncate"
          >
            {breadcrumbSection}
          </Link>
          <ChevronRight
            size={14}
            className="hidden sm:inline text-surface-300 shrink-0"
            aria-hidden="true"
          />
          <span className="text-sm sm:text-base font-semibold text-surface-900 truncate">
            {pageTitle}
          </span>
        </nav>
      </div>

      <div className="flex items-center gap-4 sm:gap-5">
        <NotificationsDropdown />

        <div className="relative pl-3 border-l border-surface-200" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="User account menu"
            className="flex items-center gap-2.5 group rounded-full py-1 px-1.5 hover:bg-surface-50 transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <div className="hidden sm:flex flex-col items-end">
              <span className="text-sm font-semibold text-surface-900 leading-tight max-w-[160px] truncate">
                {fullName}
              </span>
              <span className="text-[11px] font-medium text-surface-500 leading-tight">
                {roleLabel}
              </span>
            </div>
            <AvatarUpload
              src={user?.profilePicture}
              name={fullName}
              size="sm"
              editable={false}
            />
            <ChevronDown
              size={15}
              aria-hidden="true"
              className="text-surface-400 group-hover:text-surface-900 transition-colors hidden sm:block"
            />
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label="Account options"
              className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-soft-lg border border-surface-100 py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150"
            >
              <div className="px-4 py-2.5 border-b border-surface-100">
                <p className="text-sm font-semibold text-surface-900 truncate">{fullName}</p>
                <p className="text-xs text-surface-500 truncate">{user?.email}</p>
              </div>

              <Link
                to="/profile"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2 text-sm text-surface-700 hover:bg-surface-50 hover:text-surface-900"
              >
                <User size={15} aria-hidden="true" /> My Profile
              </Link>
              <Link
                to="/settings"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2 text-sm text-surface-700 hover:bg-surface-50 hover:text-surface-900"
              >
                <Settings size={15} aria-hidden="true" /> Settings
              </Link>

              <div className="my-1 border-t border-surface-100" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setLogoutConfirmOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-red-600 hover:bg-red-50 text-left"
              >
                <LogOut size={15} aria-hidden="true" /> Sign Out
              </button>
            </div>
          )}
        </div>
      </div>

      <ConfirmationDialog
        isOpen={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={() => {
          setLogoutConfirmOpen(false);
          navigate('/login', { replace: true, state: null });
          logout();
        }}
        title="Sign out of Dayflow?"
        message="You will be returned to the sign in screen."
        confirmText="Sign Out"
        cancelText="Stay Signed In"
        variant="danger"
      />
    </header>
  );
}
