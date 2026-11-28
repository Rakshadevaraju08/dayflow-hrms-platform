import React, { useId, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useDialogA11y } from '../../hooks/useDialogA11y';

const MODAL_SIZES = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-2xl',
};

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  icon,
  size = 'md',
  disableClose = false,
  closeLabel = 'Close modal',
  headerClassName,
  className,
  children,
}) {
  const containerRef = useRef(null);
  const titleId = useId();
  const descId = useId();

  useDialogA11y({ isOpen, onClose, containerRef, disableClose });

  if (!isOpen) return null;

  const handleBackdropMouseDown = (e) => {
    if (e.target === e.currentTarget && !disableClose) {
      onClose?.();
    }
  };

  return (
    <div
      onMouseDown={handleBackdropMouseDown}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-surface-900/40 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          'bg-white rounded-2xl shadow-soft-lg w-full max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 focus:outline-none',
          MODAL_SIZES[size] || MODAL_SIZES.md,
          className
        )}
      >
        {(title || onClose) && (
          <div
            className={cn(
              'flex items-start justify-between gap-3 p-6 border-b border-surface-100 shrink-0',
              headerClassName
            )}
          >
            <div className="flex items-start gap-3 min-w-0">
              {icon && <div className="shrink-0 mt-0.5">{icon}</div>}
              <div className="min-w-0">
                {title && (
                  <h2 id={titleId} className="text-xl font-bold text-surface-900">
                    {title}
                  </h2>
                )}
                {description && (
                  <p id={descId} className="text-xs sm:text-sm text-surface-500 mt-0.5">
                    {description}
                  </p>
                )}
              </div>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={() => !disableClose && onClose()}
                disabled={disableClose}
                aria-label={closeLabel}
                className="p-1 rounded-lg text-surface-400 hover:text-surface-700 hover:bg-surface-100 transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-40"
              >
                <X size={20} />
              </button>
            )}
          </div>
        )}

        <div className="overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}
