import {
  Alert,
  Avatar,
  Box,
  Card,
  CardActionArea,
  DialogContent,
  MenuItem,
  Stack,
  Typography,
  alpha,
  useTheme,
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
  RadioButtonChecked,
  RadioButtonUnchecked,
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
  const theme = useTheme();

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
                // Left out for an API that doesn't know about valuation modes yet.
                valuation_mode:
                  props.asset.valuation_mode !== undefined ||
                  state.valuationModeInput !== 'manual'
                    ? state.valuationModeInput
                    : undefined,
                asset_id: props.asset!.asset_id,
              });
            } else {
              // Create
              addAssetRequest.mutate({
                name: state.nameInput,
                broker: state.brokerInput,
                ticker: state.tickerInput,
                type: state.typeInput as AssetType,
                valuation_mode:
                  state.valuationModeInput !== 'manual'
                    ? state.valuationModeInput
                    : undefined,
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
            <Typography
              variant="subtitle1"
              id="valuation-mode-label"
              sx={{ mt: 1, fontWeight: 500 }}
            >
              {t('investments.cashValuation.valuationTitle')}
            </Typography>
            <Box role="radiogroup" aria-labelledby="valuation-mode-label">
              <Grid container spacing={2} sx={{ mt: 1 }}>
                {(
                  [
                    {
                      mode: 'manual',
                      icon: <Edit />,
                      title: t('investments.cashValuation.modeManual'),
                      description: t(
                        'investments.cashValuation.modeManualHelp',
                      ),
                    },
                    {
                      mode: 'cash',
                      icon: <ReceiptLong />,
                      title: t('investments.cashValuation.modeCash'),
                      description: t('investments.cashValuation.modeCashHelp'),
                    },
                  ] as const
                ).map((option) => {
                  const selected = state.valuationModeInput === option.mode;
                  return (
                    <Grid key={option.mode} size={{ xs: 12, sm: 6 }}>
                      <Card
                        variant="outlined"
                        sx={{
                          height: '100%',
                          borderColor: selected ? 'primary.main' : 'divider',
                          bgcolor: selected
                            ? alpha(theme.palette.primary.main, 0.08)
                            : 'transparent',
                          transition:
                            'border-color 120ms, background-color 120ms',
                        }}
                      >
                        <CardActionArea
                          role="radio"
                          aria-checked={selected}
                          sx={{
                            height: '100%',
                            p: 2,
                            display: 'flex',
                            alignItems: 'flex-start',
                            justifyContent: 'flex-start',
                          }}
                          onClick={() =>
                            dispatch({
                              type: StateActionType.ValuationModeUpdated,
                              payload: option.mode,
                            })
                          }
                        >
                          <Stack
                            direction="row"
                            spacing={1.5}
                            alignItems="flex-start"
                            sx={{ width: '100%' }}
                          >
                            <Avatar
                              sx={{
                                width: 36,
                                height: 36,
                                bgcolor: selected
                                  ? 'primary.main'
                                  : 'action.selected',
                                color: selected
                                  ? 'primary.contrastText'
                                  : 'text.secondary',
                              }}
                            >
                              {option.icon}
                            </Avatar>
                            <Box sx={{ flex: 1 }}>
                              <Typography
                                variant="subtitle2"
                                sx={{ fontWeight: 700 }}
                              >
                                {option.title}
                              </Typography>
                              <Typography
                                variant="body2"
                                color="text.secondary"
                              >
                                {option.description}
                              </Typography>
                            </Box>
                            {selected ? (
                              <RadioButtonChecked
                                color="primary"
                                fontSize="small"
                              />
                            ) : (
                              <RadioButtonUnchecked
                                color="action"
                                fontSize="small"
                              />
                            )}
                          </Stack>
                        </CardActionArea>
                      </Card>
                    </Grid>
                  );
                })}
              </Grid>
            </Box>
            {state.valuationModeInput === 'cash' && (
              <Typography
                variant="caption"
                color="text.secondary"
                component="p"
                sx={{ mt: 1 }}
              >
                {t('investments.cashValuation.typedWinsNote')}
              </Typography>
            )}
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
