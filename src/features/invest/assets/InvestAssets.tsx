import {
  AddCircleOutline,
  Delete,
  Edit,
  History,
  MonetizationOn,
  Search,
} from '@mui/icons-material';
import { Box, Checkbox, FormGroup, Tooltip, useTheme } from '@mui/material';
import Button from '@mui/material/Button';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { GridColDef } from '@mui/x-data-grid';
import React, { useEffect, useMemo, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import GenericConfirmationDialog from '../../../components/GenericConfirmationDialog.tsx';
import MyFinStaticTable from '../../../components/MyFinStaticTable.tsx';
import { useLoading } from '../../../providers/LoadingProvider.tsx';
import {
  AlertSeverity,
  useSnackbar,
} from '../../../providers/SnackbarProvider.tsx';
import {
  useGetAssets,
  useRemoveAsset,
} from '../../../services/invest/investHooks.ts';
import { InvestAsset } from '../../../services/invest/investServices.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import { useGetLocalizedAssetType } from '../InvestUtilHooks.ts';
import PersonalReturnChip from '../PersonalReturnChip.tsx';
import ReturnMetricsDetails from '../ReturnMetricsDetails.tsx';
import ValuationStatus from '../ValuationStatus.tsx';
import AddEditInvestAssetDialog from './AddEditInvestAssetDialog.tsx';
import AssetValueHistoryDrawer from './AssetValueHistoryDrawer.tsx';
import CashValuationDialog from './CashValuationDialog.tsx';
import MarketValuationDialog from './MarketValuationDialog.tsx';
import UpdateAssetValueDialog from './UpdateAssetValueDialog.tsx';

type UiState = {
  assets?: InvestAsset[];
  filteredAssets?: InvestAsset[];
  searchQuery: string;
  showInactive: boolean;
  actionableAsset?: InvestAsset;
  isEditDialogOpen: boolean;
  isRemoveDialogOpen: boolean;
  isUpdateAssetValueDialogOpen: boolean;

  isHistoryDrawerOpen: boolean;
  historyDrawerAssetId?: bigint;
  historyDrawerAssetName?: string;
  historyDrawerHighlightMonth?: number;
  historyDrawerHighlightYear?: number;
};

const enum StateActionType {
  DataLoaded,
  SearchQueryUpdated,
  ShowInactiveUpdated,
  AddClick,
  EditClick,
  RemoveClick,
  DialogDismissed,
  DialogConfirmationClick,
  DialogUpdateAssetValueClick,
  OpenHistoryDrawer,
  CloseHistoryDrawer,
}

type StateAction =
  | {
      type: StateActionType.DataLoaded;
      payload: InvestAsset[];
    }
  | { type: StateActionType.SearchQueryUpdated; payload: string }
  | { type: StateActionType.ShowInactiveUpdated; payload: boolean }
  | { type: StateActionType.DialogDismissed }
  | { type: StateActionType.AddClick }
  | { type: StateActionType.EditClick; payload: InvestAsset }
  | { type: StateActionType.RemoveClick; payload: InvestAsset }
  | { type: StateActionType.DialogConfirmationClick }
  | {
      type: StateActionType.DialogUpdateAssetValueClick;
      payload: InvestAsset;
    }
  | {
      type: StateActionType.OpenHistoryDrawer;
      payload: {
        assetId: bigint;
        assetName: string;
        highlightMonth?: number;
        highlightYear?: number;
      };
    }
  | { type: StateActionType.CloseHistoryDrawer };

const createInitialState = (): UiState => {
  return {
    searchQuery: '',
    showInactive: false,
    isEditDialogOpen: false,
    isRemoveDialogOpen: false,
    isUpdateAssetValueDialogOpen: false,
    isHistoryDrawerOpen: false,
  };
};

const filterItems = (
  list: InvestAsset[],
  searchQuery: string,
  showInactive: boolean,
) => {
  return list.filter(
    (asset) =>
      JSON.stringify(asset).toLowerCase().includes(searchQuery.toLowerCase()) &&
      (showInactive || asset.units > 0),
  );
};

const reduceState = (prevState: UiState, action: StateAction): UiState => {
  switch (action.type) {
    case StateActionType.DataLoaded:
      return {
        ...prevState,
        assets: action.payload,
        filteredAssets: filterItems(
          action.payload,
          prevState?.searchQuery,
          prevState?.showInactive,
        ),
      };
    case StateActionType.SearchQueryUpdated:
      return {
        ...prevState,
        searchQuery: action.payload,
        filteredAssets: filterItems(
          prevState.assets || [],
          action.payload,
          prevState?.showInactive,
        ),
      };
    case StateActionType.ShowInactiveUpdated:
      return {
        ...prevState,
        showInactive: action.payload,
        filteredAssets: filterItems(
          prevState.assets || [],
          prevState.searchQuery,
          action.payload,
        ),
      };
    case StateActionType.DialogDismissed:
      return {
        ...prevState,
        isRemoveDialogOpen: false,
        isEditDialogOpen: false,
        isUpdateAssetValueDialogOpen: false,
        actionableAsset: undefined,
      };
    case StateActionType.DialogConfirmationClick:
      return {
        ...prevState,
        isEditDialogOpen: true,
        isRemoveDialogOpen: false,
        isUpdateAssetValueDialogOpen: false,
        actionableAsset: undefined,
      };
    case StateActionType.DialogUpdateAssetValueClick:
      return {
        ...prevState,
        isEditDialogOpen: false,
        isRemoveDialogOpen: false,
        isUpdateAssetValueDialogOpen: true,
        actionableAsset: action.payload,
      };
    case StateActionType.RemoveClick:
      return {
        ...prevState,
        isEditDialogOpen: false,
        isRemoveDialogOpen: true,
        isUpdateAssetValueDialogOpen: false,
        actionableAsset: action.payload,
      };
    case StateActionType.AddClick:
      return {
        ...prevState,
        isEditDialogOpen: true,
        isRemoveDialogOpen: false,
        isUpdateAssetValueDialogOpen: false,
        actionableAsset: undefined,
      };
    case StateActionType.EditClick:
      return {
        ...prevState,
        isEditDialogOpen: true,
        isRemoveDialogOpen: false,
        isUpdateAssetValueDialogOpen: false,
        actionableAsset: action.payload,
      };
    case StateActionType.OpenHistoryDrawer:
      return {
        ...prevState,
        isHistoryDrawerOpen: true,
        historyDrawerAssetId: action.payload.assetId,
        historyDrawerAssetName: action.payload.assetName,
        historyDrawerHighlightMonth: action.payload.highlightMonth,
        historyDrawerHighlightYear: action.payload.highlightYear,
        // Close other dialogs if open, though usually this is called from within one
        isUpdateAssetValueDialogOpen: false,
      };
    case StateActionType.CloseHistoryDrawer:
      return {
        ...prevState,
        isHistoryDrawerOpen: false,
        historyDrawerAssetId: undefined,
        historyDrawerAssetName: undefined,
        historyDrawerHighlightMonth: undefined,
        historyDrawerHighlightYear: undefined,
      };
  }
};

const InvestAssets = () => {
  const theme = useTheme();
  const loader = useLoading();
  const snackbar = useSnackbar();
  const { t } = useTranslation();

  const getAssetsRequest = useGetAssets();
  const removeAssetRequest = useRemoveAsset();
  const getLocalizedAssetTypeText = useGetLocalizedAssetType();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const [state, dispatch] = useReducer(reduceState, null, createInitialState);
  const [cashValuationAsset, setCashValuationAsset] =
    useState<InvestAsset | null>(null);
  const [marketValuationAsset, setMarketValuationAsset] =
    useState<InvestAsset | null>(null);

  // Loading
  useEffect(() => {
    if (getAssetsRequest.isFetching || removeAssetRequest.isPending) {
      loader.showLoading();
    } else {
      loader.hideLoading();
    }
  }, [getAssetsRequest.isFetching, removeAssetRequest.isPending]);

  // Error
  useEffect(() => {
    if (getAssetsRequest.isError || removeAssetRequest.isError) {
      snackbar.showSnackbar(
        t('common.somethingWentWrongTryAgain'),
        AlertSeverity.ERROR,
      );
    }
  }, [getAssetsRequest.isError, removeAssetRequest.isError]);

  // Success
  useEffect(() => {
    if (!getAssetsRequest.data) return;
    dispatch({
      type: StateActionType.DataLoaded,
      payload: getAssetsRequest.data,
    });
  }, [getAssetsRequest.data]);

  const rows = useMemo(
    () =>
      state?.filteredAssets?.map((asset: InvestAsset) => ({
        id: asset.asset_id,
        name: {
          name: asset.name,
          broker: asset.broker,
          type: asset.type,
        },
        units: { qty: asset.units, ticker: asset.ticker },
        investedValue: {
          invested: asset.cost_basis,
          pricePerUnit: asset.avg_cost_per_unit,
        },
        feesTaxes: asset.fees_taxes,
        currentValue: asset,
        currentRoi: {
          absolute: asset.absolute_roi_value,
          assetName: asset.name,
          metrics: asset.return_metrics?.global,
          percentage: asset.relative_roi_percentage,
        },
        actions: asset,
      })),
    [state?.filteredAssets],
  );

  const columns: GridColDef[] = [
    {
      field: 'name',
      headerName: t('investments.name'),
      minWidth: 200,
      flex: 1,
      editable: false,
      sortable: false,
      renderCell: (params) => (
        <Stack>
          <Typography variant="body1" color={theme.palette.text.primary}>
            {params.value.name}
          </Typography>
          <Typography variant="caption" color={theme.palette.text.secondary}>
            {getLocalizedAssetTypeText.invoke(params.value.type)} @{' '}
            {params.value.broker}
          </Typography>
        </Stack>
      ),
    },
    {
      field: 'units',
      headerName: t('investments.units'),
      minWidth: 120,
      editable: false,
      sortable: false,
      renderCell: (params) => (
        <Stack direction="column">
          <Typography variant="body1" color={theme.palette.text.primary}>
            {params.value.qty}
          </Typography>
          <Typography variant="caption" color={theme.palette.text.secondary}>
            {params.value.ticker}
          </Typography>
        </Stack>
      ),
    },
    {
      field: 'investedValue',
      headerName: t('investments.holdings.cost'),
      minWidth: 150,
      editable: false,
      sortable: false,
      renderCell: (params) => (
        <Stack>
          <Typography variant="body1" color={theme.palette.text.primary}>
            {params.value.invested == null
              ? '—'
              : formatNumberAsCurrency.invoke(params.value.invested)}
          </Typography>
          <Typography variant="caption" color={theme.palette.text.secondary}>
            {params.value.pricePerUnit != null &&
              t('investments.perUnitPrice', {
                price: formatNumberAsCurrency.invoke(params.value.pricePerUnit),
              })}
          </Typography>
        </Stack>
      ),
    },
    {
      field: 'feesTaxes',
      headerName: t('investments.feesAndTaxes'),
      minWidth: 120,
      editable: false,
      sortable: false,
      renderCell: (params) => (
        <p>{formatNumberAsCurrency.invoke(params.value)}</p>
      ),
    },
    {
      field: 'currentValue',
      headerName: t('investments.currentValue'),
      minWidth: 175,
      editable: false,
      sortable: false,
      renderCell: (params) => (
        <Stack direction="row" alignItems="center" spacing={0.5}>
          <ValuationStatus
            asset={params.value}
            amount={formatNumberAsCurrency.invoke(params.value.current_value)}
          />
          {params.value.valuation_mode === 'cash' ||
          params.value.valuation_mode === 'price' ? (
            <Tooltip title={t('investments.viewHistory')}>
              <IconButton
                aria-label={t('investments.viewHistory')}
                size="small"
                color="primary"
                onClick={(event) => {
                  event.stopPropagation();
                  dispatch({
                    type: StateActionType.OpenHistoryDrawer,
                    payload: {
                      assetId: params.value.asset_id,
                      assetName: params.value.name,
                    },
                  });
                }}
              >
                <History />
              </IconButton>
            </Tooltip>
          ) : (
            <Tooltip title={t('investments.updateValue')}>
              <IconButton
                size="small"
                color="primary"
                onClick={(event) => {
                  event.stopPropagation();
                  dispatch({
                    type: StateActionType.DialogUpdateAssetValueClick,
                    payload: params.value,
                  });
                }}
              >
                <MonetizationOn />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
      ),
    },
    {
      field: 'currentRoi',
      headerName: t('investments.returnMetrics.returnSinceStart'),
      minWidth: 150,
      editable: false,
      sortable: false,
      renderCell: (params) => {
        return (
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'center',
              flexDirection: 'column',
            }}
          >
            <Box>
              {formatNumberAsCurrency.invoke(
                params.value.metrics?.absolute_return_value ??
                  params.value.absolute,
              )}
              {params.value.metrics && (
                <ReturnMetricsDetails
                  primaryReturn="personal"
                  ariaLabel={t(
                    'investments.returnMetrics.assetDetailsAriaLabel',
                    {
                      name: params.value.assetName,
                    },
                  )}
                  metrics={params.value.metrics}
                  performanceReturnHelp={t(
                    'investments.returnMetrics.assetReturnHelp',
                  )}
                  performanceReturnLabel={t(
                    'investments.returnMetrics.assetReturnTwr',
                  )}
                  title={t('investments.returnMetrics.assetDetailsTitle', {
                    name: params.value.assetName,
                  })}
                />
              )}
            </Box>
            <PersonalReturnChip hideIcon metrics={params.value.metrics} />
          </Box>
        );
      },
    },
    {
      field: 'actions',
      headerName: t('common.actions'),
      minWidth: 100,
      editable: false,
      sortable: false,
      renderCell: (params) => (
        <Stack direction="row" gap={0}>
          <IconButton
            aria-label={t('common.edit')}
            onClick={() =>
              dispatch({
                type: StateActionType.EditClick,
                payload: params.value,
              })
            }
          >
            <Edit fontSize="medium" color="action" />
          </IconButton>
          <IconButton
            aria-label={t('common.delete')}
            onClick={(event) => {
              event.stopPropagation();
              dispatch({
                type: StateActionType.RemoveClick,
                payload: params.value,
              });
            }}
          >
            <Delete fontSize="medium" color="action" />
          </IconButton>
        </Stack>
      ),
    },
  ];

  if (!state) return null;
  return (
    <Grid container spacing={2} size={12}>
      {state.isEditDialogOpen && (
        <AddEditInvestAssetDialog
          isOpen={true}
          onClose={() => dispatch({ type: StateActionType.DialogDismissed })}
          onSuccess={() => dispatch({ type: StateActionType.DialogDismissed })}
          onNegativeClick={() =>
            dispatch({ type: StateActionType.DialogDismissed })
          }
          onValuationModeEnabled={(asset, mode) => {
            dispatch({ type: StateActionType.DialogDismissed });
            if (mode === 'price') setMarketValuationAsset(asset);
            else setCashValuationAsset(asset);
          }}
          asset={state.actionableAsset}
        />
      )}
      {cashValuationAsset && (
        <CashValuationDialog
          isOpen={true}
          onClose={() => setCashValuationAsset(null)}
          assetId={cashValuationAsset.asset_id}
          assetName={cashValuationAsset.name}
        />
      )}
      {marketValuationAsset && (
        <MarketValuationDialog
          isOpen={true}
          onClose={() => setMarketValuationAsset(null)}
          assetId={marketValuationAsset.asset_id}
          assetName={marketValuationAsset.name}
        />
      )}
      {state.isUpdateAssetValueDialogOpen && (
        <UpdateAssetValueDialog
          isOpen={true}
          onSuccess={() => dispatch({ type: StateActionType.DialogDismissed })}
          onCanceled={() => dispatch({ type: StateActionType.DialogDismissed })}
          assetId={state.actionableAsset?.asset_id || -1n}
          soldOut={
            state.actionableAsset?.valuation_warning === 'sold_out_with_value'
          }
          currentValue={state.actionableAsset?.current_value || 0}
          assetName={state.actionableAsset?.name || ''}
          isCashLike={state.actionableAsset?.valuation_mode === 'cash'}
          onViewHistory={() => {
            if (state.actionableAsset) {
              dispatch({
                type: StateActionType.OpenHistoryDrawer,
                payload: {
                  assetId: state.actionableAsset.asset_id,
                  assetName: state.actionableAsset.name,
                },
              });
            }
          }}
        />
      )}
      {state.isHistoryDrawerOpen && state.historyDrawerAssetId && (
        <AssetValueHistoryDrawer
          isOpen={true}
          onClose={() => dispatch({ type: StateActionType.CloseHistoryDrawer })}
          assetId={state.historyDrawerAssetId}
          assetName={state.historyDrawerAssetName || ''}
          highlightMonth={state.historyDrawerHighlightMonth}
          highlightYear={state.historyDrawerHighlightYear}
        />
      )}
      {state.isRemoveDialogOpen && (
        <GenericConfirmationDialog
          isOpen={true}
          onClose={() => dispatch({ type: StateActionType.DialogDismissed })}
          onPositiveClick={() => {
            removeAssetRequest.mutate(state.actionableAsset?.asset_id || -1n);
            dispatch({ type: StateActionType.DialogDismissed });
          }}
          onNegativeClick={() =>
            dispatch({ type: StateActionType.DialogDismissed })
          }
          titleText={t('investments.deleteAssetModalTitle', {
            name: state.actionableAsset?.name,
          })}
          descriptionText={t('investments.deleteAssetModalSubtitle')}
          alert={t('investments.deleteAssetModalAlert')}
          positiveText={t('common.delete')}
        />
      )}
      <Grid
        size={{
          xs: 12,
          md: 8,
        }}
      >
        <Button
          variant="contained"
          color="primary"
          sx={{ mb: 2 }}
          startIcon={<AddCircleOutline />}
          onClick={() => {
            dispatch({ type: StateActionType.AddClick });
          }}
        >
          {t('investments.addAssetCTA')}
        </Button>
        <FormGroup>
          <FormControlLabel
            control={
              <Checkbox
                checked={state.showInactive == true}
                onChange={(_, checked) =>
                  dispatch({
                    type: StateActionType.ShowInactiveUpdated,
                    payload: checked,
                  })
                }
              />
            }
            label={t('investments.showInactives')}
          />
        </FormGroup>
      </Grid>
      <Grid
        sx={{ display: 'flex', justifyContent: 'flex-end' }}
        size={{
          xs: 12,
          md: 4,
        }}
        offset="auto"
      >
        <TextField
          id="search"
          label={t('common.search')}
          variant="outlined"
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
            dispatch({
              type: StateActionType.SearchQueryUpdated,
              payload: event.target.value,
            });
          }}
          slotProps={{
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  <Search />
                </InputAdornment>
              ),
            },
          }}
        />
      </Grid>
      <Grid size={12}>
        <MyFinStaticTable
          isRefetching={getAssetsRequest.isRefetching}
          rows={rows || []}
          columns={columns}
          paginationModel={{ pageSize: 20 }}
          onRowClicked={(id) => {
            const asset = state.assets?.find((asset) => asset.asset_id == id);
            if (!asset) return;
            dispatch({ type: StateActionType.EditClick, payload: asset });
          }}
        />
      </Grid>
    </Grid>
  );
};

export default InvestAssets;
