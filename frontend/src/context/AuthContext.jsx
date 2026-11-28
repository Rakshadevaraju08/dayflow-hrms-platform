import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthContext } from './authContextValue';
import { authService } from '../services/authService';
import { emitAppToast } from '../lib/errorUtils';

const parseTokenExpiryMs = (token) => {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded));
    return typeof payload?.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
};

const isTokenExpired = (token) => {
  const expMs = parseTokenExpiryMs(token);
  if (!expMs) return false;
  return Date.now() >= expMs;
};

const hasValidStoredToken = () => {
  const token = localStorage.getItem('token');
  if (!token) return false;
  if (isTokenExpired(token)) {
    localStorage.removeItem('token');
    return false;
  }
  return true;
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [tokenPresent, setTokenPresent] = useState(() => hasValidStoredToken());
  const [loading, setLoading] = useState(() => hasValidStoredToken());
  const [manualLogout, setManualLogout] = useState(false);
  const expiryTimerRef = useRef(null);

  const clearExpiryTimer = useCallback(() => {
    if (expiryTimerRef.current) {
      clearTimeout(expiryTimerRef.current);
      expiryTimerRef.current = null;
    }
  }, []);

  const clearManualLogout = useCallback(() => {
    setManualLogout(false);
  }, []);

  const logout = useCallback(
    ({ preserveRedirect = false } = {}) => {
      clearExpiryTimer();
      authService.logout();
      setTokenPresent(false);
      setUser(null);
      setManualLogout(!preserveRedirect);
    },
    [clearExpiryTimer]
  );

  const scheduleTokenExpiry = useCallback(
    (token) => {
      clearExpiryTimer();
      const expMs = parseTokenExpiryMs(token);
      if (!expMs) return;

      const remaining = expMs - Date.now();
      if (remaining <= 0) {
        logout({ preserveRedirect: true });
        emitAppToast('info', 'Your session has expired. Please sign in again.', 'Session Expired');
        return;
      }

      // Clamp to 32-bit signed max setTimeout (~24.8 days)
      const delay = Math.min(remaining, 2147483647);
      expiryTimerRef.current = setTimeout(() => {
        if (isTokenExpired(localStorage.getItem('token'))) {
          logout({ preserveRedirect: true });
          emitAppToast(
            'info',
            'Your session has expired. Please sign in again.',
            'Session Expired'
          );
        }
      }, delay);
    },
    [clearExpiryTimer, logout]
  );

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!token || isTokenExpired(token)) {
      logout({ preserveRedirect: true });
      return null;
    }
    const response = await authService.getMe();
    setUser(response.data);
    setTokenPresent(true);
    scheduleTokenExpiry(token);
    return response.data;
  }, [logout, scheduleTokenExpiry]);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('token');
    if (!token || isTokenExpired(token)) {
      localStorage.removeItem('token');
      return undefined;
    }

    authService
      .getMe()
      .then((res) => {
        if (active) {
          setUser(res.data);
          setTokenPresent(true);
          scheduleTokenExpiry(token);
        }
      })
      .catch(() => {
        if (active) {
          authService.logout();
          setTokenPresent(false);
          setUser(null);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      clearExpiryTimer();
    };
  }, [clearExpiryTimer, scheduleTokenExpiry]);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearExpiryTimer();
      setTokenPresent(false);
      setUser(null);
      setLoading(false);
      setManualLogout(false);
    };
    window.addEventListener('dayflow:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('dayflow:unauthorized', handleUnauthorized);
  }, [clearExpiryTimer]);

  const login = useCallback(
    async (credentials) => {
      const response = await authService.login(credentials);
      const { token, user: userData } = response.data;
      localStorage.setItem('token', token);
      setManualLogout(false);
      setTokenPresent(true);
      setUser(userData);
      scheduleTokenExpiry(token);
      return userData;
    },
    [scheduleTokenExpiry]
  );

  const signup = useCallback(
    async (userData) => {
      const response = await authService.signup(userData);
      const { token, user: newUser } = response.data;
      localStorage.setItem('token', token);
      setManualLogout(false);
      setTokenPresent(true);
      setUser(newUser);
      scheduleTokenExpiry(token);
      return newUser;
    },
    [scheduleTokenExpiry]
  );

  const value = useMemo(
    () => ({
      user,
      setUser,
      refreshUser,
      loading,
      login,
      signup,
      logout,
      manualLogout,
      clearManualLogout,
      isAuthenticated: Boolean(user && tokenPresent),
    }),
    [
      user,
      refreshUser,
      loading,
      login,
      signup,
      logout,
      manualLogout,
      clearManualLogout,
      tokenPresent,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
