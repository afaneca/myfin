import { PeriodReturnMetrics } from '../../services/invest/investServices.ts';

const DAYS_PER_YEAR = 365.25;

/**
 * The money-weighted (XIRR) return used as the main figure for a single asset.
 * Periods of a year or more show the yearly rate. Shorter periods show the return over the
 * period, because a yearly rate from a few months of data exaggerates small moves.
 */
export const getPersonalReturn = (metrics?: PeriodReturnMetrics) => {
  const annualized = metrics?.personal_return.annualized_percentage;
  if (annualized === null || annualized === undefined) return null;

  const days = metrics?.duration_days ?? 0;
  if (days >= 365) return { percentage: annualized, perYear: true };

  return {
    percentage: ((1 + annualized / 100) ** (days / DAYS_PER_YEAR) - 1) * 100,
    perYear: false,
  };
};
