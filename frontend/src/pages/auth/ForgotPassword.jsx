import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Label } from '../../components/ui/Label';
import { authService } from '../../services/authService';
import { useToast } from '../../hooks/useToast';
import { extractApiError } from '../../lib/errorUtils';

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const toast = useToast();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    if (!email.trim()) {
      setFieldErrors({ email: 'Please enter your email address.' });
      return;
    }

    setLoading(true);
    try {
      await authService.forgotPassword(email.trim());
      setSubmitted(true);
      toast.success('If an account exists, reset instructions have been sent.');
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to send reset link.');
      setError(parsed.message);
      if (parsed.fieldErrors) setFieldErrors(parsed.fieldErrors);
      if (!parsed.isNetworkError) toast.error(parsed.message);
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="text-center space-y-6 animate-in fade-in zoom-in-95 duration-300">
        <div className="flex justify-center">
          <div className="w-16 h-16 bg-green-50 text-green-600 rounded-full flex items-center justify-center">
            <KeyRound size={32} className="stroke-[1.5]" aria-hidden="true" />
          </div>
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-surface-900">Check your email</h1>
          <p className="text-sm text-surface-500 px-4">
            If an account exists for <span className="font-medium text-surface-900">{email}</span>, we
            have sent password reset instructions.
          </p>
        </div>
        <div className="pt-4">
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

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-surface-900">Forgot Password</h1>
        <p className="text-sm text-surface-500">Enter your email and we&apos;ll send a reset link</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        {error && (
          <div
            role="alert"
            className="p-3 bg-red-50 text-red-700 text-sm font-medium rounded-xl border border-red-100"
          >
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="forgot-email">Email Address</Label>
          <Input
            id="forgot-email"
            type="email"
            autoComplete="email"
            placeholder="you@dayflow.in"
            value={email}
            disabled={loading}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors({});
            }}
            aria-invalid={Boolean(fieldErrors.email)}
            className={fieldErrors.email ? 'border-red-500 focus-visible:ring-red-500' : ''}
            required
          />
          {fieldErrors.email && (
            <p className="text-xs text-red-600 font-medium">{fieldErrors.email}</p>
          )}
        </div>

        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Sending link...' : 'Send Reset Link'}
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
