import React, { useRef } from 'react';
import { cn } from '../../lib/utils';

export function Tabs({
  items = [],
  activeKey,
  onChange,
  variant = 'underline',
  ariaLabel = 'Tabs',
  className,
}) {
  const buttonRefs = useRef([]);

  const handleKeyDown = (e, index) => {
    if (!items.length) return;
    let nextIndex = null;
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % items.length;
    else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + items.length) % items.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = items.length - 1;

    if (nextIndex !== null) {
      e.preventDefault();
      const targetItem = items[nextIndex];
      onChange?.(targetItem.id);
      buttonRefs.current[nextIndex]?.focus();
    }
  };

  if (variant === 'segmented') {
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={cn('inline-flex rounded-xl bg-surface-100 p-1 shrink-0', className)}
      >
        {items.map((item, idx) => {
          const isActive = activeKey === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              ref={(el) => {
                buttonRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange?.(item.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 whitespace-nowrap',
                isActive
                  ? 'bg-white text-surface-900 shadow-sm'
                  : 'text-surface-600 hover:text-surface-900'
              )}
            >
              {Icon && <Icon size={14} aria-hidden="true" />}
              <span>{item.label}</span>
              {item.count !== undefined && item.count !== null && (
                <span className="text-[11px] opacity-80">({item.count})</span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  if (variant === 'pill') {
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={cn('flex flex-wrap gap-1.5', className)}
      >
        {items.map((item, idx) => {
          const isActive = activeKey === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              ref={(el) => {
                buttonRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange?.(item.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors border focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 whitespace-nowrap',
                isActive
                  ? 'bg-brand-600 text-white border-brand-600'
                  : 'bg-white text-surface-600 border-surface-200 hover:bg-surface-50'
              )}
            >
              {Icon && <Icon size={14} aria-hidden="true" />}
              <span>{item.label}</span>
              {item.count !== undefined && item.count !== null && (
                <span>({item.count})</span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'flex gap-2 overflow-x-auto border-b border-surface-200 pb-px hide-scrollbar',
        className
      )}
    >
      {items.map((item, idx) => {
        const isActive = activeKey === item.id;
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            ref={(el) => {
              buttonRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange?.(item.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
              isActive
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-surface-500 hover:text-surface-900'
            )}
          >
            {Icon && <Icon size={15} aria-hidden="true" />}
            <span>{item.label}</span>
            {item.dirty && (
              <span
                className="w-2 h-2 rounded-full bg-amber-500"
                title="Unsaved changes"
                aria-label="Unsaved changes"
              />
            )}
            {item.count > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[11px] bg-surface-100 text-surface-700">
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
