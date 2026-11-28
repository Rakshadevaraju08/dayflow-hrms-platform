/**
 * Emit an app-level toast notification without creating circular imports.
 */
export const emitAppToast = (type, message, title) => {
  if (typeof window === 'undefined' || !message) return;
  window.dispatchEvent(
    new CustomEvent('dayflow:toast', {
      detail: { type, message, title },
    })
  );
};

/**
 * Emit a global unauthorized event so AuthContext clears state cleanly.
 */
export const emitUnauthorizedEvent = () => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('dayflow:unauthorized'));
};

/**
 * Normalize backend validation errors from either:
 * - express-validator array: [{ field, path, param, message, msg }]
 * - object map: { [field]: message }
 */
export const normalizeFieldErrors = (errors) => {
  if (!errors) return null;

  if (Array.isArray(errors)) {
    const map = {};
    errors.forEach((item) => {
      if (!item || typeof item !== 'object') return;
      const key = item.field || item.path || item.param;
      const msg = item.message || item.msg;
      if (key && msg && !map[key]) {
        map[key] = msg;
      }
    });
    return Object.keys(map).length > 0 ? map : null;
  }

  if (typeof errors === 'object') {
    const map = {};
    Object.entries(errors).forEach(([k, v]) => {
      if (typeof v === 'string' && v.trim()) {
        map[k] = v;
      }
    });
    return Object.keys(map).length > 0 ? map : null;
  }

  return null;
};

/**
 * Extract structured error details from apiClient / Axios error objects.
 */
export const extractApiError = (err, fallbackMessage = 'Something went wrong') => {
  const status = err?.status ?? err?.response?.status ?? null;
  const data = err?.data ?? err?.response?.data ?? null;
  const fieldErrors =
    err?.fieldErrors ?? normalizeFieldErrors(data?.errors) ?? null;
  const isNetworkError = Boolean(err?.isNetworkError) || (!status && err?.message?.includes('unreachable'));
  const message = data?.message || err?.message || fallbackMessage;
  return { status, message, fieldErrors, isNetworkError, data };
};
