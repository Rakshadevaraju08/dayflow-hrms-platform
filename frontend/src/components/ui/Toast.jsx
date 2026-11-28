import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { ToastContext } from '../../context/toastContextValue';
import { cn } from '../../lib/utils';

const TOAST_STYLES = {
  success: {
    container: 'bg-white border-green-200 text-surface-900',
    iconBg: 'bg-green-100 text-green-600',
    Icon: CheckCircle2,
  },
  error: {
    container: 'bg-white border-red-200 text-surface-900',
    iconBg: 'bg-red-100 text-red-600',
    Icon: AlertCircle,
  },
  info: {
    container: 'bg-white border-brand-200 text-surface-900',
    iconBg: 'bg-brand-100 text-brand-600',
    Icon: Info,
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (type, message, titleOrOptions = undefined) => {
      if (!message) return null;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const opts =
        typeof titleOrOptions === 'string'
          ? { title: titleOrOptions }
          : titleOrOptions || {};
      const duration = opts.duration ?? 5000;

      setToasts((prev) => [
        ...prev,
        { id, type, title: opts.title, message },
      ]);

      if (duration > 0) {
        const timer = setTimeout(() => dismiss(id), duration);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [dismiss]
  );

  useEffect(() => {
    const handleGlobalToast = (event) => {
      const { type = 'info', message, title } = event.detail || {};
      push(type, message, title);
    };
    window.addEventListener('dayflow:toast', handleGlobalToast);
    return () => window.removeEventListener('dayflow:toast', handleGlobalToast);
  }, [push]);

  const toast = useMemo(
    () => ({
      success: (message, titleOrOptions) => push('success', message, titleOrOptions),
      error: (message, titleOrOptions) => push('error', message, titleOrOptions),
      info: (message, titleOrOptions) => push('info', message, titleOrOptions),
      dismiss,
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed bottom-4 right-4 z-[100] flex flex-col gap-3 w-full max-w-sm pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((item) => {
          const style = TOAST_STYLES[item.type] || TOAST_STYLES.info;
          const IconComponent = style.Icon;
          return (
            <div
              key={item.id}
              role="status"
              className={cn(
                'pointer-events-auto flex items-start gap-3 p-4 rounded-2xl border shadow-soft-lg animate-in fade-in slide-in-from-bottom-2 duration-200',
                style.container
              )}
            >
              <div
                className={cn(
                  'w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5',
                  style.iconBg
                )}
              >
                <IconComponent size={16} aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                {item.title && (
                  <p className="text-sm font-bold text-surface-900">{item.title}</p>
                )}
                <p className="text-sm text-surface-600 break-words">{item.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="text-surface-400 hover:text-surface-700 transition-colors p-0.5 rounded focus:outline-none focus:ring-2 focus:ring-brand-500"
                aria-label="Close notification"
              >
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
