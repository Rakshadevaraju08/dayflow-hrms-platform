import React from 'react';
import { Card, CardContent } from './Card';
import { cn } from '../../lib/utils';

export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  iconClassName = 'bg-brand-50 text-brand-600',
  valueClassName,
  rightBadge,
  className,
  layout = 'stack',
}) {
  return (
    <Card
      className={cn(
        'border-transparent shadow-soft hover:shadow-soft-lg transition-shadow bg-white',
        className
      )}
    >
      <CardContent className="p-6">
        {layout === 'inline' ? (
          <>
            <div className="flex items-center gap-4 mb-3">
              {Icon && (
                <div
                  className={cn(
                    'w-12 h-12 rounded-2xl flex items-center justify-center shrink-0',
                    iconClassName
                  )}
                >
                  <Icon size={24} className="stroke-[1.5]" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0">
                <p className={cn('text-2xl font-bold text-surface-900', valueClassName)}>
                  {value}
                </p>
                <p className="text-sm font-semibold text-surface-700">{label}</p>
              </div>
            </div>
            {subtext && <p className="text-xs text-surface-500">{subtext}</p>}
          </>
        ) : (
          <>
            {(Icon || rightBadge) && (
              <div className="flex items-center justify-between gap-2 mb-3">
                {Icon ? (
                  <div
                    className={cn(
                      'w-12 h-12 rounded-2xl flex items-center justify-center shrink-0',
                      iconClassName
                    )}
                  >
                    <Icon size={24} className="stroke-[1.5]" aria-hidden="true" />
                  </div>
                ) : (
                  <span className="text-sm font-semibold text-surface-500">{label}</span>
                )}
                {rightBadge}
              </div>
            )}
            <p className={cn('text-3xl font-bold text-surface-900 mb-1', valueClassName)}>
              {value}
            </p>
            <div className="flex flex-col">
              {(Icon || !rightBadge) && (
                <span className="text-sm font-semibold text-surface-700">{label}</span>
              )}
              {subtext && <span className="text-xs text-surface-500 mt-0.5">{subtext}</span>}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
