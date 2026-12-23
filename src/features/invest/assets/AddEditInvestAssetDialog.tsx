import {
  Alert,
  DialogContent,
  Divider,
  FormControlLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  Typography,
} from '@mui/material';
import { useLoading } from '../../../providers/LoadingProvider.tsx';
import {
  AlertSeverity,
  useSnackbar,
} from '../../../providers/SnackbarProvider.tsx';
import { Trans, useTranslation } from 'react-i18next';
import React, { useEffect, useReducer } from 'react';
import {
  AssetType,
  AssetValuationMode,
  InvestAsset,
} from '../../../services/invest/investServices.ts';
import {
  useAddAsset,
  useEditAsset,
  useGetCashValuationPreview,
} from '../../../services/invest/investHooks.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import Grid from '@mui/material/Grid';
import InputAdornment from '@mui/material/InputAdornment';
import {
  AccountBalanceWalletOutlined,
  Business,
  ConfirmationNumber,
  Edit,
  Folder,
  ReceiptLong,
  Send,
  Undo,
} from '@mui/icons-material';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import DialogActions from '@mui/material/DialogActions';
import { useGetLocalizedAssetType } from '../InvestUtilHooks.ts';

type UiState = {
  isLoading: boolean;
  nameInput: string;
  brokerInput: string;
  tickerInput: string;
  typeInput?: AssetType;
  valuationModeInput: AssetValuationMode;
};

const enum StateActionType {
  RequestStarted,
  RequestSuccess,
  RequestError,
  NameUpdated,
  BrokerUpdated,
  TickerUpdated,
  TypeUpdated,
  ValuationModeUpdated,
}

type StateAction =
  | { type: StateActionType.RequestStarted }
  | { type: StateActionType.RequestSuccess }
  | { type: StateActionType.RequestError }
  | { type: StateActionType.NameUpdated; payload: string }
  | { type: StateActionType.BrokerUpdated; payload: string }
  | { type: StateActionType.TickerUpdated; payload: string }
  | { type: StateActionType.TypeUpdated; payload: AssetType }
  | {
      type: StateActionType.ValuationModeUpdated;
      payload: AssetValuationMode;
    };

const createInitialState = (args: {
  asset: InvestAsset | undefined;
}): UiState => {
  return {
    isLoading: false,
    nameInput: args.asset?.name ?? '',
    brokerInput: args.asset?.broker ?? '',
    tickerInput: args.asset?.ticker ?? '',
    typeInput: args.asset?.type,
    valuationModeInput: args.asset?.valuation_mode ?? 'manual',
  };
};

const reduceState = (prevState: UiState, action: StateAction): UiState => {
  switch (action.type) {
    case StateActionType.RequestStarted:
      return {
        ...prevState,
        isLoading: true,
      };
    case StateActionType.RequestSuccess:
    case StateActionType.RequestError:
      return {
        ...prevState,
        isLoading: false,
      };
    case StateActionType.NameUpdated:
      return {
        ...prevState,
        nameInput: action.payload,
      };
    case StateActionType.BrokerUpdated:
      return {
        ...prevState,
        brokerInput: action.payload,
      };
    case StateActionType.TickerUpdated:
      return {
        ...prevState,
        tickerInput: action.payload,
      };
    case StateActionType.TypeUpdated:
      return {
        ...prevState,
        typeInput: action.payload,
      };
    case StateActionType.ValuationModeUpdated:
      return {
        ...prevState,
        valuationModeInput: action.payload,
      };
  }
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onNegativeClick: () => void;
  asset: InvestAsset | undefined;
  /** Called instead of onSuccess when an existing asset with transactions was switched to cash-like. */
  onCashModeEnabled?: (asset: InvestAsset) => void;
};

