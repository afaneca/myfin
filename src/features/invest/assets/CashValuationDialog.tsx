import { ReceiptLong, Undo } from '@mui/icons-material';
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
  useApplyCashValuation,
  useGetCashValuationPreview,
} from '../../../services/invest/investHooks.ts';
import type { CashValuationMonth } from '../../../services/invest/investServices.ts';
import {
  getMonthsFullName,
  getMonthsShortName,
} from '../../../utils/dateUtils.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import CashValuationNoteText from './CashValuationNoteText.tsx';
import {
  getCashValuationNoteParts,
  getValuationSourceLabel,
} from './cashValuation.ts';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  assetId: bigint;
  assetName: string;
};

const ResultChip = ({ result }: { result: CashValuationMonth['result'] }) => {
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
  return (
    <Chip
      size="small"
      variant="outlined"
      label={t('investments.cashValuation.resultKeep')}
    />
  );
};

const CashValuationDialog = ({
  isOpen,
  onClose,
  assetId,
  assetName,
}: Props) => {
  const { t } = useTranslation();
  const snackbar = useSnackbar();
  const formatCurrency = useFormatNumberAsCurrency();
  const [replaceTyped, setReplaceTyped] = useState(false);
  const theme = useTheme();
  const isSmall = useMediaQuery(theme.breakpoints.down('sm'));

  const {
    data: preview,
    isLoading,
    isError,
  } = useGetCashValuationPreview(assetId, replaceTyped, isOpen);
  const applyRequest = useApplyCashValuation();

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
            t('investments.cashValuation.applySuccess'),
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
        {t('investments.cashValuation.pastMonthsTitle', { name: assetName })}
      </DialogTitle>
      <DialogContent>
        {isError ? (
          <Alert severity="error" variant="outlined">
            {t('common.somethingWentWrongTryAgain')}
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
              {t('investments.cashValuation.pastMonthsIntro', {
                month: firstMonth,
              })}
            </Typography>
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
                      {t('investments.cashValuation.colFromTransactions')}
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
                    );
                    const noteParts = getCashValuationNoteParts(
                      t,
                      formatCurrency.invoke,
                      month.note,
                    );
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
                              color: kept ? 'text.disabled' : 'text.primary',
                            }}
                          >
                            {formatCurrency.invoke(month.computed_value)}
                          </Typography>
                          <CashValuationNoteText parts={noteParts} />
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
              {preview.keep_count > 0 &&
                ` ${t('investments.cashValuation.carryOnNote')}`}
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
            startIcon={<ReceiptLong />}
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

export default CashValuationDialog;
