import {
  Calculate,
  CheckCircleOutline,
  Close,
  Delete,
  Edit,
  ReceiptLong,
  ShowChart,
} from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Chip,
  Drawer,
  FormControlLabel,
  IconButton,
  Switch,
  Tooltip,
  Typography,
} from '@mui/material';
import { GridColDef } from '@mui/x-data-grid';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import GenericConfirmationDialog from '../../../components/GenericConfirmationDialog.tsx';
import MyFinStaticTable from '../../../components/MyFinStaticTable.tsx';
import {
  AlertSeverity,
  useSnackbar,
} from '../../../providers/SnackbarProvider.tsx';
import {
  useDismissMarketSplit,
  useGetAssets,
  useGetCashValuationPreview,
  useGetInvestStats,
  useRemoveAssetValueSnapshot,
  useRestoreCalculatedAssetValue,
  useUpdateAssetValue,
} from '../../../services/invest/investHooks.ts';
import { MonthlySnapshot } from '../../../services/invest/investServices.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import CashValuationDialog from './CashValuationDialog.tsx';
import CashValuationNoteText from './CashValuationNoteText.tsx';
import { getCashValuationNoteParts, isTypedSource } from './cashValuation.ts';
import MarketValuationDialog from './MarketValuationDialog.tsx';
import {
  formatMarketDate,
  formatMarketPrice,
  formatMarketTimestamp,
  formatUnits,
} from './marketValuation.ts';
import UpdateAssetValueDialog from './UpdateAssetValueDialog.tsx';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  assetId: bigint;
  assetName: string;
  highlightMonth?: number;
  highlightYear?: number;
};

type HistoryRow = MonthlySnapshot & { id: number };

const PAGE_SIZE = 10;

