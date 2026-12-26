import { AccountBalance, Add, Close, InfoOutlined } from '@mui/icons-material';
import {
  alpha,
  Box,
  Divider,
  LinearProgress,
  Autocomplete,
  ListItemText,
  Popover,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  useTheme,
} from '@mui/material';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { DatePicker } from '@mui/x-date-pickers';
import dayjs, { Dayjs } from 'dayjs';
import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { NumericFormat } from 'react-number-format';
import { CURRENCIES } from '../../consts/Currency.ts';
import { useLoading } from '../../providers/LoadingProvider.tsx';
import {
  AlertSeverity,
  useSnackbar,
} from '../../providers/SnackbarProvider.tsx';
import { useUserData } from '../../providers/UserProvider.tsx';
import { useGetAccounts } from '../../services/account/accountHooks.ts';
import { Account } from '../../services/auth/authServices.ts';
import { CategoryIcon } from '../../services/category/categoryIcons.tsx';
import { useCreateGoal, useUpdateGoal } from '../../services/goal/goalHooks.ts';
import { Goal, UpdateGoalRequest } from '../../services/goal/goalServices.ts';
import { useFormatNumberAsCurrency } from '../../utils/textHooks.ts';
import {
  compareGoalFundingOrder,
  DEFAULT_GOAL_ICON_KEY,
  GoalAppearancePicker,
  getGoalColorGradient,
  getGoalIconKey,
  useGoalColors,
} from './goalAppearance.tsx';

type FundingType = 'absolute' | 'relative';

type FundingAccountInput = {
  accountId: number;
  funding_type: FundingType;
  funding_amount: number | '';
};

type UiState = {
  isLoading: boolean;
  nameInput: string;
  descriptionInput: string;
  priorityInput: number | '';
  amountInput: number | '';
  dueDateInput: Dayjs | null;
  // null: not changed in this form, so the saved value (or the default) stays
  iconInput: string | null;
  colorInput: string | null;
  fundingAccounts: FundingAccountInput[];
};

const enum StateActionType {
  RequestStarted,
  RequestSuccess,
  RequestError,
  NameUpdated,
  DescriptionUpdated,
  PriorityUpdated,
  AmountUpdated,
  DueDateUpdated,
  IconUpdated,
  ColorUpdated,
  AddFundingAccount,
  RemoveFundingAccount,
  UpdateFundingAccount,
}

type StateAction =
  | { type: StateActionType.RequestStarted }
  | { type: StateActionType.RequestSuccess }
  | { type: StateActionType.RequestError }
  | { type: StateActionType.NameUpdated; payload: string }
  | { type: StateActionType.DescriptionUpdated; payload: string }
  | { type: StateActionType.PriorityUpdated; payload: number | '' }
  | { type: StateActionType.AmountUpdated; payload: number | '' }
  | { type: StateActionType.DueDateUpdated; payload: Dayjs | null }
  | { type: StateActionType.IconUpdated; payload: string }
  | { type: StateActionType.ColorUpdated; payload: string }
  | { type: StateActionType.AddFundingAccount; payload: number }
  | { type: StateActionType.RemoveFundingAccount; payload: number }
  | {
      type: StateActionType.UpdateFundingAccount;
      payload: {
        index: number;
        field: 'funding_type' | 'funding_amount';
        value: FundingType | number | '';
      };
    };

const createInitialState = (args: { goal: Goal | undefined }): UiState => ({
  isLoading: false,
  nameInput: args.goal?.name ?? '',
  descriptionInput: args.goal?.description ?? '',
  priorityInput: args.goal?.priority ?? 1,
  amountInput: args.goal?.amount ?? '',
  dueDateInput:
    args.goal?.due_date != null ? dayjs.unix(args.goal.due_date) : null,
  iconInput: null,
  colorInput: null,
  fundingAccounts:
    args.goal?.funding_accounts.map((fa) => ({
      accountId: fa.account_id,
      funding_type: fa.funding_type,
      funding_amount: fa.funding_amount,
    })) ?? [],
});

