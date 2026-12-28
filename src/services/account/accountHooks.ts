import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import AccountServices, {
  AccountPageRequest,
  AddAccountRequest,
  EditAccountRequest,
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
