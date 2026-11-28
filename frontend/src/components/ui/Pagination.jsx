import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';
import { cn } from '../../lib/utils';

export function Pagination({
  page = 1,
  totalPages = 1,
  total = 0,
  limit = 10,
  itemLabel = 'items',
  onPageChange,
  className,
}) {
  const safeTotalPages = Math.max(1, Number(totalPages) || 1);
  const safePage = Math.min(Math.max(1, Number(page) || 1), safeTotalPages);
  const safeTotal = Number(total) || 0;
  const startItem = safeTotal === 0 ? 0 : (safePage - 1) * limit + 1;
  const endItem = Math.min(safePage * limit, safeTotal);

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        'px-6 py-4 border-t border-surface-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-surface-500',
        className
      )}
    >
      <span>
        Showing {startItem}–{endItem} of {safeTotal} {itemLabel} (Page {safePage} of{' '}
        {safeTotalPages})
      </span>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={safePage <= 1}
          onClick={() => onPageChange?.(Math.max(1, safePage - 1))}
          aria-label="Previous page"
        >
          <ChevronLeft size={14} className="mr-1" aria-hidden="true" />
          Previous
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={safePage >= safeTotalPages}
          onClick={() => onPageChange?.(Math.min(safeTotalPages, safePage + 1))}
          aria-label="Next page"
        >
          Next
          <ChevronRight size={14} className="ml-1" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
