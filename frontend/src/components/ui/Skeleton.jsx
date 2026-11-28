import React from 'react';
import { Card } from './Card';
import { cn } from '../../lib/utils';

export function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-xl bg-surface-200/80', className)}
      {...props}
    />
  );
}

export function TableSkeleton({ rows = 5, cols = 5, className }) {
  return (
    <Card
      aria-label="Loading table data"
      className={cn('border-transparent shadow-soft overflow-hidden bg-white', className)}
    >
      <div className="border-b border-surface-100 bg-surface-50 px-6 py-4 flex gap-6">
        {Array.from({ length: cols }).map((_, idx) => (
          <Skeleton key={idx} className="h-3.5 w-24 rounded" />
        ))}
      </div>
      <div className="divide-y divide-surface-100">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="px-6 py-4 flex items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <Skeleton className="w-9 h-9 rounded-full shrink-0" />
              <div className="space-y-1.5">
                <Skeleton className="h-3.5 w-32 rounded" />
                <Skeleton className="h-3 w-20 rounded" />
              </div>
            </div>
            {Array.from({ length: Math.max(1, cols - 1) }).map((__, cIdx) => (
              <Skeleton key={cIdx} className="h-3.5 w-20 rounded hidden sm:block" />
            ))}
          </div>
        ))}
      </div>
    </Card>
  );
}
