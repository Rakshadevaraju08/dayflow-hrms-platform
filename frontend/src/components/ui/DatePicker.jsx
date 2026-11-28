import React, { useId } from 'react';
import { Input } from './Input';
import { Label } from './Label';
import { cn } from '../../lib/utils';

const VARIANT_CLASSES = {
  default: '',
  compact: 'h-10 rounded-xl px-3',
  pill: 'h-9 rounded-full px-3.5 text-sm font-medium text-surface-700',
};

export const DatePicker = React.forwardRef(
  (
    {
      label,
      error,
      id,
      type = 'date',
      variant = 'default',
      className,
      wrapperClassName,
      required,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id || generatedId;
    const errorId = `${inputId}-error`;

    return (
      <div className={cn(label && 'space-y-1.5', wrapperClassName)}>
        {label && (
          <Label htmlFor={inputId}>
            {label} {required && <span className="text-red-500">*</span>}
          </Label>
        )}
        <Input
          ref={ref}
          id={inputId}
          type={type}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            VARIANT_CLASSES[variant],
            error && 'border-red-500 focus-visible:ring-red-500',
            className
          )}
          {...props}
        />
        {error && (
          <p id={errorId} className="text-xs text-red-600 font-medium">
            {error}
          </p>
        )}
      </div>
    );
  }
);
DatePicker.displayName = 'DatePicker';
