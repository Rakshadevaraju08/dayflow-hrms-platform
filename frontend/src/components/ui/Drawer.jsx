import React, { useRef } from 'react';
import { cn } from '../../lib/utils';
import { useDialogA11y } from '../../hooks/useDialogA11y';

const DRAWER_SIZES = {
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
};

export function Drawer({
  isOpen,
  onClose,
  ariaLabel = 'Detail panel',
  ariaLabelledBy,
  side = 'right',
  size = '2xl',
  disableClose = false,
  className,
  children,
}) {
  const containerRef = useRef(null);

  useDialogA11y({ isOpen, onClose, containerRef, disableClose });

  if (!isOpen) return null;

  const isLeft = side === 'left';

  const handleBackdropMouseDown = (e) => {
    if (e.target === e.currentTarget && !disableClose) {
      onClose?.();
    }
  };

  return (
    <div
      onMouseDown={handleBackdropMouseDown}
      className={cn(
        'fixed inset-0 z-50 flex bg-surface-900/40 backdrop-blur-sm animate-in fade-in duration-200',
        isLeft ? 'justify-start' : 'justify-end'
      )}
    >
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabelledBy ? undefined : ariaLabel}
        aria-labelledby={ariaLabelledBy}
        tabIndex={-1}
        className={cn(
          'w-full bg-white h-full shadow-soft-lg flex flex-col overflow-hidden focus:outline-none',
          isLeft
            ? 'animate-in slide-in-from-left duration-300'
            : 'animate-in slide-in-from-right duration-300',
          DRAWER_SIZES[size] || DRAWER_SIZES['2xl'],
          className
        )}
      >
        {children}
      </div>
    </div>
  );
}
