import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, MailCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { authService } from '../../services/authService';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { getDefaultHomeRoute } from '../../lib/routeUtils';

export function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const { user, isAuthenticated, refreshUser } = useAuth();
  const toast = useToast();

  const [verifyState, setVerifyState] = useState(token ? 'verifying' : 'idle');
  const [verifyError, setVerifyError] = useState(null);
  const [verifyErrorCode, setVerifyErrorCode] = useState(null);

  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [resendError, setResendError] = useState(null);
  const verifiedOnceRef = useRef(false);

  const dashboardPath = getDefaultHomeRoute(user?.role);

  useEffect(() => {
    if (!token || verifiedOnceRef.current) return;
    verifiedOnceRef.current = true;

    authService
      .verifyEmail(token)
      .then(async () => {
        if (localStorage.getItem('token')) {
          await refreshUser().catch(() => {});
        }
        setVerifyState('success');
        toast.success('Your email address has been verified.');
      })
      .catch((err) => {
        setVerifyState('error');
        setVerifyError(err.message || 'Verification failed.');
        setVerifyErrorCode(err.data?.code || null);
      });
  }, [token, refreshUser, toast]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleResend = async () => {
    setResending(true);
    setResendError(null);
    try {
      await authService.resendVerification();
      setCooldown(60);
      toast.success('Verification email sent! Check your inbox or server logs.');
    } catch (err) {
      const msg = err.message || 'Failed to resend verification email.';
      setResendError(msg);
      toast.error(msg);
    } finally {
      setResending(false);
    }
  };

  if (token) {
    if (verifyState === 'verifying') {
      return (
        <div className="text-center space-y-6 py-4 animate-in fade-in duration-300">
          <div className="flex justify-center">
            <div className="w-16 h-16 bg-brand-50 text-brand-600 rounded-full flex items-center justify-center">
              <Loader2 size={32} className="animate-spin" aria-hidden="true" />
            </div>
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-surface-900">Verifying email...</h1>
            <p className="text-sm text-surface-500">Please wait while we confirm your verification link.</p>
          </div>
        </div>
      );
    }

    if (verifyState === 'success') {
      return (
        <div className="text-center space-y-6 animate-in fade-in duration-300">
          <div className="flex justify-center">
            <div className="w-16 h-16 bg-green-50 text-green-600 rounded-full flex items-center justify-center">
              <CheckCircle2 size={32} className="stroke-[1.75]" aria-hidden="true" />
            </div>
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-surface-900">Email Verified</h1>
            <p className="text-sm text-surface-500 px-4">
              Your email has been verified. You now have full access to check-in and leave requests.
            </p>
          </div>
          <div className="space-y-3 pt-2">
            <Link to={isAuthenticated ? dashboardPath : '/login'} className="block">
              <Button className="w-full">
                {isAuthenticated ? 'Go to Dashboard' : 'Continue to Sign In'}
              </Button>
            </Link>
          </div>
        </div>
      );
    }

    const isExpired = verifyErrorCode === 'TOKEN_EXPIRED';
    return (
      <div className="text-center space-y-6 animate-in fade-in duration-300">
        <div className="flex justify-center">
          <div className="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center">
            <AlertCircle size={32} className="stroke-[1.75]" aria-hidden="true" />
          </div>
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-surface-900">
            {isExpired ? 'Verification Link Expired' : 'Invalid Verification Link'}
          </h1>
          <p className="text-sm text-surface-500 px-4">{verifyError}</p>
        </div>

        {resendError && (
          <div className="p-3 bg-red-50 border border-red-100 text-red-700 text-sm font-medium rounded-2xl">
            {resendError}
          </div>
        )}

        <div className="space-y-3 pt-2">
          {isAuthenticated && user && !user.isVerified && (
            <Button onClick={handleResend} disabled={resending || cooldown > 0} className="w-full">
              {resending
                ? 'Sending...'
                : cooldown > 0
                ? `Resend in ${cooldown}s`
                : 'Resend Verification Email'}
            </Button>
          )}
          <Link
            to={isAuthenticated ? dashboardPath : '/login'}
            className="inline-flex items-center gap-2 text-sm font-medium text-surface-500 hover:text-surface-900 transition-colors"
          >
            <ArrowLeft size={16} /> {isAuthenticated ? 'Back to Dashboard' : 'Back to Sign In'}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="text-center space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="flex justify-center">
        <div className="w-16 h-16 bg-brand-50 text-brand-600 rounded-full flex items-center justify-center">
          <MailCheck size={32} className="stroke-[1.5]" aria-hidden="true" />
        </div>
      </div>

      <div className="space-y-3">
        <h1 className="text-2xl font-bold tracking-tight text-surface-900">Check your email</h1>
        {user?.email ? (
          <p className="text-sm text-surface-500 px-4">
            We sent a verification link to{' '}
            <span className="font-medium text-surface-900">{user.email}</span>. Please check your
            inbox and open the link to verify your account.
          </p>
        ) : (
          <p className="text-sm text-surface-500 px-4">
            Please open the verification link sent to your email address, or sign in to request a
            new verification email.
          </p>
        )}
      </div>

      {resendError && (
        <div className="p-3 bg-red-50 border border-red-100 text-red-700 text-sm font-medium rounded-2xl">
          {resendError}
        </div>
      )}

      <div className="space-y-3 pt-2">
        {isAuthenticated && user && !user.isVerified && (
          <Button onClick={handleResend} disabled={resending || cooldown > 0} className="w-full">
            {resending
              ? 'Sending...'
              : cooldown > 0
              ? `Resend in ${cooldown}s`
              : 'Resend Verification Email'}
          </Button>
        )}
        <Link
          to={isAuthenticated ? dashboardPath : '/login'}
          className="inline-flex items-center gap-2 text-sm font-medium text-surface-500 hover:text-surface-900 transition-colors"
        >
          <ArrowLeft size={16} /> {isAuthenticated ? 'Back to Dashboard' : 'Back to Sign In'}
        </Link>
      </div>
    </div>
  );
}
