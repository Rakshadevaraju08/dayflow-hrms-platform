import axios from 'axios';
import {
  emitAppToast,
  emitUnauthorizedEvent,
  normalizeFieldErrors,
} from '../lib/errorUtils';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const apiClient = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let isHandlingUnauthorized = false;
let lastForbiddenToastAt = 0;
let lastNetworkToastAt = 0;

const AUTH_CREDENTIAL_ENDPOINTS = [
  '/auth/login',
  '/auth/signup',
  '/auth/change-password',
];

const isCredentialCheckRequest = (url = '') =>
  AUTH_CREDENTIAL_ENDPOINTS.some((endpoint) => url.includes(endpoint));

// Attach Bearer JWT on every request and let browser set FormData boundaries
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status ?? null;
    const responseData = error.response?.data ?? null;
    const requestUrl = error.config?.url || '';
    const isNetworkError = !error.response;
    const isTimeout = error.code === 'ECONNABORTED';

    // 401: Clear token and emit single logout transition (skip credential errors like wrong password)
    if (status === 401 && !isCredentialCheckRequest(requestUrl)) {
      const hadToken = Boolean(localStorage.getItem('token'));
      localStorage.removeItem('token');

      if (!isHandlingUnauthorized) {
        isHandlingUnauthorized = true;
        emitUnauthorizedEvent();
        if (hadToken) {
          emitAppToast(
            'info',
            'Your session has expired. Please sign in again.',
            'Session Ended'
          );
        }
        setTimeout(() => {
          isHandlingUnauthorized = false;
        }, 1500);
      }
    }

    const fieldErrors = normalizeFieldErrors(responseData?.errors);

    let errorMessage;
    if (isNetworkError) {
      errorMessage = isTimeout
        ? 'Request timed out (15s). Server unreachable or busy.'
        : 'Server unreachable. Please verify your connection and try again.';

      const now = Date.now();
      if (!error.config?.skipNetworkToast && now - lastNetworkToastAt > 4000) {
        lastNetworkToastAt = now;
        emitAppToast('error', errorMessage, 'Connection Issue');
      }
    } else {
      errorMessage =
        responseData?.message || error.message || 'An unexpected error occurred';

      if (status === 403 && !error.config?.skipForbiddenToast) {
        const now = Date.now();
        if (now - lastForbiddenToastAt > 1500) {
          lastForbiddenToastAt = now;
          emitAppToast(
            'error',
            errorMessage || 'You do not have permission to perform this action.',
            'Permission Denied'
          );
        }
      }
    }

    const apiError = new Error(errorMessage);
    apiError.status = status;
    apiError.data = responseData;
    apiError.fieldErrors = fieldErrors;
    apiError.isNetworkError = isNetworkError;

    return Promise.reject(apiError);
  }
);
