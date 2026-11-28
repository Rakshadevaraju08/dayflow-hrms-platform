import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, X } from 'lucide-react';
import { PasswordInput } from '../../components/ui/PasswordInput';
import { Button } from '../../components/ui/Button';
import { Label } from '../../components/ui/Label';
import { cn } from '../../lib/utils';
import { authService } from '../../services/authService';
import { useToast } from '../../hooks/useToast';
import { extractApiError } from '../../lib/errorUtils';

export function ResetPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const toast = useToast();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const hasLength = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    if (!token) {
      setError('Reset token is missing from the URL. Please request a new reset link.');
      return;
    }

    const nextErrors = {};
    if (!hasLength || !hasLetter || !hasNumber) {
      nextErrors.password =
        'Password must be at least 8 characters and include a letter and a number.';
    }
    if (password !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setLoading(true);
    try {
      await authService.resetPassword({ token, password });
      setSuccess(true);
      toast.success('Password updated! Redirecting to sign in...');
      setTimeout(() => navigate('/login'), 1500);
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to reset password.');
      setError(parsed.message);
      if (parsed.fieldErrors) setFieldErrors(parsed.fieldErrors);
      if (!parsed.isNetworkError) toast.error(parsed.message);
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="text-center space-y-4 animate-in fade-in duration-300">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-50 text-green-600 mb-2">
          <Check size={32} className="stroke-[2]" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-surface-900">Password Reset</h1>
        <p className="text-sm text-surface-500">
          Your password has been successfully updated. Redirecting to login...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-surface-900">Reset Password</h1>
        <p className="text-sm text-surface-500">Create a new secure password for your account</p>
      </div>

      {!token && (
        <div className="p-3 bg-amber-50 text-amber-800 text-sm font-medium rounded-xl border border-amber-200">
          Missing reset token. Please use the link from your email or request a new one on the{' '}
          <Link to="/forgot-password" className="underline font-semibold">
            forgot password
          </Link>{' '}
          page.
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        {error && (
          <div
            role="alert"
            className="p-3 bg-red-50 text-red-700 text-sm font-medium rounded-xl border border-red-100"
          >
            {error}
          </div>
        )}

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="reset-password">New Password</Label>
            <PasswordInput
              id="reset-password"
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              value={password}
              disabled={loading}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              className={fieldErrors.password ? 'border-red-500 focus-visible:ring-red-500' : ''}
              required
            />
            {fieldErrors.password && (
              <p className="text-xs text-red-600 font-medium">{fieldErrors.password}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reset-confirmPassword">Confirm New Password</Label>
            <PasswordInput
              id="reset-confirmPassword"
              autoComplete="new-password"
              placeholder="Re-enter password"
              value={confirmPassword}
              disabled={loading}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword)
                  setFieldErrors((p) => ({ ...p, confirmPassword: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              className={
                fieldErrors.confirmPassword ? 'border-red-500 focus-visible:ring-red-500' : ''
              }
              required
            />
            {fieldErrors.confirmPassword && (
              <p className="text-xs text-red-600 font-medium">{fieldErrors.confirmPassword}</p>
            )}
          </div>

          {password.length > 0 && (
            <div className="space-y-2 p-4 bg-surface-50 rounded-2xl border border-surface-100">
              <p className="text-xs font-semibold text-surface-600 uppercase tracking-wider">
                Password Requirements
              </p>
              <ul className="space-y-1.5 text-sm">
                <li
                  className={cn(
                    'flex items-center gap-2',
                    hasLength ? 'text-green-600' : 'text-surface-500'
                  )}
                >
                  {hasLength ? <Check size={14} /> : <X size={14} />} At least 8 characters
                </li>
                <li
                  className={cn(
                    'flex items-center gap-2',
                    hasLetter ? 'text-green-600' : 'text-surface-500'
                  )}
                >
                  {hasLetter ? <Check size={14} /> : <X size={14} />} Contains a letter
                </li>
                <li
                  className={cn(
                    'flex items-center gap-2',
                    hasNumber ? 'text-green-600' : 'text-surface-500'
                  )}
                >
                  {hasNumber ? <Check size={14} /> : <X size={14} />} Contains a number
                </li>
              </ul>
            </div>
          )}
        </div>

        <Button type="submit" className="w-full" disabled={loading || !token}>
          {loading ? 'Resetting...' : 'Reset Password'}
        </Button>
      </form>

      <div className="text-center">
        <Link
          to="/login"
          className="inline-flex items-center gap-2 text-sm font-medium text-surface-500 hover:text-surface-900 transition-colors"
        >
          <ArrowLeft size={16} /> Back to Sign In
        </Link>
      </div>
    </div>
  );
}
