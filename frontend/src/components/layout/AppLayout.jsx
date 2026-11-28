import React, { useEffect, useState } from 'react';
import { Outlet, useLocation, Link } from 'react-router-dom';
import { MailWarning, X } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { cn } from '../../lib/utils';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { authService } from '../../services/authService';
import { getRouteMeta } from '../../lib/routeUtils';

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const location = useLocation();
  const { user } = useAuth();
  const toast = useToast();

  const routeMeta = getRouteMeta(location.pathname);

  useEffect(() => {
    document.title = `${routeMeta.title} | Dayflow – HRMS`;
  }, [routeMeta.title]);

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleResend = async () => {
    setResending(true);
    try {
      await authService.resendVerification();
      toast.success('Verification email sent. Check your inbox (or server console locally).');
      setCooldown(60);
    } catch (err) {
      toast.error(err.message || 'Failed to resend verification email.');
    } finally {
      setResending(false);
    }
  };

  const showVerifyBanner = user && user.isVerified === false && !bannerDismissed;

  return (
    <div className="flex h-screen overflow-hidden bg-surface-50 font-sans text-surface-900">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-surface-900/40 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar - Mobile drawer & Desktop fixed */}
      <div
        role={sidebarOpen ? 'dialog' : undefined}
        aria-modal={sidebarOpen ? 'true' : undefined}
        aria-label={sidebarOpen ? 'Navigation menu' : undefined}
        className={cn(
          'fixed inset-y-0 left-0 z-50 transform transition-transform duration-300 lg:static lg:translate-x-0 shadow-soft lg:shadow-none',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <Sidebar onClose={() => setSidebarOpen(false)} />
      </div>

      {/* Main Layout Area */}
      <div className="flex flex-1 flex-col overflow-hidden min-w-0">
        <Header
          onOpenSidebar={() => setSidebarOpen(true)}
          pageTitle={routeMeta.title}
          breadcrumbSection={routeMeta.section}
        />

        {showVerifyBanner && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-sm text-amber-900">
            <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <MailWarning size={18} className="text-amber-600 shrink-0" aria-hidden="true" />
                <span>
                  Please verify your email address (
                  <span className="font-semibold">{user.email}</span>) to enable check-in and leave
                  requests.
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending || cooldown > 0}
                  className="font-semibold text-amber-800 hover:text-amber-950 underline disabled:opacity-50"
                >
                  {resending
                    ? 'Sending...'
                    : cooldown > 0
                    ? `Resend in ${cooldown}s`
                    : 'Resend verification email'}
                </button>
                <Link
                  to="/verify-email"
                  className="font-semibold text-brand-700 hover:text-brand-900"
                >
                  Open page
                </Link>
                <button
                  type="button"
                  onClick={() => setBannerDismissed(true)}
                  className="text-amber-600 hover:text-amber-900 p-1 rounded-lg"
                  aria-label="Dismiss verification notice"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
