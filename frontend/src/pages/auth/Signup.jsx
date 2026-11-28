import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Check, X } from 'lucide-react';
import { Input } from '../../components/ui/Input';
import { PasswordInput } from '../../components/ui/PasswordInput';
import { Button } from '../../components/ui/Button';
import { Label } from '../../components/ui/Label';
import { cn } from '../../lib/utils';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { extractApiError } from '../../lib/errorUtils';
import { getDefaultHomeRoute } from '../../lib/routeUtils';

export function Signup() {
  const navigate = useNavigate();
  const { user, isAuthenticated, signup } = useAuth();
  const toast = useToast();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  if (isAuthenticated) {
    return <Navigate to={getDefaultHomeRoute(user?.role)} replace />;
  }

  const hasLength = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const nextErrors = {};
    if (!firstName.trim()) nextErrors.firstName = 'First name is required.';
    if (!lastName.trim()) nextErrors.lastName = 'Last name is required.';
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      nextErrors.email = 'Please enter a valid work email address.';
    }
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
      const newUser = await signup({
        name: `${firstName.trim()} ${lastName.trim()}`.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      toast.success('Account created successfully!');
      const target =
        newUser?.isVerified === false
          ? '/verify-email'
          : getDefaultHomeRoute(newUser?.role);
      navigate(target, { replace: true });
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to create account.');
      setError(parsed.message);
      if (parsed.fieldErrors) {
        const mapped = { ...parsed.fieldErrors };
        if (mapped.name && !mapped.firstName) {
          mapped.firstName = mapped.name;
        }
        setFieldErrors(mapped);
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
        <h1 className="text-2xl font-bold tracking-tight text-surface-900">Create account</h1>
        <p className="text-sm text-surface-500">Set up your Dayflow employee workspace</p>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="signup-firstName">First Name</Label>
              <Input
                id="signup-firstName"
                autoComplete="given-name"
                placeholder="Aarav"
                value={firstName}
                disabled={loading}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  if (fieldErrors.firstName) setFieldErrors((p) => ({ ...p, firstName: undefined }));
                }}
                aria-invalid={Boolean(fieldErrors.firstName)}
                className={fieldErrors.firstName ? 'border-red-500 focus-visible:ring-red-500' : ''}
                required
              />
              {fieldErrors.firstName && (
                <p className="text-xs text-red-600 font-medium">{fieldErrors.firstName}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="signup-lastName">Last Name</Label>
              <Input
                id="signup-lastName"
                autoComplete="family-name"
                placeholder="Sharma"
                value={lastName}
                disabled={loading}
                onChange={(e) => {
                  setLastName(e.target.value);
                  if (fieldErrors.lastName) setFieldErrors((p) => ({ ...p, lastName: undefined }));
                }}
                aria-invalid={Boolean(fieldErrors.lastName)}
                className={fieldErrors.lastName ? 'border-red-500 focus-visible:ring-red-500' : ''}
                required
              />
              {fieldErrors.lastName && (
                <p className="text-xs text-red-600 font-medium">{fieldErrors.lastName}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="signup-email">Email Address</Label>
            <Input
              id="signup-email"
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
              className={fieldErrors.email ? 'border-red-500 focus-visible:ring-red-500' : ''}
              required
            />
            {fieldErrors.email && (
              <p className="text-xs text-red-600 font-medium">{fieldErrors.email}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="signup-password">Password</Label>
            <PasswordInput
              id="signup-password"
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
            <Label htmlFor="signup-confirmPassword">Confirm Password</Label>
            <PasswordInput
              id="signup-confirmPassword"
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

        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Creating account...' : 'Create Account'}
        </Button>
      </form>

      <div className="text-center">
        <p className="text-sm text-surface-500">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-brand-600 hover:text-brand-800 transition-colors"
          >
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