const AddEditInvestAssetDialog = (props: Props) => {
  const isEditForm = props.asset !== null;

  const loader = useLoading();
  const snackbar = useSnackbar();
  const { t } = useTranslation();

  const addAssetRequest = useAddAsset();
  const editAssetRequest = useEditAsset();
  const getLocalizedAssetType = useGetLocalizedAssetType();
  const formatCurrency = useFormatNumberAsCurrency();

  const [state, dispatch] = useReducer(
    reduceState,
    {
      asset: props.asset,
    },
    createInitialState,
  );

  const isSwitchingToCash =
    props.asset != null &&
    props.asset.valuation_mode !== 'cash' &&
    state.valuationModeInput === 'cash';
  const cashPreview = useGetCashValuationPreview(
    props.asset?.asset_id,
    false,
    isSwitchingToCash,
  );
  const cashValueToday = isSwitchingToCash
    ? cashPreview.data?.current_value
    : null;

  // Loading
  useEffect(() => {
    if (state.isLoading) {
      loader.showLoading();
    } else {
      loader.hideLoading();
    }
  }, [state.isLoading]);

  // Error
  useEffect(() => {
    if (addAssetRequest.isError || editAssetRequest.isError) {
      dispatch({ type: StateActionType.RequestError });
      snackbar.showSnackbar(
        t('common.somethingWentWrongTryAgain'),
        AlertSeverity.ERROR,
      );
    }
  }, [addAssetRequest.isError, editAssetRequest.isError]);

  // Success
  useEffect(() => {
    if (!addAssetRequest.data && !editAssetRequest.data) return;
    dispatch({
      type: StateActionType.RequestSuccess,
    });
    const hasHistory = (cashPreview.data?.months.length ?? 0) > 0;
    setTimeout(() => {
      if (
        isSwitchingToCash &&
        hasHistory &&
        props.asset &&
        props.onCashModeEnabled
      ) {
        props.onCashModeEnabled(props.asset);
      } else {
        props.onSuccess();
      }
    }, 0);
  }, [addAssetRequest.data, editAssetRequest.data]);

  return (
    <Dialog
      fullWidth
      maxWidth="md"
      open={props.isOpen}
      onClose={props.onClose}
      slotProps={{
        paper: {
          component: 'form',
          onSubmit: (event: React.FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            dispatch({ type: StateActionType.RequestStarted });
            if (isEditForm && props.asset) {
              // Update
              editAssetRequest.mutate({
                name: state.nameInput,
                broker: state.brokerInput,
                ticker: state.tickerInput,
                type: state.typeInput as AssetType,
                valuation_mode: state.valuationModeInput,
                asset_id: props.asset!.asset_id,
              });
            } else {
              // Create
              addAssetRequest.mutate({
                name: state.nameInput,
                broker: state.brokerInput,
                ticker: state.tickerInput,
                type: state.typeInput as AssetType,
                valuation_mode: state.valuationModeInput,
              });
            }
          },
        },
      }}
    >
      <DialogTitle>
        <Grid
          size={{
            xs: 12,
            md: 10,
          }}
        >
          <Trans
            i18nKey={
              isEditForm
                ? 'investments.editAssetModalTitle'
                : 'investments.addNewAssetModalTitle'
            }
            values={{
              name: props.asset?.name,
            }}
          />
        </Grid>
      </DialogTitle>
      <DialogContent>
        <Grid container spacing={2} rowSpacing={2}>
          <Grid
            size={{
              xs: 12,
              md: 8,
            }}
          >
            {/* Name */}
            <TextField
              required
              margin="dense"
              id="name"
              name="name"
              value={state.nameInput || ''}
              onChange={(e) =>
                dispatch({
                  type: StateActionType.NameUpdated,
                  payload: e.target.value,
                })
              }
              label={t('investments.name')}
              fullWidth
              variant="outlined"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <AccountBalanceWalletOutlined />
                  </InputAdornment>
                ),
              }}
            />
          </Grid>
          <Grid
            size={{
              xs: 12,
              md: 4,
            }}
          >
            {/* Ticker */}
            <TextField
              required
              margin="dense"
              id="ticker"
              name="ticker"
              value={state.tickerInput || ''}
              onChange={(e) =>
                dispatch({
                  type: StateActionType.TickerUpdated,
                  payload: e.target.value,
                })
              }
              label={t('investments.ticker')}
              fullWidth
              variant="outlined"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <ConfirmationNumber />
                  </InputAdornment>
                ),
              }}
            />
          </Grid>
          {/* Type */}
          <Grid
            size={{
              xs: 12,
              md: 8,
            }}
          >
            <TextField
              select
              required
              margin="dense"
              id="type"
              name="type"
              value={state.typeInput}
              onChange={(e) =>
                dispatch({
                  type: StateActionType.TypeUpdated,
                  payload: e.target.value as AssetType,
                })
              }
              label={t('common.type')}
              fullWidth
              variant="outlined"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Folder />
                  </InputAdornment>
                ),
              }}
            >
              {Object.values(AssetType).map((type) => (
                <MenuItem key={type} value={type}>
                  {getLocalizedAssetType.invoke(type)}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid
            size={{
              xs: 12,
              md: 4,
            }}
          >
            {/* Broker */}
            <TextField
              required
              margin="dense"
              id="broker"
              name="broker"
              value={state.brokerInput || ''}
              onChange={(e) =>
                dispatch({
                  type: StateActionType.BrokerUpdated,
                  payload: e.target.value,
                })
              }
              label={t('investments.broker')}
              fullWidth
              variant="outlined"
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Business />
                  </InputAdornment>
                ),
              }}
            />
          </Grid>
          {/* Valuation */}
          <Grid size={12}>
            <Divider sx={{ mb: 2 }} />
            <Typography variant="subtitle1" id="valuation-mode-label">
              {t('investments.cashValuation.valuationTitle')}
            </Typography>
            <RadioGroup
              row
              aria-labelledby="valuation-mode-label"
              name="valuation_mode"
              value={state.valuationModeInput}
              onChange={(e) =>
                dispatch({
                  type: StateActionType.ValuationModeUpdated,
                  payload: e.target.value as AssetValuationMode,
                })
              }
            >
              <FormControlLabel
                value="manual"
                control={<Radio />}
                label={
                  <Stack direction="row" alignItems="center" spacing={0.75}>
                    <Edit fontSize="small" color="action" />
                    <span>{t('investments.cashValuation.modeManual')}</span>
                  </Stack>
                }
              />
              <FormControlLabel
                value="cash"
                control={<Radio />}
                label={
                  <Stack direction="row" alignItems="center" spacing={0.75}>
                    <ReceiptLong fontSize="small" color="action" />
                    <span>{t('investments.cashValuation.modeCash')}</span>
                  </Stack>
                }
              />
            </RadioGroup>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {state.valuationModeInput === 'cash'
                ? t('investments.cashValuation.modeCashHelp')
                : t('investments.cashValuation.modeManualHelp')}
            </Typography>
            {cashValueToday != null && (
              <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>
                {t('investments.cashValuation.valueTodayAlert', {
                  value: formatCurrency.invoke(cashValueToday),
                })}
              </Alert>
            )}
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ pr: 3 }}>
        <Button
          variant="outlined"
          startIcon={<Undo />}
          onClick={props.onNegativeClick}
        >
          {t('common.cancel')}
        </Button>
        <Button variant="contained" startIcon={<Send />} type="submit">
          {t(isEditForm ? 'common.edit' : 'common.add')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AddEditInvestAssetDialog;
