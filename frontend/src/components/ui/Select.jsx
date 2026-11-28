import React, { useId } from 'react';
import { ChevronDown } from 'lucide-react';
import { Label } from './Label';
import { cn } from '../../lib/utils';

const VARIANT_CLASSES = {
  default:
    'h-11 rounded-2xl border-surface-200 bg-white px-4 pr-9 text-sm text-surface-900',
  compact:
    'h-10 rounded-xl border-surface-200 bg-white px-3 pr-8 text-sm text-surface-800',
  pill:
    'h-9 rounded-full border-surface-200 bg-white pl-3.5 pr-8 text-sm font-medium text-surface-700',
};

export const Select = React.forwardRef(
  (
    {
      label,
      error,
      id,
      options = [],
      placeholder,
      variant = 'default',
      className,
      wrapperClassName,
      children,
      required,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const selectId = id || generatedId;
    const errorId = `${selectId}-error`;

    return (
      <div className={cn(label && 'space-y-1.5', wrapperClassName)}>
        {label && (
          <Label htmlFor={selectId}>
            {label} {required && <span className="text-red-500">*</span>}
          </Label>
        )}
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            required={required}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className={cn(
              'appearance-none w-full border transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-50',
              VARIANT_CLASSES[variant] || VARIANT_CLASSES.default,
              error && 'border-red-500 focus:ring-red-500',
              className
            )}
            {...props}
          >
            {placeholder && <option value="">{placeholder}</option>}
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
            {children}
          </select>
          <ChevronDown
            size={15}
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-surface-400"
          />
        </div>
        {error && (
          <p id={errorId} className="text-xs text-red-600 font-medium">
            {error}
          </p>
        )}
      </div>
    );
  }
);
Select.displayName = 'Select';
