import {
  Checkbox,
  FormControlLabel,
  FormGroup,
  Tab,
  Tabs,
  useTheme,
} from '@mui/material';
import { useLoading } from '../../providers/LoadingProvider.tsx';
import {
  AlertSeverity,
  useSnackbar,
} from '../../providers/SnackbarProvider.tsx';
import { useTranslation } from 'react-i18next';
import Paper from '@mui/material/Paper';
import Box from '@mui/material/Box';
import PageHeader from '../../components/PageHeader.tsx';
import Grid from '@mui/material/Grid';
import {
  useGetAccountPage,
  useRemoveAccount,
} from '../../services/account/accountHooks.ts';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Account,
  AccountStatus,
  AccountType,
} from '../../services/auth/authServices.ts';
import { GridColDef } from '@mui/x-data-grid';
import IconButton from '@mui/material/IconButton';
import {
  AddCircleOutline,
  Delete,
  Edit,
  Search,
  Sync,
} from '@mui/icons-material';
import Tooltip from '@mui/material/Tooltip';
import Stack from '@mui/material/Stack';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';
import GenericConfirmationDialog from '../../components/GenericConfirmationDialog.tsx';
import AddEditAccountDialog from './AddEditAccountDialog.tsx';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import { debounce } from 'lodash';
import MyFinTable from '../../components/MyFinTable.tsx';
import AccountIconBadge from '../../services/account/AccountIconBadge.tsx';
import Typography from '@mui/material/Typography';
import {
  useFormatNumberAsCurrency,
  useFormatStringAsCurrency,
} from '../../utils/textHooks.ts';
import UpdateToAssetValueDialog from './assetValue/UpdateToAssetValueDialog.tsx';

const tabTypes = [
  undefined,
  [
    AccountType.Checking,
    AccountType.Savings,
    AccountType.Meal,
    AccountType.Wallet,
  ],
  [AccountType.Credit],
  [AccountType.Investing],
  [AccountType.Other],
];

