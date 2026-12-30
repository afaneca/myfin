import { axios } from '../../data/axios.ts';
import {
  Account,
  AccountStatus,
  AccountType,
  LinkedAssetValue,
} from '../auth/authServices.ts';
import { ColorGradient } from '../../consts';

const getAccounts = () => {
  return axios.get<Account[]>(`/accounts`);
};

export type AccountPageRequest = {
  page: number;
  page_size: number;
  include_inactive: boolean;
  search?: string;
  types?: AccountType[];
};

const getAccountPage = (params: AccountPageRequest) =>
  axios.get<{ results: Account[]; count: number }>('/accounts', {
    params,
    paramsSerializer: { indexes: null },
  });

const removeAccount = (id: bigint) => {
  return axios.delete<string>(`/accounts`, { data: { account_id: id } });
};

export type AddAccountRequest = {
  name: string;
  type: AccountType;
  description?: string;
  status: AccountStatus;
  exclude_from_budgets: boolean;
  current_balance?: number;
  color_gradient: ColorGradient;
  follows_asset_value?: boolean;
  asset_ids?: bigint[];
};

const addAccount = (request: AddAccountRequest) => {
  return axios.post('/accounts', { current_balance: 0, ...request });
};

export type EditAccountRequest = {
  account_id: bigint;
  new_name: string;
  new_type: AccountType;
  new_description?: string;
  new_status: AccountStatus;
  exclude_from_budgets: boolean;
  current_balance?: number;
  color_gradient: ColorGradient;
  follows_asset_value?: boolean;
  asset_ids?: bigint[];
};

const editAccount = (request: EditAccountRequest) => {
  return axios.put('/accounts', { current_balance: 0, ...request });
};

export type AccountAssetValue = {
  account_id: bigint;
  name: string;
  balance: number;
  linked_assets: LinkedAssetValue[];
  assets_value: number;
  asset_value_difference: number;
  category: { category_id: bigint; name: string } | null;
};

const getAccountAssetValue = (accountId: bigint) =>
  axios.get<AccountAssetValue>(`/accounts/${accountId}/asset-value`);

export type UpdateToAssetValueRequest = {
  accountId: bigint;
  expected_difference: number;
  date_timestamp: number;
  description: string;
};

const updateToAssetValue = ({ accountId, ...body }: UpdateToAssetValueRequest) =>
  axios.post<{ transaction_id: bigint }>(
    `/accounts/${accountId}/asset-value`,
    body,
  );

export type OlderAssetValueUpdate = {
  transaction_id: bigint;
  date_timestamp: number;
  description: string;
  type: 'I' | 'E';
  /** Positive for income, negative for expenses */
  amount: number;
  category_id: bigint | null;
  category_name: string | null;
};

export type OlderAssetValueUpdatesFilter = {
  category_id?: bigint;
  description?: string;
};

const getOlderAssetValueUpdates = (
  accountId: bigint,
  params: OlderAssetValueUpdatesFilter,
) =>
  axios.get<OlderAssetValueUpdate[]>(
    `/accounts/${accountId}/asset-value/older-updates`,
    { params },
  );

const moveOlderAssetValueUpdates = (
  accountId: bigint,
  transactionIds: bigint[],
) =>
  axios.post<{ moved: number }>(
    `/accounts/${accountId}/asset-value/older-updates`,
    { transaction_ids: transactionIds },
  );

const recalculateAllBalances = () => {
  return axios.get('/accounts/recalculate-balance/all');
};

const autoPopulateWithDemoData = () => {
  return axios.post('/users/demo');
};

export default {
  getAccounts,
  getAccountPage,
  removeAccount,
  addAccount,
  editAccount,
  recalculateAllBalances,
  autoPopulateWithDemoData,
  getAccountAssetValue,
  updateToAssetValue,
  getOlderAssetValueUpdates,
  moveOlderAssetValueUpdates,
};
