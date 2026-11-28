import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

const inrFormatters = new Map();

/**
 * Format a numeric amount in Indian Rupees (INR) using en-IN grouping.
 */
export function formatCurrencyINR(amount, { decimals = 0 } = {}) {
  const num = Number(amount || 0);
  const key = `${decimals}`;
  if (!inrFormatters.has(key)) {
    inrFormatters.set(
      key,
      new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })
    );
  }
  return inrFormatters.get(key).format(Number.isFinite(num) ? num : 0);
}
