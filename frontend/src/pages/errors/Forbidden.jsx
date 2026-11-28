import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { getDefaultHomeRoute } from '../../lib/routeUtils';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';

export function Forbidden() {
  const { user, isAuthenticated } = useAuth();
  const homePath = isAuthenticated ? getDefaultHomeRoute(user?.role) : '/login';

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      <Card className="w-full max-w-md border-transparent shadow-soft-lg bg-white">
        <CardContent className="p-8 text-center space-y-5">
          <div className="mx-auto w-20 h-20 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
            <ShieldAlert size={38} className="stroke-[1.75]" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-red-100 text-red-700 text-xs font-bold tracking-wider uppercase">
              403 Forbidden
            </span>
            <h1 className="text-2xl font-bold text-surface-900">Access Restricted</h1>
            <p className="text-sm text-surface-500 leading-relaxed">
              Your account does not have permission to view that section. If you believe this is an error, please contact your HR administrator.
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
            <Link to={homePath} className="w-full sm:w-auto">
              <Button className="w-full gap-2">
                <ArrowLeft size={16} /> Back to Dashboard
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