const reduceState = (prevState: UiState, action: StateAction): UiState => {
  switch (action.type) {
    case StateActionType.RequestStarted:
      return { ...prevState, isLoading: true };
    case StateActionType.RequestSuccess:
    case StateActionType.RequestError:
      return { ...prevState, isLoading: false };
    case StateActionType.NameUpdated:
      return { ...prevState, nameInput: action.payload };
    case StateActionType.DescriptionUpdated:
      return { ...prevState, descriptionInput: action.payload };
    case StateActionType.PriorityUpdated:
      return { ...prevState, priorityInput: action.payload };
    case StateActionType.AmountUpdated:
      return { ...prevState, amountInput: action.payload };
    case StateActionType.DueDateUpdated:
      return { ...prevState, dueDateInput: action.payload };
    case StateActionType.IconUpdated:
      return { ...prevState, iconInput: action.payload };
    case StateActionType.ColorUpdated:
      return { ...prevState, colorInput: action.payload };
    case StateActionType.AddFundingAccount:
      return {
        ...prevState,
        fundingAccounts: [
          ...prevState.fundingAccounts,
          {
            accountId: action.payload,
            funding_type: 'absolute',
            funding_amount: '',
          },
        ],
      };
    case StateActionType.RemoveFundingAccount:
      return {
        ...prevState,
        fundingAccounts: prevState.fundingAccounts.filter(
          (_, i) => i !== action.payload,
        ),
      };
    case StateActionType.UpdateFundingAccount: {
      const { index, field, value } = action.payload;
      const updated = [...prevState.fundingAccounts];
      updated[index] = { ...updated[index], [field]: value };

      // Start a share of the balance at 100%
      if (
        field === 'funding_type' &&
        value === 'relative' &&
        prevState.fundingAccounts[index].funding_type !== 'relative'
      ) {
        updated[index].funding_amount = 100;
      }

      return { ...prevState, fundingAccounts: updated };
    }
  }
};

type FundingPreview = {
  configured: number;
  gives: number;
  earlierGoals: string[];
};

/**
 * What each account would give this goal, as the API works it out: goals that come first take
 * their money from an account before this one does, and the goal never takes more than its target.
 */
const previewFunding = (
  fundingAccounts: FundingAccountInput[],
  accounts: Map<number, Account>,
  earlierGoals: Goal[],
  target: number,
): FundingPreview[] => {
  let remaining = Math.max(0, target);
  return fundingAccounts.map((fa) => {
    const balance = Math.max(0, accounts.get(fa.accountId)?.balance ?? 0);
    const value = fa.funding_amount === '' ? 0 : fa.funding_amount;
    const configured =
      fa.funding_type === 'relative' ? (balance * value) / 100 : value;
    const usedBy = earlierGoals
      .map((goal) => ({
        name: goal.name,
        amount:
          goal.funding_accounts.find(
            (other) => other.account_id === fa.accountId,
          )?.current_funding ?? 0,
      }))
      .filter((use) => use.amount > 0);
    const available = Math.max(
      0,
      balance - usedBy.reduce((total, use) => total + use.amount, 0),
    );
    const wanted = Math.min(configured, remaining);
    const gives = Math.min(wanted, available);
    remaining -= gives;
    return {
      configured,
      gives,
      // Set only when goals that come first leave this account short
      earlierGoals: gives < wanted ? usedBy.map((use) => use.name) : [],
    };
  });
};

type Props = {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onNegativeClick: () => void;
  onDeleteClick?: () => void;
  goal: Goal | undefined;
  allGoals: Goal[];
};

