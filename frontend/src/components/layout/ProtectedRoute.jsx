import React, { useEffect, useRef } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { emitAppToast } from '../../lib/errorUtils';
import { LoadingState } from '../common/LoadingState';

export function ProtectedRoute({ allowedRoles }) {
  const { user, loading, isAuthenticated, manualLogout } = useAuth();
  const location = useLocation();
  const lastDeniedPathRef = useRef(null);

  const isUnauthorizedRole = Boolean(
    !loading && isAuthenticated && allowedRoles && !allowedRoles.includes(user?.role)
  );

  useEffect(() => {
    if (isUnauthorizedRole && lastDeniedPathRef.current !== location.pathname) {
      lastDeniedPathRef.current = location.pathname;
      emitAppToast(
        'error',
        'You do not have permission to access that page.',
        'Access Denied'
      );
    }
  }, [isUnauthorizedRole, location.pathname]);

  if (loading) {
    return <LoadingState fullScreen message="Checking session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={manualLogout ? undefined : { from: location }} replace />;
  }

  if (isUnauthorizedRole) {
    return <Navigate to="/forbidden" state={{ from: location }} replace />;
  }

  return <Outlet />;
}