const Accounts = () => {
  const theme = useTheme();
  const loader = useLoading();
  const snackbar = useSnackbar();
  const { t } = useTranslation();

  const removeAccountRequest = useRemoveAccount();

  const [paginationModel, setPaginationModel] = useState({
    page: 0,
    pageSize: 20,
  });
  const [showInactive, setShowInactive] = useState(false);
  const [selectedTab, setSelectedTab] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [actionableAccount, setActionableAccount] = useState<Account | null>(
    null,
  );
  const [isRemoveDialogOpen, setRemoveDialogOpen] = useState(false);
  const [isAddEditAccountDialogOpen, setAddEditDialogOpen] = useState(false);
  const formatStringAsCurrency = useFormatStringAsCurrency();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const [updatingAccountId, setUpdatingAccountId] = useState<bigint | null>(
    null,
  );
  const debouncedSearchQuery = useMemo(
    () =>
      debounce((value: string) => {
        setSearchQuery(value);
        setPaginationModel((model) => ({ ...model, page: 0 }));
      }, 300),
    [],
  );
  useEffect(() => () => debouncedSearchQuery.cancel(), [debouncedSearchQuery]);

  const getAccountsRequest = useGetAccountPage({
    page: paginationModel.page,
    page_size: paginationModel.pageSize,
    search: searchQuery || undefined,
    types: tabTypes[selectedTab],
    include_inactive: showInactive,
  });
  const accounts = getAccountsRequest.data?.results ?? [];
  const anyFollowsAssets = accounts.some(
    (account) => account.follows_asset_value,
  );

  // Loading
  useEffect(() => {
    if (getAccountsRequest.isFetching || removeAccountRequest.isPending) {
      loader.showLoading();
    } else {
      loader.hideLoading();
    }
  }, [getAccountsRequest.isFetching, removeAccountRequest.isPending]);

  // Error
  useEffect(() => {
    if (getAccountsRequest.isError || removeAccountRequest.isError) {
      snackbar.showSnackbar(
        t('common.somethingWentWrongTryAgain'),
        AlertSeverity.ERROR,
      );
    }
  }, [getAccountsRequest.isError, removeAccountRequest.isError]);

  // Reset actionableAccount
  useEffect(() => {
    if (isRemoveDialogOpen == false && isAddEditAccountDialogOpen == false) {
      setActionableAccount(null);
    }
  }, [isRemoveDialogOpen, isAddEditAccountDialogOpen]);

  const handleEditButtonClick = (account: Account) => {
    setActionableAccount(account);
    setAddEditDialogOpen(true);
  };

  const rows = accounts.map((account: Account) => ({
    id: account.account_id,
    color: {
      accountType: account.type,
      colorGradient: account.color_gradient,
    },
    name: { name: account.name, status: account.status, type: account.type },
    balance: {
      balance: account.balance,
      difference: account.follows_asset_value
        ? (account.asset_value_difference ?? 0)
        : 0,
    },
    status: account.status,
    actions: account,
  }));

  const columns: GridColDef[] = [
    {
      field: 'color',
      headerName: t('accounts.color'),
      minWidth: 40,
      editable: false,
      sortable: false,
      renderCell: (params) => (
        <AccountIconBadge
          accountType={params.value.accountType}
          colorGradient={params.value.colorGradient}
        />
      ),
    },
    {
      field: 'name',
      headerName: t('accounts.name'),
      flex: 1,
      minWidth: 100,
      editable: false,
      sortable: false,
      renderCell: (params) => {
        const isActive = params.value.status.startsWith(AccountStatus.Active);
        return (
          <Stack mt={isActive ? 3 : 1} mb={isActive ? 3 : 1}>
            <Typography
              variant="body1"
              color={theme.palette.text.primary}
              sx={{ fontWeight: isActive ? 'bold' : 'normal' }}
            >
              {params.value.name}
            </Typography>
            <Typography variant="caption" color={theme.palette.text.secondary}>
              {t(`accounts.${params.value.type.toLowerCase()}`)}
            </Typography>
          </Stack>

          /*<p>{params.value}</p>*/
        );
      },
    },
    {
      field: 'balance',
      headerName: t('accounts.balance'),
      width: 200,
      editable: false,
      sortable: false,
      renderCell: (params) => {
        const difference: number = params.value.difference;
        return (
          <Stack justifyContent="center" alignItems="flex-start" height="100%">
            <Chip
              variant="outlined"
              label={formatStringAsCurrency.invoke(params.value.balance)}
            />
            {difference !== 0 && (
              <Typography
                variant="caption"
                color="text.secondary"
                mt={0.25}
                ml={1}
              >
                {t('accounts.assetValue.toUpdate', {
                  amount:
                    (difference > 0 ? '+' : '−') +
                    formatNumberAsCurrency.invoke(Math.abs(difference)),
                })}
              </Typography>
            )}
          </Stack>
        );
      },
    },
    {
      field: 'status',
      headerName: t('accounts.status'),
      minWidth: 100,
      editable: false,
      sortable: false,
      renderCell: (params) => (
        <Chip
          label={t(
            params.value.startsWith(AccountStatus.Active)
              ? 'accounts.active'
              : 'accounts.inactive',
          )}
          variant="outlined"
          color={
            params.value.startsWith(AccountStatus.Active)
              ? 'success'
              : 'warning'
          }
        />
      ),
    },
    {
      field: 'actions',
      headerName: t('common.actions'),
      minWidth: anyFollowsAssets ? 140 : 100,
      editable: false,
      sortable: false,
      renderCell: (params) => (
        <Stack direction="row" gap={0}>
          {params.value.follows_asset_value ? (
            <Tooltip title={t('accounts.assetValue.syncTooltip')}>
              <IconButton
                aria-label={t('accounts.assetValue.syncTooltip')}
                onClick={(event) => {
                  event.stopPropagation();
                  setUpdatingAccountId(params.value.account_id);
                }}
              >
                <Sync fontSize="medium" color="action" />
              </IconButton>
            </Tooltip>
          ) : (
            // Keeps edit and delete lined up with the rows that have a sync button
            anyFollowsAssets && <Box width={40} flexShrink={0} />
          )}
          <IconButton
            aria-label={t('common.edit')}
            onClick={() => {
              handleEditButtonClick(params.value);
            }}
          >
            <Edit fontSize="medium" color="action" />
          </IconButton>
          <IconButton
            aria-label={t('common.delete')}
            onClick={(event) => {
              event.stopPropagation();
              setActionableAccount(params.value);
              setRemoveDialogOpen(true);
            }}
          >
            <Delete fontSize="medium" color="action" />
          </IconButton>
        </Stack>
      ),
    },
  ];

  const removeAccount = () => {
    if (!actionableAccount) return;
    removeAccountRequest.mutate(actionableAccount.account_id);
    setRemoveDialogOpen(false);
  };

  const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
    setSelectedTab(newValue);
    setPaginationModel((model) => ({ ...model, page: 0 }));
  };

  const handleSearchChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      debouncedSearchQuery(event.target.value);
    },
    [debouncedSearchQuery],
  );

  return (
    <Paper elevation={0} sx={{ p: theme.spacing(2), m: theme.spacing(2) }}>
      {isAddEditAccountDialogOpen && (
        <AddEditAccountDialog
          isOpen={isAddEditAccountDialogOpen}
          onClose={() => setAddEditDialogOpen(false)}
          onPositiveClick={() => setAddEditDialogOpen(false)}
          onNegativeClick={() => setAddEditDialogOpen(false)}
          account={actionableAccount}
        />
      )}
      {updatingAccountId != null && (
        <UpdateToAssetValueDialog
          accountId={updatingAccountId}
          onClose={() => setUpdatingAccountId(null)}
        />
      )}
      {isRemoveDialogOpen && (
        <GenericConfirmationDialog
          isOpen={isRemoveDialogOpen}
          onClose={() => setRemoveDialogOpen(false)}
          onPositiveClick={() => removeAccount()}
          onNegativeClick={() => setRemoveDialogOpen(false)}
          titleText={t('accounts.deleteAccountModalTitle', {
            name: actionableAccount?.name,
          })}
          descriptionText={t('accounts.deleteAccountModalSubtitle')}
          positiveText={t('common.delete')}
        />
      )}
      <Box display="flex" justifyContent="space-between" flexDirection="column">
        <PageHeader
          title={t('accounts.accounts')}
          subtitle={t('accounts.strapLine')}
        />
      </Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        alignItems={{ xs: 'stretch', sm: 'center' }}
        flexWrap="wrap"
        mb={2}
      >
        <Button
          variant="contained"
          color="primary"
          startIcon={<AddCircleOutline />}
          onClick={() => {
            setAddEditDialogOpen(true);
          }}
        >
          {t('accounts.addAccount')}
        </Button>
        <FormGroup sx={{ m: 0 }}>
          <FormControlLabel
            sx={{ m: 0 }}
            control={
              <Checkbox
                checked={showInactive}
                onChange={(_, checked) => {
                  setShowInactive(checked);
                  setPaginationModel((model) => ({ ...model, page: 0 }));
                }}
              />
            }
            label={t('accounts.showInactive')}
          />
        </FormGroup>
      </Stack>
      <Grid container spacing={2}>
        <Grid
          size={{
            xs: 12,
            md: 8,
          }}
        >
          <Tabs
            selectionFollowsFocus
            value={selectedTab}
            onChange={handleTabChange}
            variant="scrollable"
          >
            <Tab label={t('accounts.all')} />
            <Tab label={t('topBar.operatingFunds')} />
            <Tab label={t('topBar.debt')} />
            <Tab label={t('accounts.investments')} />
            <Tab label={t('accounts.others')} />
          </Tabs>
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
              handleSearchChange(event);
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
          <MyFinTable
            isRefetching={getAccountsRequest.isRefetching}
            rows={rows}
            columns={columns}
            itemCount={getAccountsRequest.data?.count ?? 0}
            paginationModel={paginationModel}
            setPaginationModel={setPaginationModel}
            onRowClicked={(id) => {
              const account = accounts.find((acc) => acc.account_id == id);
              if (!account) return;
              handleEditButtonClick(account);
            }}
          />
        </Grid>
      </Grid>
    </Paper>
  );
};

export default Accounts;
