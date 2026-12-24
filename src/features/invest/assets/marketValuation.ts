import { getMonthsShortName } from '../../../utils/dateUtils.ts';

/** "23 Dec" from YYYY-MM-DD. */
export const formatMarketDate = (date: string | null | undefined) => {
  if (!date) return '';
  const [, month, day] = date.split('-');
  return `${Number(day)} ${getMonthsShortName(Number(month))}`;
};

/** "23 Dec" from unix seconds. */
export const formatMarketTimestamp = (timestamp: number | null | undefined) =>
  timestamp ? formatMarketDate(new Date(timestamp * 1000).toISOString()) : '';

/** Units with up to 6 decimals, in the user's language. */
export const formatUnits = (units: number, language?: string) =>
  new Intl.NumberFormat(language, { maximumFractionDigits: 6 }).format(units);

/** A price per unit, with the decimals it needs (crypto can be tiny). */
export const formatMarketPrice = (
  price: number,
  currency: string,
  language?: string,
) =>
  new Intl.NumberFormat(language, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: price < 1 ? 6 : 2,
  }).format(price);
