import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { getDefaultHomeRoute } from '../../lib/routeUtils';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';

export function NotFound() {
  const { user, isAuthenticated } = useAuth();
  const homePath = isAuthenticated ? getDefaultHomeRoute(user?.role) : '/login';

  return (
    <div className="min-h-screen bg-surface-50 flex items-center justify-center p-4">
      <Card className="w-full max-w-md border-transparent shadow-soft-lg bg-white">
        <CardContent className="p-8 sm:p-10 text-center space-y-5">
          <div className="mx-auto w-20 h-20 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center">
            <Compass size={40} className="stroke-[1.75]" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-brand-100 text-brand-700 text-xs font-bold tracking-wider uppercase">
              404 Not Found
            </span>
            <h1 className="text-2xl font-bold text-surface-900">Page not found</h1>
            <p className="text-sm text-surface-500 leading-relaxed">
              The page you&apos;re looking for doesn&apos;t exist or may have been moved.
            </p>
          </div>

          <div className="pt-2">
            <Link to={homePath} className="inline-block w-full sm:w-auto">
              <Button className="w-full gap-2">
                <ArrowLeft size={16} />
                {isAuthenticated ? 'Go to Dashboard' : 'Return to Sign In'}
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
