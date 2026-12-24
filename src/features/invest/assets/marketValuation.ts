import { getMonthsShortName } from '../../../utils/dateUtils.ts';

/** "23 Dec" from YYYY-MM-DD. */
export const formatMarketDate = (date: string | null | undefined) => {
  if (!date) return '';
  const [, month, day] = date.split('-');
  return `${Number(day)} ${getMonthsShortName(Number(month))}`;
};

/** "23 Dec" from unix seconds. */
export const formatMarketTimestamp = (timestamp: number | null | undefined) =>
  timestamp
    ? formatMarketDate(new Date(timestamp * 1000).toISOString().slice(0, 10))
    : '';

/** Units with up to 6 decimals, in the user's language. */
export const formatUnits = (units: number, language?: string) =>
  new Intl.NumberFormat(language, { maximumFractionDigits: 6 }).format(units);

/**
 * A price per unit, formatted like every other amount in the app. Prices below 1 (some crypto)
 * keep up to 6 decimals so they don't show as 0.00.
 */
export const formatMarketPrice = (
  price: number,
  formatCurrency: (value: number) => string,
  currency: string,
  language?: string,
) =>
  price >= 1
    ? formatCurrency(price)
    : new Intl.NumberFormat(language, {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 6,
      }).format(price);
