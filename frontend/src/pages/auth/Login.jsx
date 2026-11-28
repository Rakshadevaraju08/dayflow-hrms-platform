import React, { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Input } from '../../components/ui/Input';
import { PasswordInput } from '../../components/ui/PasswordInput';
import { Button } from '../../components/ui/Button';
import { Label } from '../../components/ui/Label';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { extractApiError } from '../../lib/errorUtils';
import {
  formatLocationPath,
  getDefaultHomeRoute,
  isSafeRedirectTarget,
} from '../../lib/routeUtils';

export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, login, manualLogout, clearManualLogout } = useAuth();
  const toast = useToast();

  useEffect(() => {
    if (manualLogout) {
      clearManualLogout();
    }
  }, [manualLogout, clearManualLogout]);

  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const fromLocation = location.state?.from;

  if (isAuthenticated) {
    const dest = isSafeRedirectTarget(fromLocation)
      ? formatLocationPath(fromLocation)
      : getDefaultHomeRoute(user?.role);
    return <Navigate to={dest} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const clientErrors = {};
    if (!email.trim()) {
      clientErrors.email = 'Email address is required.';
    }
    if (!password) {
      clientErrors.password = 'Password is required.';
    }
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setLoading(true);
    try {
      const loggedInUser = await login({ email: email.trim(), password });
      toast.success(`Welcome back, ${loggedInUser?.firstName || 'User'}!`);

      const target = isSafeRedirectTarget(fromLocation)
        ? formatLocationPath(fromLocation)
        : getDefaultHomeRoute(loggedInUser?.role);
      navigate(target, { replace: true });
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to sign in.');
      setError(parsed.message);
      if (parsed.fieldErrors) {
        setFieldErrors(parsed.fieldErrors);
      }
      if (!parsed.isNetworkError) {
        toast.error(parsed.message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-surface-900">Welcome back</h1>
        <p className="text-sm text-surface-500">Sign in to your Dayflow workspace</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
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
            <Label htmlFor="login-email">Email Address</Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="you@dayflow.in"
              value={email}
              disabled={loading}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
              className={fieldErrors.email ? 'border-red-500 focus-visible:ring-red-500' : ''}
              required
            />
            {fieldErrors.email && (
              <p id="login-email-error" className="text-xs text-red-600 font-medium">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="login-password">Password</Label>
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              disabled={loading}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
              className={fieldErrors.password ? 'border-red-500 focus-visible:ring-red-500' : ''}
              required
            />
            {fieldErrors.password && (
              <p id="login-password-error" className="text-xs text-red-600 font-medium">
                {fieldErrors.password}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end">
          <Link
            to="/forgot-password"
            className="text-sm font-medium text-brand-600 hover:text-brand-800 transition-colors"
          >
            Forgot password?
          </Link>
        </div>

        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Signing in...' : 'Sign In'}
        </Button>
      </form>

      <div className="text-center">
        <p className="text-sm text-surface-500">
          Don&apos;t have an account?{' '}
          <Link
            to="/signup"
            className="font-semibold text-brand-600 hover:text-brand-800 transition-colors"
          >
            Create account
          </Link>
        </p>
      </div>
    </div>
  );
}
