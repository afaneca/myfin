import { ReceiptLong, WarningAmber } from '@mui/icons-material';
import { Stack, Tooltip, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import type { InvestAsset } from '../../services/invest/investServices.ts';
import { getMonthsShortName } from '../../utils/dateUtils.ts';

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
  const warning = [
    asset.valuation_warning &&
      t(`investments.holdings.${asset.valuation_warning}`),
    !!asset.mixed_transaction_count && t('investments.holdings.mixed'),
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
      {(date || isCashLike) && (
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
        </Stack>
      )}
    </Stack>
  );
}
