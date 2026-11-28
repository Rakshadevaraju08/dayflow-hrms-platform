import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '../../lib/utils';

export function Table({ className, wrapperClassName, maxHeightClass, children, ...props }) {
  return (
    <div
      className={cn(
        'w-full overflow-x-auto',
        maxHeightClass && `${maxHeightClass} overflow-y-auto`,
        wrapperClassName
      )}
    >
      <table
        className={cn('w-full text-sm text-left whitespace-nowrap', className)}
        {...props}
      >
        {children}
      </table>
    </div>
  );
}

export function TableHeader({ sticky = true, className, children, ...props }) {
  return (
    <thead
      className={cn(
        'text-xs font-semibold text-surface-500 uppercase bg-surface-50 border-b border-surface-100',
        sticky && 'sticky top-0 z-10',
        className
      )}
      {...props}
    >
      {children}
    </thead>
  );
}

export function TableBody({ className, children, ...props }) {
  return (
    <tbody className={cn('divide-y divide-surface-100', className)} {...props}>
      {children}
    </tbody>
  );
}

export function TableRow({ className, children, ...props }) {
  return (
    <tr
      className={cn('hover:bg-surface-50/50 transition-colors', className)}
      {...props}
    >
      {children}
    </tr>
  );
}

export function TableHead({
  sortable = false,
  sortDirection = false,
  onSort,
  align = 'left',
  className,
  children,
  ...props
}) {
  const ariaSort = sortable
    ? sortDirection === 'asc'
      ? 'ascending'
      : sortDirection === 'desc'
      ? 'descending'
      : 'none'
    : undefined;

  const alignClass =
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';

  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={cn('px-6 py-4 font-semibold tracking-wider', alignClass, className)}
      {...props}
    >
      {sortable && onSort ? (
        <button
          type="button"
          onClick={onSort}
          className={cn(
            'inline-flex items-center gap-1 font-semibold tracking-wider hover:text-surface-900 focus:outline-none focus-visible:underline',
            align === 'right' && 'flex-row-reverse'
          )}
        >
          <span>{children}</span>
          {sortDirection === 'asc' ? (
            <ArrowUp size={13} className="text-brand-600" aria-hidden="true" />
          ) : sortDirection === 'desc' ? (
            <ArrowDown size={13} className="text-brand-600" aria-hidden="true" />
          ) : (
            <ArrowUpDown size={13} className="opacity-60" aria-hidden="true" />
          )}
        </button>
      ) : (
        children
      )}
    </th>
  );
}

export function TableCell({ align = 'left', className, children, ...props }) {
  const alignClass =
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';

  return (
    <td className={cn('px-6 py-4', alignClass, className)} {...props}>
      {children}
    </td>
  );
}