const Section = ({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) => {
  const theme = useTheme();
  return (
    <Box
      component="section"
      sx={{
        mt: 3,
        p: { xs: 2, sm: 2.5 },
        borderRadius: 3,
        border: `1px solid ${theme.palette.divider}`,
        bgcolor: alpha(theme.palette.text.primary, 0.035),
      }}
    >
      <Box sx={{ mb: 2 }}>
        <Typography variant="subtitle1" fontWeight={600}>
          {title}
        </Typography>
        {hint && (
          <Typography variant="body2" color="text.secondary">
            {hint}
          </Typography>
        )}
      </Box>
      {children}
    </Box>
  );
};

const AddEditGoalDialog = (props: Props) => {
  const isEditForm = props.goal !== undefined;

  const theme = useTheme();
  const loader = useLoading();
  const snackbar = useSnackbar();
  const { t, i18n } = useTranslation();
  const { userSessionData } = useUserData();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const currencySymbol =
    CURRENCIES[userSessionData?.currency ?? '']?.symbol ?? '€';

  const createGoalRequest = useCreateGoal();
  const updateGoalRequest = useUpdateGoal();
  const getAccountsRequest = useGetAccounts();

  const [state, dispatch] = useReducer(
    reduceState,
    { goal: props.goal },
    createInitialState,
  );
  const [pickerAnchor, setPickerAnchor] = useState<HTMLElement | null>(null);
  const accountSearchRef = useRef<HTMLInputElement>(null);
  const [accountMenuAnchor, setAccountMenuAnchor] =
    useState<HTMLElement | null>(null);

  // Icons and colours need an API that knows them. An older API returns goals without them.
  const supportsAppearance = props.goal
    ? props.goal.icon_key !== undefined
    : props.allGoals.length === 0 ||
      props.allGoals.some((goal) => goal.icon_key !== undefined);

  const iconKey =
    state.iconInput ??
    (props.goal ? getGoalIconKey(props.goal) : DEFAULT_GOAL_ICON_KEY);
  const colorGradient =
    state.colorInput ?? (props.goal ? getGoalColorGradient(props.goal) : null);
  const colors = useGoalColors(colorGradient);
  const newGoalTint = theme.palette.primary.main;
  const badgeTint = colorGradient ? colors.tint : newGoalTint;

  const accountsById = useMemo(
    () =>
      new Map(
        (getAccountsRequest.data ?? []).map((account) => [
          Number(account.account_id),
          account,
        ]),
      ),
    [getAccountsRequest.data],
  );

  // Goals that aren't archived, with this one placed by the priority typed in the form
  const ordering = useMemo(() => {
    const priority = state.priorityInput === '' ? 0 : state.priorityInput;
    const others = props.allGoals.filter(
      (goal) =>
        !goal.is_archived &&
        String(goal.goal_id) !== String(props.goal?.goal_id),
    );
    const comesBefore = (other: Goal) =>
      props.goal
        ? compareGoalFundingOrder(other, {
            priority,
            goal_id: props.goal.goal_id,
          }) < 0
        : other.priority >= priority;
    const earlier = others.filter(comesBefore);
    const isCountedHere = !props.goal?.is_archived;
    return {
      earlier,
      position: earlier.length + 1,
      total: others.length + (isCountedHere ? 1 : 0),
      hasTie: others.some((goal) => goal.priority === priority),
      isCountedHere,
    };
  }, [props.allGoals, props.goal, state.priorityInput]);

  const hasPosition = state.priorityInput !== '' && ordering.isCountedHere;
  const positionLabel = t('goals.position', {
    count: ordering.position,
    ordinal: true,
  });

  const target = state.amountInput === '' ? 0 : state.amountInput;
  const preview = useMemo(
    () =>
      previewFunding(
        state.fundingAccounts,
        accountsById,
        ordering.earlier,
        target,
      ),
    [state.fundingAccounts, accountsById, ordering.earlier, target],
  );
  const covered = preview.reduce((total, row) => total + row.gives, 0);
  const coveredPercentage =
    target > 0 ? Math.min(100, (covered / target) * 100) : 0;
  const limitedRowIndex = preview.findIndex(
    (row) => row.earlierGoals.length > 0,
  );

  const monthlyHelper = useMemo(() => {
    if (!state.dueDateInput?.isValid()) return t('goals.dueDateEmptyHelp');
    if (target <= 0) return ' ';
    const missing = target - covered;
    if (missing <= 0) return t('goals.dueDateCovered');
    const months = Math.max(
      1,
      Math.ceil(state.dueDateInput.diff(dayjs(), 'month', true)),
    );
    return t('goals.monthlyToReach', {
      amount: formatNumberAsCurrency.invoke(Math.ceil(missing / months)),
    });
  }, [state.dueDateInput, target, covered, formatNumberAsCurrency, t]);

  const validateFundingAccount = (fa: FundingAccountInput): string | null => {
    if (fa.funding_amount === '') return null;
    const amount = fa.funding_amount;
    if (fa.funding_type === 'relative') {
      if (amount < 0 || amount > 100) {
        return t('goals.percentageMustBeBetween0And100');
      }
    } else {
      if (amount < 0) return t('goals.amountMustBePositive');
      if (amount > target) return t('goals.amountCannotExceedGoal');
    }
    return null;
  };

  const isFormValid = useMemo(() => {
    if (!state.nameInput.trim()) return false;
    if (!state.amountInput || state.amountInput <= 0) return false;
    if (!state.priorityInput || state.priorityInput < 1) return false;
    if (state.dueDateInput && !state.dueDateInput.isValid()) return false;
    return state.fundingAccounts.every(
      (fa) =>
        fa.funding_amount !== '' &&
        fa.funding_amount > 0 &&
        validateFundingAccount(fa) === null,
    );
  }, [state]);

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
    if (createGoalRequest.isError || updateGoalRequest.isError) {
      dispatch({ type: StateActionType.RequestError });
      snackbar.showSnackbar(
        t('common.somethingWentWrongTryAgain'),
        AlertSeverity.ERROR,
      );
    }
  }, [createGoalRequest.isError, updateGoalRequest.isError]);

  // Success
  useEffect(() => {
    if (!createGoalRequest.data && !updateGoalRequest.data) return;
    dispatch({ type: StateActionType.RequestSuccess });
    setTimeout(() => {
      props.onSuccess();
    }, 0);
  }, [createGoalRequest.data, updateGoalRequest.data]);

  const save = (isArchived: boolean) => {
    if (!isFormValid) {
      snackbar.showSnackbar(
        t('common.fillAllFieldsTryAgain'),
        AlertSeverity.ERROR,
      );
      return;
    }

    const request: UpdateGoalRequest = {
      name: state.nameInput,
      description: state.descriptionInput,
      priority: state.priorityInput as number,
      amount: state.amountInput as number,
      due_date: state.dueDateInput?.isValid()
        ? state.dueDateInput.unix()
        : null,
      // Only send what was changed here, so an untouched goal keeps its automatic colour
      ...(state.iconInput !== null ? { icon_key: state.iconInput } : {}),
      ...(state.colorInput !== null
        ? { color_gradient: state.colorInput }
        : {}),
      funding_accounts: state.fundingAccounts.map((fa) => ({
        account_id: fa.accountId,
        funding_type: fa.funding_type,
        funding_amount: fa.funding_amount as number,
      })),
    };

    dispatch({ type: StateActionType.RequestStarted });

    if (isEditForm && props.goal) {
      updateGoalRequest.mutate({
        goalId: props.goal.goal_id,
        request: { ...request, is_archived: isArchived },
      });
    } else {
      createGoalRequest.mutate(request);
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save(props.goal?.is_archived ?? false);
  };

  const unusedAccounts = (getAccountsRequest.data ?? []).filter(
    (account) =>
      !state.fundingAccounts.some(
        (fa) => fa.accountId === Number(account.account_id),
      ),
  );

  const addAccountButton = (variant: 'text' | 'outlined') => (
    <Button
      variant={variant}
      startIcon={<Add />}
      onClick={(event) => setAccountMenuAnchor(event.currentTarget)}
      disabled={!getAccountsRequest.data}
    >
      {t('goals.addAccount')}
    </Button>
  );

  const limitedRow =
    limitedRowIndex >= 0 ? state.fundingAccounts[limitedRowIndex] : undefined;

  return (
    <Dialog
      fullWidth
      maxWidth="md"
      open={props.isOpen}
      onClose={props.onClose}
      slotProps={{
        paper: {
          component: 'form',
          onSubmit: handleSubmit,
        },
      }}
    >
      <DialogTitle>
        {t(isEditForm ? 'goals.editGoalTitle' : 'goals.newGoalTitle')}
      </DialogTitle>
      <DialogContent>
        {/* What it is */}
        <Stack direction="row" gap={2} alignItems="flex-start" sx={{ pt: 1 }}>
          <IconButton
            onClick={(event) => setPickerAnchor(event.currentTarget)}
            disabled={!supportsAppearance}
            aria-label={t('goals.changeIconAndColour')}
            sx={{
              width: 72,
              height: 72,
              borderRadius: 4,
              flexShrink: 0,
              bgcolor: `color-mix(in srgb, ${badgeTint} 22%, ${theme.palette.background.paper})`,
              color: `color-mix(in srgb, ${badgeTint} 50%, ${theme.palette.text.primary})`,
              '&:hover': {
                bgcolor: `color-mix(in srgb, ${badgeTint} 30%, ${theme.palette.background.paper})`,
              },
              '&.Mui-disabled': {
                color: `color-mix(in srgb, ${badgeTint} 50%, ${theme.palette.text.primary})`,
              },
            }}
          >
            <CategoryIcon iconKey={iconKey} sx={{ fontSize: 34 }} />
          </IconButton>
          <Stack sx={{ flex: 1, minWidth: 0 }} gap={2}>
            <TextField
              required
              fullWidth
              autoFocus={!isEditForm}
              id="name"
              label={t('goals.name')}
              value={state.nameInput}
              onChange={(e) =>
                dispatch({
                  type: StateActionType.NameUpdated,
                  payload: e.target.value,
                })
              }
            />
            <TextField
              fullWidth
              id="description"
              label={t('goals.descriptionOptional')}
              value={state.descriptionInput}
              onChange={(e) =>
                dispatch({
                  type: StateActionType.DescriptionUpdated,
                  payload: e.target.value,
                })
              }
            />
          </Stack>
        </Stack>

        {/* How much, by when and in which order */}
        <Section title={t('goals.target')}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            gap={2}
            alignItems="flex-start"
          >
            <NumericFormat
              required
              fullWidth
              id="amount"
              name="amount"
              label={t('goals.amount')}
              value={state.amountInput}
              variant="outlined"
              customInput={TextField}
              decimalScale={2}
              fixedDecimalScale
              thousandSeparator
              onFocus={(event) => event.target.select()}
              onValueChange={(values) =>
                dispatch({
                  type: StateActionType.AmountUpdated,
                  payload: values.floatValue ?? '',
                })
              }
              slotProps={{
                htmlInput: { min: 0 },
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      {currencySymbol}
                    </InputAdornment>
                  ),
                },
              }}
              sx={{ flex: 1 }}
            />
            <DatePicker
              label={t('goals.dueDateOptional')}
              value={state.dueDateInput}
              onChange={(newValue) =>
                dispatch({
                  type: StateActionType.DueDateUpdated,
                  payload: newValue,
                })
              }
              format="DD/MM/YYYY"
              sx={{ flex: 1, width: '100%' }}
              slotProps={{
                textField: { helperText: monthlyHelper },
                field: { clearable: true },
              }}
            />
            <TextField
              required
              fullWidth
              id="priority"
              type="number"
              label={t('goals.priority')}
              value={state.priorityInput}
              onChange={(e) =>
                dispatch({
                  type: StateActionType.PriorityUpdated,
                  payload: e.target.value === '' ? '' : Number(e.target.value),
                })
              }
              helperText={
                hasPosition
                  ? t('goals.priorityPositionShort', {
                      position: positionLabel,
                      total: ordering.total,
                    })
                  : t('goals.priorityHelperShort')
              }
              slotProps={{
                htmlInput: { min: 1, step: 1 },
                formHelperText: {
                  sx: {
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  },
                },
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip
                        title={
                          hasPosition
                            ? `${t('goals.priorityPosition', {
                                priority: state.priorityInput,
                                position: positionLabel,
                                total: ordering.total,
                              })} ${t('goals.priorityTie')}`
                            : `${t('goals.priorityHelperShort')} ${t('goals.priorityTie')}`
                        }
                      >
                        <InfoOutlined
                          tabIndex={0}
                          aria-label={t('goals.priorityHelp')}
                          sx={{ color: 'text.secondary', fontSize: 20 }}
                        />
                      </Tooltip>
                    </InputAdornment>
                  ),
                },
              }}
              sx={{ flex: 1 }}
            />
          </Stack>
        </Section>

        {/* Where the money comes from */}
        <Section
          title={t('goals.paidFrom')}
          hint={t('goals.paidFromHint', { currency: currencySymbol })}
        >
          {state.fundingAccounts.length === 0 ? (
            <Box
              sx={{
                border: `1px dashed ${theme.palette.divider}`,
                borderRadius: 3,
                p: 3,
                textAlign: 'center',
              }}
            >
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mb: 1.5 }}
              >
                {t('goals.noAccountsYet')}
              </Typography>
              {addAccountButton('outlined')}
            </Box>
          ) : (
            <>
              {state.fundingAccounts.map((fa, index) => {
                const account = accountsById.get(fa.accountId);
                const error = validateFundingAccount(fa);
                return (
                  <Box key={fa.accountId}>
                    {index > 0 && <Divider />}
                    <Stack
                      direction="row"
                      alignItems="center"
                      flexWrap={{ xs: 'wrap', sm: 'nowrap' }}
                      columnGap={2}
                      rowGap={1}
                      sx={{ py: 1.25 }}
                    >
                      <Box
                        sx={{
                          width: 40,
                          height: 40,
                          borderRadius: '50%',
                          display: 'grid',
                          placeItems: 'center',
                          bgcolor: alpha(theme.palette.primary.main, 0.1),
                          color: 'primary.main',
                          flexShrink: 0,
                        }}
                      >
                        <AccountBalance fontSize="small" />
                      </Box>
                      <Box sx={{ flex: 1, minWidth: 140 }}>
                        <Typography variant="body1" noWrap>
                          {account?.name ??
                            t('goals.accountFallback', { id: fa.accountId })}
                        </Typography>
                        {account && (
                          <Typography variant="caption" color="text.secondary">
                            {t('goals.accountBalance', {
                              balance: formatNumberAsCurrency.invoke(
                                account.balance,
                              ),
                            })}
                          </Typography>
                        )}
                      </Box>
                      <ToggleButtonGroup
                        size="small"
                        exclusive
                        color="primary"
                        value={fa.funding_type}
                        onChange={(_, value: FundingType | null) => {
                          if (value === null) return;
                          dispatch({
                            type: StateActionType.UpdateFundingAccount,
                            payload: { index, field: 'funding_type', value },
                          });
                        }}
                      >
                        <ToggleButton
                          value="absolute"
                          aria-label={t('goals.fundingTypeAbsolute')}
                          sx={{ px: 1.5 }}
                        >
                          {currencySymbol}
                        </ToggleButton>
                        <ToggleButton
                          value="relative"
                          aria-label={t('goals.shareOfBalance')}
                          sx={{ px: 1.5 }}
                        >
                          %
                        </ToggleButton>
                      </ToggleButtonGroup>
                      <NumericFormat
                        required
                        size="small"
                        customInput={TextField}
                        value={fa.funding_amount}
                        decimalScale={2}
                        fixedDecimalScale={fa.funding_type === 'absolute'}
                        thousandSeparator
                        error={!!error}
                        title={error ?? undefined}
                        aria-label={
                          fa.funding_type === 'absolute'
                            ? t('goals.fundingAmount')
                            : t('goals.fundingPercentage')
                        }
                        onFocus={(event) => event.target.select()}
                        onValueChange={(values) =>
                          dispatch({
                            type: StateActionType.UpdateFundingAccount,
                            payload: {
                              index,
                              field: 'funding_amount',
                              value: values.floatValue ?? '',
                            },
                          })
                        }
                        sx={{ width: 130 }}
                        slotProps={{
                          input: {
                            endAdornment: (
                              <InputAdornment position="end">
                                {fa.funding_type === 'relative'
                                  ? '%'
                                  : currencySymbol}
                              </InputAdornment>
                            ),
                            sx: { '& input': { textAlign: 'right' } },
                          },
                        }}
                      />
                      <Typography
                        variant="body2"
                        fontWeight={600}
                        sx={{ minWidth: 90, textAlign: 'right' }}
                      >
                        {formatNumberAsCurrency.invoke(preview[index].gives)}
                      </Typography>
                      <IconButton
                        size="small"
                        aria-label={t('goals.removeAccount')}
                        onClick={() =>
                          dispatch({
                            type: StateActionType.RemoveFundingAccount,
                            payload: index,
                          })
                        }
                      >
                        <Close fontSize="small" />
                      </IconButton>
                    </Stack>
                    {error && (
                      <Typography
                        variant="caption"
                        color="error"
                        sx={{
                          display: 'block',
                          textAlign: 'right',
                          mt: -0.5,
                          mb: 1,
                        }}
                      >
                        {error}
                      </Typography>
                    )}
                  </Box>
                );
              })}
              <Box sx={{ mt: 1 }}>{addAccountButton('text')}</Box>
              <Box
                sx={{
                  mt: 2,
                  p: 2,
                  borderRadius: 3,
                  bgcolor: alpha(theme.palette.primary.main, 0.06),
                }}
              >
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  gap={2}
                  sx={{ mb: 1 }}
                >
                  <Typography variant="body2">
                    <Trans
                      i18nKey="goals.coversOfTarget"
                      values={{
                        covered: formatNumberAsCurrency.invoke(covered),
                        target: formatNumberAsCurrency.invoke(target),
                      }}
                      components={{ b: <strong /> }}
                    />
                  </Typography>
                  <Typography variant="body2" fontWeight={600}>
                    {Math.floor(coveredPercentage)}%
                  </Typography>
                </Stack>
                <LinearProgress
                  variant="determinate"
                  value={coveredPercentage}
                  sx={{ height: 8, borderRadius: 4 }}
                />
                {limitedRow && (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block', mt: 1 }}
                  >
                    {t('goals.coverageLimited', {
                      count: preview[limitedRowIndex].earlierGoals.length,
                      account:
                        accountsById.get(limitedRow.accountId)?.name ??
                        t('goals.accountFallback', {
                          id: limitedRow.accountId,
                        }),
                      gives: formatNumberAsCurrency.invoke(
                        preview[limitedRowIndex].gives,
                      ),
                      share: formatNumberAsCurrency.invoke(
                        preview[limitedRowIndex].configured,
                      ),
                      goals: new Intl.ListFormat(i18n.language, {
                        type: 'conjunction',
                      }).format(preview[limitedRowIndex].earlierGoals),
                    })}
                  </Typography>
                )}
              </Box>
            </>
          )}
        </Section>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2, flexWrap: 'wrap', gap: 1 }}>
        {isEditForm && (
          <Button
            color="inherit"
            onClick={() => save(!props.goal?.is_archived)}
            disabled={!isFormValid}
          >
            {t(props.goal?.is_archived ? 'goals.unarchive' : 'goals.archive')}
          </Button>
        )}
        {isEditForm && props.onDeleteClick && (
          <Button color="inherit" onClick={props.onDeleteClick}>
            {t('common.delete')}
          </Button>
        )}
        <Box sx={{ flex: 1 }} />
        <Button onClick={props.onNegativeClick}>{t('common.cancel')}</Button>
        <Button variant="contained" type="submit" disabled={!isFormValid}>
          {t(isEditForm ? 'goals.save' : 'goals.addGoalButton')}
        </Button>
      </DialogActions>

      <Popover
        open={accountMenuAnchor !== null}
        anchorEl={accountMenuAnchor}
        onClose={() => setAccountMenuAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{
          // The popover focuses itself when it opens, so move focus to the search box after that
          transition: { onEntered: () => accountSearchRef.current?.focus() },
          paper: { sx: { width: 340, maxWidth: 'calc(100vw - 32px)', p: 1.5 } },
        }}
      >
        <Autocomplete
          open
          disablePortal
          autoHighlight
          options={unusedAccounts}
          getOptionLabel={(account) => account.name}
          noOptionsText={
            unusedAccounts.length === 0
              ? t('goals.noMoreAccounts')
              : t('goals.noAccountsFound')
          }
          onChange={(_, account) => {
            if (!account) return;
            dispatch({
              type: StateActionType.AddFundingAccount,
              payload: Number(account.account_id),
            });
            setAccountMenuAnchor(null);
          }}
          renderOption={(optionProps, account) => {
            const { key, ...rest } = optionProps;
            return (
              <li key={key} {...rest}>
                <ListItemText
                  primary={account.name}
                  secondary={formatNumberAsCurrency.invoke(account.balance)}
                />
              </li>
            );
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              inputRef={accountSearchRef}
              size="small"
              placeholder={t('goals.searchAccounts')}
            />
          )}
          slotProps={{
            popper: {
              sx: {
                position: 'static !important',
                transform: 'none !important',
              },
            },
            paper: { elevation: 0 },
            listbox: { sx: { maxHeight: 300 } },
          }}
        />
      </Popover>

      <GoalAppearancePicker
        anchorEl={pickerAnchor}
        onClose={() => setPickerAnchor(null)}
        iconKey={iconKey}
        colorGradient={colorGradient ?? ''}
        onIconChange={(value) =>
          dispatch({ type: StateActionType.IconUpdated, payload: value })
        }
        onColorChange={(value) =>
          dispatch({ type: StateActionType.ColorUpdated, payload: value })
        }
      />
    </Dialog>
  );
};

export default AddEditGoalDialog;
