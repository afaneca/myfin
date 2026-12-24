import {
  ReceiptLong,
  ShowChart,
  SyncProblem,
  WarningAmber,
} from '@mui/icons-material';
import { Stack, Tooltip, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import type { InvestAsset } from '../../services/invest/investServices.ts';
import { getMonthsShortName } from '../../utils/dateUtils.ts';
import {
  formatMarketDate,
  formatMarketTimestamp,
} from './assets/marketValuation.ts';

export default function ValuationStatus({
  asset,
  amount,
}: {
  asset: InvestAsset;
  amount: string;
}) {
  const { t } = useTranslation();
  const [year, month] = asset.last_valuation_month?.split('-') ?? [];
  const date = month ? `${getMonthsShortName(Number(month))} ${year}` : null;
  const isCashLike = asset.valuation_mode === 'cash';
  const isMarket = asset.valuation_mode === 'price' && !!asset.price_symbol;
  const priceProblem = !isMarket
    ? null
    : asset.price_status === 'not_found'
      ? t('investments.marketValuation.notFoundTooltip', {
          symbol: asset.price_symbol,
        })
      : asset.price_stale
        ? t('investments.marketValuation.staleTooltip', {
            date: formatMarketTimestamp(asset.price_synced_at),
          })
        : null;
  const marketTooltip = isMarket
    ? (priceProblem ??
      t('investments.marketValuation.listTooltip', {
        symbol: asset.price_symbol,
        date: formatMarketTimestamp(asset.price_synced_at),
      }))
    : '';
  const warning = [
    asset.valuation_warning &&
      t(`investments.holdings.${asset.valuation_warning}`),
    !!asset.mixed_transaction_count && t('investments.holdings.mixed'),
    isMarket &&
      asset.price_status === 'split' &&
      asset.price_split &&
      t('investments.marketValuation.splitWarning', {
        symbol: asset.price_symbol,
        ratio: `${asset.price_split.numerator}:${asset.price_split.denominator}`,
        date: formatMarketDate(asset.price_split.date),
      }),
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <Stack alignItems="flex-start">
      <Stack direction="row" alignItems="center" spacing={0.5}>
        <Typography variant="body1">{amount}</Typography>
        {warning && (
          <Tooltip title={warning}>
            <WarningAmber
              tabIndex={0}
              role="img"
              aria-label={warning}
              color="warning"
              sx={{ fontSize: 17 }}
            />
          </Tooltip>
        )}
      </Stack>
      {(date || isCashLike || isMarket) && (
        <Stack direction="row" alignItems="center" spacing={0.5}>
          {date && (
            <Tooltip title={t('investments.holdings.asOf', { month: date })}>
              <Typography
                component="time"
                dateTime={asset.last_valuation_month ?? undefined}
                variant="caption"
                color="text.secondary"
              >
                {date}
              </Typography>
            </Tooltip>
          )}
          {isCashLike && (
            <Tooltip title={t('investments.cashValuation.fromTransactions')}>
              <ReceiptLong
                tabIndex={0}
                role="img"
                aria-label={t('investments.cashValuation.fromTransactions')}
                sx={{ fontSize: 13, color: 'text.secondary' }}
              />
            </Tooltip>
          )}
          {isMarket && (
            <Tooltip title={marketTooltip}>
              {priceProblem ? (
                <SyncProblem
                  tabIndex={0}
                  role="img"
                  aria-label={marketTooltip}
                  color="warning"
                  sx={{ fontSize: 13 }}
                />
              ) : (
                <ShowChart
                  tabIndex={0}
                  role="img"
                  aria-label={marketTooltip}
                  sx={{ fontSize: 13, color: 'text.secondary' }}
                />
              )}
            </Tooltip>
          )}
        </Stack>
      )}
    </Stack>
  );
}
