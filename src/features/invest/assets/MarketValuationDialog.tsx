import { ShowChart, Undo } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertSeverity,
  useSnackbar,
} from '../../../providers/SnackbarProvider.tsx';
import {
  useApplyMarketValuation,
  useGetMarketValuationPreview,
} from '../../../services/invest/investHooks.ts';
import type { MarketValuationMonth } from '../../../services/invest/investServices.ts';
import {
  getMonthsFullName,
  getMonthsShortName,
} from '../../../utils/dateUtils.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import { getValuationSourceLabel } from './cashValuation.ts';
import {
  formatMarketDate,
  formatMarketPrice,
  formatUnits,
} from './marketValuation.ts';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  assetId: bigint;
  assetName: string;
};

const ResultChip = ({ result }: { result: MarketValuationMonth['result'] }) => {
  const { t } = useTranslation();
  if (result === 'add')
    return (
      <Chip
        size="small"
        color="success"
        label={t('investments.cashValuation.resultAdd')}
      />
    );
  if (result === 'replace')
    return (
      <Chip
        size="small"
        color="primary"
        label={t('investments.cashValuation.resultReplace')}
      />
    );
  if (result === 'missing')
    return (
      <Chip
        size="small"
        color="warning"
        variant="outlined"
        label={t('investments.marketValuation.resultMissing')}
      />
    );
  return (
    <Chip
      size="small"
      variant="outlined"
      label={t('investments.cashValuation.resultKeep')}
    />
  );
};

