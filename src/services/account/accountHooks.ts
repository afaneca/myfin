import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import AccountServices, {
  AccountPageRequest,
  AddAccountRequest,
  EditAccountRequest,
  OlderAssetValueUpdatesFilter,
  UpdateToAssetValueRequest,
} from './accountServices.ts';
import { queryClient } from '../../data/react-query.ts';
import { QUERY_KEY_GET_BUDGET_MATRIX } from '../budget/budgetHooks.ts';
import { useUserData } from '../../providers/UserProvider.tsx';

const QUERY_KEY_GET_ACCOUNTS = 'QUERY_KEY_GET_ACCOUNTS';

function useAccountsQueryOptions() {
  const { updateUserAccounts } = useUserData();

  async function getAccounts() {
    const data = await AccountServices.getAccounts();
    updateUserAccounts(data.data);
    return data.data;
  }

  return {
    queryKey: [QUERY_KEY_GET_ACCOUNTS],
    queryFn: getAccounts,
  };
}

export function useGetAccounts() {
  return useQuery(useAccountsQueryOptions());
}

export function useGetAccountPage(params: AccountPageRequest) {
  return useQuery({
    queryKey: [QUERY_KEY_GET_ACCOUNTS, params],
    queryFn: async () => (await AccountServices.getAccountPage(params)).data,
    placeholderData: keepPreviousData,
  });
}

function useRefreshAccounts() {
  const options = useAccountsQueryOptions();
  return () => {
    void queryClient.invalidateQueries({ queryKey: options.queryKey });
    // Account pickers need the full list even when only the paged table is mounted.
    void queryClient.prefetchQuery(options);
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_MATRIX],
    });
  };
}

export function useRemoveAccount() {
  const refreshAccounts = useRefreshAccounts();
  async function removeAccount(accountId: bigint) {
    const result = await AccountServices.removeAccount(accountId);

    refreshAccounts();
    return result;
  }

  return useMutation({
    mutationFn: removeAccount,
  });
}

export function useAddAccount() {
  const refreshAccounts = useRefreshAccounts();
  async function addAccount(request: AddAccountRequest) {
    const result = await AccountServices.addAccount(request);

    refreshAccounts();
    return result;
  }

  return useMutation({
    mutationFn: addAccount,
  });
}

export function useEditAccount() {
  const refreshAccounts = useRefreshAccounts();
  async function editAccount(request: EditAccountRequest) {
    const result = await AccountServices.editAccount(request);

    refreshAccounts();
    return result;
  }

  return useMutation({
    mutationFn: editAccount,
  });
}

const QUERY_KEY_GET_ACCOUNT_ASSET_VALUE = 'QUERY_KEY_GET_ACCOUNT_ASSET_VALUE';
const QUERY_KEY_GET_OLDER_ASSET_VALUE_UPDATES =
  'QUERY_KEY_GET_OLDER_ASSET_VALUE_UPDATES';

/** The balance, each linked asset's value and the difference, read fresh for the update dialog. */
export function useGetAccountAssetValue(accountId: bigint | null) {
  return useQuery({
    queryKey: [QUERY_KEY_GET_ACCOUNT_ASSET_VALUE, accountId?.toString()],
    queryFn: async () =>
      (await AccountServices.getAccountAssetValue(accountId as bigint)).data,
    enabled: accountId != null,
    gcTime: 0,
  });
}

/** A new transaction changes balances, budgets and stats, so every cached screen is refreshed. */
function useRefreshEverything() {
  const accountsOptions = useAccountsQueryOptions();
  return () => {
    void queryClient.invalidateQueries();
    // The totals in the top bar come from the full account list, which the paged table doesn't mount.
    void queryClient.prefetchQuery(accountsOptions);
  };
}

export function useUpdateToAssetValue() {
  const refreshEverything = useRefreshEverything();
  return useMutation({
    mutationFn: async (request: UpdateToAssetValueRequest) =>
      (await AccountServices.updateToAssetValue(request)).data,
    onSuccess: refreshEverything,
  });
}

export function useGetOlderAssetValueUpdates(
  accountId: bigint | null,
  filter: OlderAssetValueUpdatesFilter,
) {
  return useQuery({
    queryKey: [
      QUERY_KEY_GET_OLDER_ASSET_VALUE_UPDATES,
      accountId?.toString(),
      filter.category_id?.toString(),
      filter.description,
    ],
    queryFn: async () =>
      (
        await AccountServices.getOlderAssetValueUpdates(
          accountId as bigint,
          filter,
        )
      ).data,
    enabled: accountId != null,
    placeholderData: keepPreviousData,
  });
}

export function useMoveOlderAssetValueUpdates() {
  const refreshEverything = useRefreshEverything();
  return useMutation({
    mutationFn: async ({
      accountId,
      transactionIds,
    }: {
      accountId: bigint;
      transactionIds: bigint[];
    }) =>
      (
        await AccountServices.moveOlderAssetValueUpdates(
          accountId,
          transactionIds,
        )
      ).data,
    onSuccess: refreshEverything,
  });
}

export function useRecalculateAllBalances() {
  async function recalculateAllBalances() {
    const data = await AccountServices.recalculateAllBalances();
    return data.data;
  }

  return useMutation({
    mutationFn: recalculateAllBalances,
  });
}

export function useAutoPopulateWithDemoData() {
  async function autoPopulateWithDemoData() {
    const data = await AccountServices.autoPopulateWithDemoData();
    return data.data;
  }

  return useMutation({
    mutationFn: autoPopulateWithDemoData,
  });
}
