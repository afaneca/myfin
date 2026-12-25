import { axios } from '../../data/axios.ts';

export type FundingAccount = {
  account_id: number;
  funding_type: 'absolute' | 'relative';
  funding_amount: number;
  current_funding?: number;
};

export type Goal = {
  goal_id: bigint;
  name: string;
  description: string;
  priority: number;
  amount: number;
  due_date: number | null;
  is_archived: boolean;
  // Missing from APIs older than goal icons and colours.
  icon_key?: string;
  color_gradient?: string;
  currently_funded_amount: number;
  is_underfunded: boolean;
  is_underfunded_by_priority: boolean;
  funding_accounts: FundingAccount[];
};

export type GoalFundingSummary = {
  goals: Goal[];
  unallocated_funding: {
    total_amount: number;
    accounts: Array<{
      account_id: number;
      amount: number;
    }>;
  };
};

export type CreateGoalRequest = {
  name: string;
  description: string;
  priority: number;
  amount: number;
  due_date?: number | null;
  // Leave out to keep the saved value.
  icon_key?: string | null;
  color_gradient?: string | null;
  funding_accounts: Omit<FundingAccount, 'current_funding'>[];
};

export type UpdateGoalRequest = CreateGoalRequest & {
  is_archived?: boolean;
};

const getGoals = (onlyActive: boolean = false) => {
  return axios.get<GoalFundingSummary>(`/goals`, {
    params: onlyActive ? { only_active: true } : undefined,
  });
};

const createGoal = (request: CreateGoalRequest) => {
  return axios.post<string>(`/goals`, request);
};

const updateGoal = (goalId: bigint, request: UpdateGoalRequest) => {
  return axios.put<string>(`/goals/${goalId}`, request);
};

const deleteGoal = (goalId: bigint) => {
  return axios.delete<string>(`/goals/${goalId}`);
};

export default {
  getGoals,
  createGoal,
  updateGoal,
  deleteGoal,
};