/** "Fill past months" for an asset valued from market prices. */
const MarketValuationDialog = ({
  isOpen,
  onClose,
  assetId,
  assetName,
}: Props) => {
  const { t, i18n } = useTranslation();
  const snackbar = useSnackbar();
  const formatCurrency = useFormatNumberAsCurrency();
  const [replaceTyped, setReplaceTyped] = useState(false);
  const theme = useTheme();
  const isSmall = useMediaQuery(theme.breakpoints.down('sm'));

  const {
    data: preview,
    isLoading,
    isError,
  } = useGetMarketValuationPreview(assetId, replaceTyped, isOpen);
  const applyRequest = useApplyMarketValuation();

  const applyCount = (preview?.add_count ?? 0) + (preview?.replace_count ?? 0);
  const firstMonth =
    preview?.first_month && preview.first_year
      ? `${getMonthsFullName(preview.first_month)} ${preview.first_year}`
      : '';

  const handleApply = () => {
    applyRequest.mutate(
      { assetId, replaceTyped },
      {
        onSuccess: () => {
          snackbar.showSnackbar(
            t('investments.marketValuation.applySuccess'),
            AlertSeverity.SUCCESS,
          );
          onClose();
        },
        onError: () =>
          snackbar.showSnackbar(
            t('common.somethingWentWrongTryAgain'),
            AlertSeverity.ERROR,
          ),
      },
    );
  };

  return (
    <Dialog fullWidth maxWidth="sm" open={isOpen} onClose={onClose}>
      <DialogTitle>
        {t('investments.marketValuation.pastMonthsTitle', { name: assetName })}
      </DialogTitle>
      <DialogContent>
        {isError ? (
          <Alert severity="error" variant="outlined">
            {t('investments.marketValuation.quoteError')}
          </Alert>
        ) : isLoading || !preview ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress />
          </Box>
        ) : preview.months.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {t('investments.cashValuation.noTransactions')}
          </Typography>
        ) : (
          <>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {t('investments.marketValuation.pastMonthsIntro', {
                symbol: preview.symbol,
                month: firstMonth,
              })}
            </Typography>
            {preview.splits.length > 0 && (
              <Alert severity="warning" variant="outlined" sx={{ mb: 2 }}>
                {t('investments.marketValuation.splitsNote', {
                  symbol: preview.symbol,
                  splits: preview.splits
                    .map(
                      (split) =>
                        `${split.numerator}:${split.denominator}, ${formatMarketDate(split.date)} ${split.date.slice(0, 4)}`,
                    )
                    .join('; '),
                })}
              </Alert>
            )}
            <TableContainer
              sx={{
                maxHeight: 360,
                border: 1,
                borderColor: 'divider',
                borderRadius: 1,
              }}
            >
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>
                      {t('investments.cashValuation.colMonth')}
                    </TableCell>
                    {!isSmall && (
                      <TableCell align="right">
                        {t('investments.cashValuation.colValueNow')}
                      </TableCell>
                    )}
                    <TableCell align="right">
                      {t('investments.marketValuation.colMarketValue')}
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        component="div"
                        sx={{ fontWeight: 400 }}
                      >
                        {t('investments.marketValuation.colMarketCaption')}
                      </Typography>
                    </TableCell>
                    {!isSmall && (
                      <TableCell>
                        {t('investments.cashValuation.colResult')}
                      </TableCell>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {preview.months.map((month) => {
                    const kept = month.result === 'keep';
                    const currentValueText =
                      month.current_value == null
                        ? '–'
                        : formatCurrency.invoke(month.current_value);
                    const sourceText = getValuationSourceLabel(
                      t,
                      month.current_source,
                      'price',
                    );
                    const caption =
                      month.price != null && month.units > 0
                        ? t('investments.marketValuation.valueCaption', {
                            units: formatUnits(month.units, i18n.language),
                            price: formatMarketPrice(
                              month.price,
                              formatCurrency.invoke,
                              preview.currency,
                              i18n.language,
                            ),
                          })
                        : null;
                    return (
                      <TableRow key={`${month.year}-${month.month}`} hover>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          {`${getMonthsShortName(month.month)} ${month.year}`}
                          {isSmall && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              component="div"
                            >
                              {currentValueText}
                              <br />
                              {sourceText}
                            </Typography>
                          )}
                        </TableCell>
                        {!isSmall && (
                          <TableCell align="right">
                            <Typography variant="body2">
                              {currentValueText}
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              component="div"
                            >
                              {sourceText}
                            </Typography>
                          </TableCell>
                        )}
                        <TableCell align="right">
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: 600,
                              textDecoration: kept ? 'line-through' : 'none',
                              color:
                                kept || month.computed_value == null
                                  ? 'text.disabled'
                                  : 'text.primary',
                            }}
                          >
                            {month.computed_value == null
                              ? '–'
                              : formatCurrency.invoke(month.computed_value)}
                          </Typography>
                          {caption && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              component="div"
                              sx={{ whiteSpace: 'nowrap' }}
                            >
                              {caption}
                            </Typography>
                          )}
                          {isSmall && (
                            <Box sx={{ mt: 0.5 }}>
                              <ResultChip result={month.result} />
                            </Box>
                          )}
                        </TableCell>
                        {!isSmall && (
                          <TableCell>
                            <ResultChip result={month.result} />
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            {preview.typed_count > 0 && (
              <FormControlLabel
                sx={{ mt: 1 }}
                control={
                  <Switch
                    checked={replaceTyped}
                    onChange={(event) => setReplaceTyped(event.target.checked)}
                  />
                }
                label={t('investments.cashValuation.replaceTyped', {
                  count: preview.typed_count,
                })}
              />
            )}
            <Alert severity="info" variant="outlined" sx={{ mt: 1 }}>
              {t('investments.cashValuation.summary', {
                count: preview.add_count,
                replaced: preview.replace_count,
                kept: preview.keep_count,
              })}
              {preview.missing_count > 0 &&
                ` ${t('investments.marketValuation.missingNote', {
                  count: preview.missing_count,
                })}`}
            </Alert>
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ pr: 3, pb: 2 }}>
        <Button variant="outlined" startIcon={<Undo />} onClick={onClose}>
          {t('investments.cashValuation.skip')}
        </Button>
        {!!preview?.months.length && !isError && (
          <Button
            variant="contained"
            startIcon={<ShowChart />}
            onClick={handleApply}
            disabled={applyCount === 0 || applyRequest.isPending}
          >
            {t('investments.cashValuation.apply', { count: applyCount })}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default MarketValuationDialog;