const AssetValueHistoryDrawer = ({
  isOpen,
  onClose,
  assetId,
  assetName,
  highlightMonth,
  highlightYear,
}: Props) => {
  const { t, i18n } = useTranslation();
  const formatCurrency = useFormatNumberAsCurrency();
  const snackbar = useSnackbar();

  const { data: statsData, isFetching } = useGetInvestStats();
  const { data: assets } = useGetAssets();
  const asset = assets?.find(
    (item) => String(item.asset_id) === String(assetId),
  );
  const isCashLike = asset?.valuation_mode === 'cash';
  const isMarket = asset?.valuation_mode === 'price' && !!asset.price_symbol;
  /** MyFin works out this asset's value, so the source of each month matters. */
  const isComputed = isCashLike || isMarket;
  const dismissSplitRequest = useDismissMarketSplit();
  const formatPrice = (price: number) =>
    formatMarketPrice(
      price,
      formatCurrency.invoke,
      asset?.price_currency || 'EUR',
      i18n.language,
    );
  const { data: cashPreview } = useGetCashValuationPreview(
    assetId,
    false,
    isOpen && isCashLike,
  );
  const notesByMonth = useMemo(
    () =>
      new Map(
        (cashPreview?.months ?? []).map((month) => [
          `${month.year}-${month.month}`,
          getCashValuationNoteParts(t, formatCurrency.invoke, month.note),
        ]),
      ),
    [cashPreview, t],
  );
  const [isCashValuationOpen, setIsCashValuationOpen] = useState(false);
  const [isMarketValuationOpen, setIsMarketValuationOpen] = useState(false);

  const [editingSnapshot, setEditingSnapshot] =
    useState<MonthlySnapshot | null>(null);
  const [deletingSnapshot, setDeletingSnapshot] =
    useState<MonthlySnapshot | null>(null);
  const [paginationModel, setPaginationModel] = useState({
    pageSize: PAGE_SIZE,
    page: 0,
  });
  const [issuesOnly, setIssuesOnly] = useState(false);
  const updateAssetValueRequest = useUpdateAssetValue();
  const removeAssetValueSnapshotRequest = useRemoveAssetValueSnapshot();
  const restoreCalculatedValueRequest = useRestoreCalculatedAssetValue();

  const { history, targetId, targetPage } = useMemo<{
    history: HistoryRow[];
    targetId: number | undefined;
    targetPage: number;
  }>(() => {
    if (!statsData?.monthly_snapshots) {
      return { history: [], targetId: undefined, targetPage: 0 };
    }

    const sortedHistory: HistoryRow[] = statsData.monthly_snapshots
      .filter((s) => s.asset_id === assetId)
      .sort((a, b) => {
        if (a.year !== b.year) return b.year - a.year;
        return b.month - a.month;
      })
      .filter((s) => !issuesOnly || s.validation_status !== 'valid')
      .map((s, index: number) => ({
        ...s,
        id: index,
        highlight: s.month === highlightMonth && s.year === highlightYear,
      }));

    if (!highlightMonth || !highlightYear || sortedHistory.length === 0) {
      return { history: sortedHistory, targetId: undefined, targetPage: 0 };
    }

    const targetIndex = sortedHistory.findIndex(
      (s: HistoryRow) => s.month === highlightMonth && s.year === highlightYear,
    );

    if (targetIndex === -1) {
      return { history: sortedHistory, targetId: undefined, targetPage: 0 };
    }

    const page = Math.floor(targetIndex / PAGE_SIZE);
    return { history: sortedHistory, targetId: targetIndex, targetPage: page };
  }, [statsData, assetId, highlightMonth, highlightYear, issuesOnly]);

  // Adjust page if target changes
  useEffect(() => {
    if (targetId !== undefined && paginationModel.page !== targetPage) {
      setPaginationModel((prev) => ({ ...prev, page: targetPage }));
    }
  }, [targetId, targetPage]);

  const handleEditClick = (snapshot: MonthlySnapshot) => {
    setEditingSnapshot(snapshot);
  };

  const handleEditClose = () => {
    setEditingSnapshot(null);
  };

  const handleConfirmClick = (snapshot: MonthlySnapshot) => {
    updateAssetValueRequest.mutate(
      {
        assetId,
        newValue: snapshot.current_value,
        month: snapshot.month,
        year: snapshot.year,
      },
      {
        onError: () =>
          snackbar.showSnackbar(
            t('common.somethingWentWrongTryAgain'),
            AlertSeverity.ERROR,
          ),
        onSuccess: () =>
          snackbar.showSnackbar(
            t('investments.snapshotValueConfirmed'),
            AlertSeverity.SUCCESS,
          ),
      },
    );
  };

  const handleRestoreCalculatedValue = (snapshot: MonthlySnapshot) => {
    restoreCalculatedValueRequest.mutate(
      { assetId, month: snapshot.month, year: snapshot.year },
      {
        onError: () =>
          snackbar.showSnackbar(
            t('common.somethingWentWrongTryAgain'),
            AlertSeverity.ERROR,
          ),
        onSuccess: () =>
          snackbar.showSnackbar(
            isMarket
              ? t('investments.marketValuation.useMarketValueSuccess')
              : t('investments.cashValuation.useCalculatedSuccess'),
            AlertSeverity.SUCCESS,
          ),
      },
    );
  };

  const handleDeleteSnapshot = () => {
    if (!deletingSnapshot) return;

    removeAssetValueSnapshotRequest.mutate(
      {
        assetId,
        month: deletingSnapshot.month,
        year: deletingSnapshot.year,
      },
      {
        onError: () =>
          snackbar.showSnackbar(
            t('common.somethingWentWrongTryAgain'),
            AlertSeverity.ERROR,
          ),
        onSuccess: () => {
          setDeletingSnapshot(null);
          snackbar.showSnackbar(
            t('investments.snapshotValueDeleted'),
            AlertSeverity.SUCCESS,
          );
        },
      },
    );
  };

  const getIssueText = (snapshot: MonthlySnapshot) =>
    snapshot.validation_reasons
      .map((reason) =>
        t(`investments.snapshotIssues.${reason}`, {
          asset: snapshot.asset_name,
          date: `${snapshot.month}/${snapshot.year}`,
        }),
      )
      .join(' ');

  const sourceColumn: GridColDef = {
    field: 'source',
    headerName: t('investments.cashValuation.sourceColumn'),
    minWidth: 150,
    flex: 1,
    renderCell: (params) => {
      const snapshot = params.row as MonthlySnapshot;
      if (snapshot.valuation_source === 'auto') {
        return (
          <Chip
            size="small"
            variant="outlined"
            color="primary"
            icon={isMarket ? <ShowChart /> : <ReceiptLong />}
            label={
              isMarket
                ? t('investments.marketValuation.sourceMarketShort')
                : t('investments.cashValuation.sourceTransactions')
            }
          />
        );
      }
      if (isTypedSource(snapshot.valuation_source)) {
        return (
          <Tooltip title={t('investments.cashValuation.manualTooltip')}>
            <Chip
              size="small"
              icon={<Edit />}
              label={t('investments.cashValuation.sourceManual')}
            />
          </Tooltip>
        );
      }
      return (
        <Typography variant="body2" color="text.secondary">
          {t('investments.cashValuation.sourceCarried')}
        </Typography>
      );
    },
  };

  const columns: GridColDef[] = [
    {
      field: 'date',
      headerName: t('common.date'),
      ...(isComputed ? { width: 90 } : { flex: 1 }),
      renderCell: (params) => `${params.row.month}/${params.row.year}`,
    },
    {
      field: 'value',
      headerName: t('common.value'),
      flex: 1,
      ...(isComputed ? { minWidth: 210 } : {}),
      renderCell: (params) => {
        const value = formatCurrency.invoke(params.row.current_value);
        if (isMarket) {
          const snapshot = params.row as MonthlySnapshot;
          const units = Number(snapshot.units ?? 0);
          const price = snapshot.price_used;
          const caption =
            price == null || units <= 0
              ? null
              : isTypedSource(snapshot.valuation_source)
                ? t('investments.marketValuation.marketCaption', {
                    value: formatCurrency.invoke(
                      Math.round(units * price * 100) / 100,
                    ),
                  })
                : t('investments.marketValuation.valueCaption', {
                    units: formatUnits(units, i18n.language),
                    price: formatPrice(price),
                  });
          if (!caption) return value;
          return (
            <Box>
              <Typography variant="body2">{value}</Typography>
              <Typography
                variant="caption"
                color="text.secondary"
                component="div"
              >
                {caption}
              </Typography>
            </Box>
          );
        }
        const noteParts = isCashLike
          ? notesByMonth.get(`${params.row.year}-${params.row.month}`)
          : undefined;
        if (!noteParts?.length) return value;
        return (
          <Box>
            <Typography variant="body2">{value}</Typography>
            <CashValuationNoteText parts={noteParts} />
          </Box>
        );
      },
    },
    ...(isComputed ? [sourceColumn] : []),
    {
      field: 'validationStatus',
      headerName: t('investments.snapshotStatusLabel'),
      minWidth: isComputed ? 110 : 150,
      flex: 1,
      renderCell: (params) => {
        const snapshot = params.row as MonthlySnapshot;
        const status = snapshot.validation_status;
        const color =
          status === 'invalid'
            ? 'error'
            : status === 'valid'
              ? 'success'
              : 'warning';
        return (
          <Tooltip title={getIssueText(snapshot)}>
            <Chip
              color={color}
              label={t(`investments.snapshotStatus.${status}`)}
              size="small"
              variant={status === 'valid' ? 'outlined' : 'filled'}
            />
          </Tooltip>
        );
      },
    },
    {
      field: 'actions',
      headerName: t('common.actions'),
      width: isComputed ? 128 : 180,
      renderCell: (params) => {
        const snapshot = params.row as MonthlySnapshot;
        const isInvalid = snapshot.validation_status === 'invalid';
        return (
          <Box sx={{ display: 'flex', gap: 0.5 }}>
            <Tooltip
              title={
                isInvalid
                  ? t('investments.invalidSnapshotCannotBeConfirmed')
                  : t('common.edit')
              }
            >
              <span>
                <IconButton
                  aria-label={t('common.edit')}
                  disabled={isInvalid}
                  edge="end"
                  onClick={() => handleEditClick(snapshot)}
                >
                  <Edit />
                </IconButton>
              </span>
            </Tooltip>
            {isComputed && isTypedSource(snapshot.valuation_source) && (
              <Tooltip
                title={
                  isMarket
                    ? t('investments.marketValuation.useMarketValue')
                    : t('investments.cashValuation.useCalculated')
                }
              >
                <span>
                  <IconButton
                    aria-label={
                      isMarket
                        ? t('investments.marketValuation.useMarketValue')
                        : t('investments.cashValuation.useCalculated')
                    }
                    color="primary"
                    disabled={
                      restoreCalculatedValueRequest.isPending ||
                      (isMarket && snapshot.price_used == null)
                    }
                    onClick={() => handleRestoreCalculatedValue(snapshot)}
                  >
                    {isMarket ? <ShowChart /> : <Calculate />}
                  </IconButton>
                </span>
              </Tooltip>
            )}
            {snapshot.validation_status !== 'valid' && !isInvalid && (
              <Button
                disabled={updateAssetValueRequest.isPending}
                onClick={() => handleConfirmClick(snapshot)}
                size="small"
                startIcon={<CheckCircleOutline />}
              >
                {t('common.confirm')}
              </Button>
            )}
            {isInvalid && (
              <Tooltip title={t('investments.deleteInvalidSnapshot')}>
                <IconButton
                  aria-label={t('common.delete')}
                  color="error"
                  disabled={removeAssetValueSnapshotRequest.isPending}
                  onClick={() => setDeletingSnapshot(snapshot)}
                >
                  <Delete />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        );
      },
    },
  ];

  return (
    <>
      <Drawer anchor="right" open={isOpen} onClose={onClose}>
        <Box sx={{ width: { xs: '100vw', sm: isComputed ? 720 : 540 }, p: 2 }}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              mb: 2,
            }}
          >
            <Typography variant="h6">
              {t('investments.valueHistory', { name: assetName })}
            </Typography>
            <IconButton onClick={onClose}>
              <Close />
            </IconButton>
          </Box>

          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {t('investments.valueHistoryDescription')}
          </Typography>

          {isCashLike && (
            <Alert
              severity="info"
              variant="outlined"
              icon={<ReceiptLong />}
              sx={{ mb: 2 }}
              action={
                <Button
                  color="inherit"
                  size="small"
                  sx={{ whiteSpace: 'nowrap' }}
                  onClick={() => setIsCashValuationOpen(true)}
                >
                  {t('investments.cashValuation.updatePastMonths')}
                </Button>
              }
            >
              {t('investments.cashValuation.drawerAlert')}
            </Alert>
          )}
          {isMarket && asset?.price_status === 'split' && asset.price_split && (
            <Alert
              severity="warning"
              variant="outlined"
              sx={{ mb: 2 }}
              action={
                <Button
                  color="inherit"
                  size="small"
                  sx={{ whiteSpace: 'nowrap' }}
                  disabled={dismissSplitRequest.isPending}
                  onClick={() => dismissSplitRequest.mutate(assetId)}
                >
                  {t('investments.marketValuation.splitDismiss')}
                </Button>
              }
            >
              {t('investments.marketValuation.splitWarning', {
                symbol: asset.price_symbol,
                ratio: `${asset.price_split.numerator}:${asset.price_split.denominator}`,
                date: formatMarketDate(asset.price_split.date),
              })}
            </Alert>
          )}
          {isMarket && (
            <Alert
              severity="info"
              variant="outlined"
              icon={<ShowChart />}
              sx={{ mb: 2 }}
              action={
                <Button
                  color="inherit"
                  size="small"
                  sx={{ whiteSpace: 'nowrap' }}
                  onClick={() => setIsMarketValuationOpen(true)}
                >
                  {t('investments.marketValuation.fillPastMonths')}
                </Button>
              }
            >
              {t('investments.marketValuation.drawerAlert', {
                symbol: asset?.price_symbol,
                date: formatMarketTimestamp(asset?.price_synced_at),
              })}
            </Alert>
          )}

          <FormControlLabel
            control={
              <Switch
                checked={issuesOnly}
                onChange={(event) => setIssuesOnly(event.target.checked)}
              />
            }
            label={t('investments.showSnapshotIssuesOnly')}
            sx={{ mb: 1 }}
          />

          <MyFinStaticTable
            isRefetching={isFetching}
            rows={history}
            columns={columns}
            paginationModel={paginationModel}
            onPaginationModelChange={setPaginationModel}
            scrollToId={targetId}
          />
        </Box>
      </Drawer>

      {editingSnapshot && (
        <UpdateAssetValueDialog
          isOpen={!!editingSnapshot}
          onSuccess={handleEditClose}
          onCanceled={handleEditClose}
          assetId={assetId}
          assetName={assetName}
          currentValue={editingSnapshot.current_value}
          month={editingSnapshot.month}
          year={editingSnapshot.year}
          isCashLike={isComputed}
        />
      )}
      {isMarketValuationOpen && (
        <MarketValuationDialog
          isOpen={isMarketValuationOpen}
          onClose={() => setIsMarketValuationOpen(false)}
          assetId={assetId}
          assetName={assetName}
        />
      )}
      {isCashValuationOpen && (
        <CashValuationDialog
          isOpen={isCashValuationOpen}
          onClose={() => setIsCashValuationOpen(false)}
          assetId={assetId}
          assetName={assetName}
        />
      )}
      {deletingSnapshot && (
        <GenericConfirmationDialog
          isOpen={!!deletingSnapshot}
          onClose={() => setDeletingSnapshot(null)}
          onPositiveClick={handleDeleteSnapshot}
          onNegativeClick={() => setDeletingSnapshot(null)}
          titleText={t('investments.deleteSnapshotTitle')}
          descriptionText={t('investments.deleteSnapshotDescription', {
            date: `${deletingSnapshot.month}/${deletingSnapshot.year}`,
            name: assetName,
          })}
          positiveText={t('common.delete')}
          alert={t('investments.deleteSnapshotAlert')}
        />
      )}
    </>
  );
};

export default AssetValueHistoryDrawer;
