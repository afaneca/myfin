import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  LinearProgress,
  Stack,
  TextField,
  Typography,
  useTheme,
} from '@mui/material';
import { Send, TrendingUp, Undo } from '@mui/icons-material';
import { DatePicker } from '@mui/x-date-pickers';
import dayjs, { Dayjs } from 'dayjs';
import { AxiosError } from 'axios';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useGetAccountAssetValue,
  useUpdateToAssetValue,
} from '../../../services/account/accountHooks.ts';
import { LinkedAssetValue } from '../../../services/auth/authServices.ts';
import {
  AlertSeverity,
  useSnackbar,
} from '../../../providers/SnackbarProvider.tsx';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import { useMarketChangesCategoryName } from './useMarketChangesCategoryName.ts';

type Props = {
  accountId: bigint;
  onClose: () => void;
};

const assetLabel = (asset: LinkedAssetValue) =>
  asset.ticker ? `${asset.name} (${asset.ticker})` : asset.name;

const Row = ({
  label,
  value,
  sub,
  warn,
  strong,
  color,
}: {
  label: string;
  value: string;
  sub?: string;
  warn?: boolean;
  strong?: boolean;
  color?: string;
}) => (
  <Stack
    direction="row"
    justifyContent="space-between"
    alignItems="baseline"
    gap={2}
    py={0.75}
  >
    <Stack minWidth={0}>
      <Typography fontWeight={strong ? 600 : 400}>{label}</Typography>
      {sub && (
        <Typography
          variant="caption"
          color={warn ? 'warning.main' : 'text.secondary'}
        >
          {sub}
        </Typography>
      )}
    </Stack>
    <Typography
      fontWeight={strong ? 600 : 500}
      fontSize={strong ? 20 : undefined}
      color={color}
      whiteSpace="nowrap"
    >
      {value}
    </Typography>
  </Stack>
);

/**
 * Confirms adding the difference between an account's balance and its assets' value as a
 * transaction. The API checks the difference again, so a stale one is refused, not added.
 */
const UpdateToAssetValueDialog = ({ accountId, onClose }: Props) => {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const snackbar = useSnackbar();
  const formatMoney = useFormatNumberAsCurrency().invoke;
  const categoryName = useMarketChangesCategoryName();
  const valueRequest = useGetAccountAssetValue(accountId);
  const updateRequest = useUpdateToAssetValue();
  const [date, setDate] = useState<Dayjs | null>(dayjs());
  const [description, setDescription] = useState(
    t('accounts.assetValue.defaultDescription'),
  );

  const data = valueRequest.data;
  const difference = data?.asset_value_difference ?? 0;
  const isGain = difference >= 0;
  const signed = (isGain ? '+' : '−') + formatMoney(Math.abs(difference));
  const monthLabel = (month: number | null, year: number | null, long = false) =>
    month == null || year == null
      ? '—'
      : new Date(year, month - 1, 1).toLocaleString(i18n.language, {
          month: long ? 'long' : 'short',
          year: 'numeric',
        });
  const outdated = data?.linked_assets.filter((asset) => asset.is_outdated);

  const submit = () => {
    if (!data || !date) return;
    updateRequest.mutate(
      {
        accountId,
        expected_difference: difference,
        date_timestamp: date.unix(),
        description: description.trim(),
      },
      {
        onSuccess: () => {
          snackbar.showSnackbar(
            t('common.taskSuccessfullyCompleted'),
            AlertSeverity.SUCCESS,
          );
          onClose();
        },
        onError: (error) => {
          // The balance or a value changed since the dialog opened: show the new difference
          if ((error as AxiosError)?.response?.status === 409) {
            snackbar.showSnackbar(
              t('accounts.assetValue.differenceChanged'),
              AlertSeverity.WARNING,
            );
            void valueRequest.refetch();
            return;
          }
          snackbar.showSnackbar(
            t('common.somethingWentWrongTryAgain'),
            AlertSeverity.ERROR,
          );
        },
      },
    );
  };

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={onClose}>
      <DialogTitle>
        {t('accounts.assetValue.confirmTitle', { account: data?.name ?? '' })}
      </DialogTitle>
      <DialogContent>
        {!data && <LinearProgress />}
        {valueRequest.isError && (
          <Alert severity="error">{t('common.somethingWentWrongTryAgain')}</Alert>
        )}
        {data && (
          <>
            {outdated?.map((asset) => (
              <Alert key={String(asset.asset_id)} severity="warning" sx={{ mb: 2 }}>
                {t('accounts.assetValue.outdatedValue', {
                  asset: asset.name,
                  month: monthLabel(asset.value_month, asset.value_year, true),
                })}
              </Alert>
            ))}
            <Row
              label={t('accounts.assetValue.accountBalance')}
              value={formatMoney(data.balance)}
            />
            {data.linked_assets.map((asset) => (
              <Row
                key={String(asset.asset_id)}
                label={assetLabel(asset)}
                sub={t('accounts.assetValue.valueFor', {
                  month: monthLabel(asset.value_month, asset.value_year),
                })}
                warn={asset.is_outdated}
                value={formatMoney(asset.value)}
              />
            ))}
            <Divider sx={{ my: 1 }} />
            {difference === 0 ? (
              <Alert severity="success" sx={{ mt: 1 }}>
                {t('accounts.assetValue.upToDate')}
              </Alert>
            ) : (
              <>
                <Row
                  label={t(
                    isGain
                      ? 'accounts.assetValue.wentUp'
                      : 'accounts.assetValue.wentDown',
                  )}
                  value={signed}
                  strong
                  color={
                    isGain
                      ? theme.palette.success.main
                      : theme.palette.error.main
                  }
                />
                <Stack direction={{ xs: 'column', sm: 'row' }} gap={2} mt={2}>
                  <Box flex={1}>
                    <DatePicker
                      label={t('common.date')}
                      value={date}
                      onChange={setDate}
                      format="DD/MM/YYYY"
                      slotProps={{
                        textField: {
                          fullWidth: true,
                          margin: 'dense',
                          required: true,
                        },
                      }}
                    />
                  </Box>
                  <Box flex={1.4}>
                    <TextField
                      margin="dense"
                      fullWidth
                      required
                      label={t('common.description')}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                    />
                  </Box>
                </Stack>
                <Stack direction="row" alignItems="center" gap={1} mt={1.5}>
                  <Typography variant="body2" color="text.secondary">
                    {t('transactions.category')}
                  </Typography>
                  <Chip
                    size="small"
                    variant="outlined"
                    icon={<TrendingUp />}
                    label={data.category?.name ?? categoryName}
                  />
                </Stack>
                <Typography variant="body2" color="text.secondary" mt={1}>
                  {t(
                    isGain
                      ? 'accounts.assetValue.noteGain'
                      : 'accounts.assetValue.noteLoss',
                    {
                      amount: formatMoney(Math.abs(difference)),
                      account: data.name,
                    },
                  )}
                </Typography>
              </>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ pr: 3, pb: 2 }}>
        <Button variant="outlined" startIcon={<Undo />} onClick={onClose}>
          {t(difference === 0 && data ? 'common.close' : 'common.cancel')}
        </Button>
        {data && difference !== 0 && (
          <Button
            variant="contained"
            startIcon={<Send />}
            onClick={submit}
            disabled={
              updateRequest.isPending ||
              valueRequest.isFetching ||
              !date?.isValid() ||
              !description.trim()
            }
          >
            {t('accounts.assetValue.addButton', { amount: signed })}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default UpdateToAssetValueDialog;
