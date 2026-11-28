import React, { useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from './Input';
import { cn } from '../../lib/utils';

export function SearchInput({
  value,
  onChange,
  onDebouncedChange,
  delay = 300,
  placeholder = 'Search...',
  ariaLabel,
  id,
  className,
  inputClassName,
  disabled = false,
}) {
  const firstRenderRef = useRef(true);
  const latestCallbackRef = useRef(onDebouncedChange);

  useEffect(() => {
    latestCallbackRef.current = onDebouncedChange;
  }, [onDebouncedChange]);

  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return undefined;
    }
    if (!latestCallbackRef.current) return undefined;

    const timer = setTimeout(() => {
      latestCallbackRef.current?.(String(value || '').trim());
    }, delay);

    return () => clearTimeout(timer);
  }, [value, delay]);

  const handleClear = () => {
    onChange?.('');
    if (latestCallbackRef.current) {
      latestCallbackRef.current('');
    }
  };

  return (
    <div className={cn('relative w-full', className)}>
      <Search
        className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-400 pointer-events-none"
        size={15}
        aria-hidden="true"
      />
      <Input
        id={id}
        type="search"
        role="searchbox"
        aria-label={ariaLabel || placeholder}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.value)}
        className={cn(
          'pl-9 pr-8 h-9 text-sm rounded-full',
          '[&::-webkit-search-cancel-button]:hidden',
          inputClassName
        )}
      />
      {value && !disabled && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-surface-400 hover:text-surface-700 p-0.5 rounded-full focus:outline-none focus:ring-2 focus:ring-brand-500"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}
