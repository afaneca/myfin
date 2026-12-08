import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { queryClient } from '../../data/react-query.ts';
import BudgetServices, {
  type Budget,
  CreateBudgetRequest,
  UpdateBudgetRequest,
  UpdateBudgetDescriptionRequest,
  UpdateBudgetMatrixCellRequest,
  SaveAnnualPlanConfigRequest,
} from './budgetServices.ts';

const QUERY_KEY_GET_BUDGETS = 'QUERY_KEY_GET_BUDGETS';
const QUERY_KEY_GET_BUDGET = 'QUERY_KEY_GET_BUDGET';
const QUERY_KEY_CLONE_BUDGET = 'QUERY_KEY_CLONE_BUDGET';
const QUERY_KEY_CREATE_BUDGET_STEP0 = 'QUERY_KEY_CREATE_BUDGET_STEP0';
const QUERY_KEY_GET_BUDGET_LIST_SUMMARY = 'QUERY_KEY_GET_BUDGET_LIST_SUMMARY';
export const QUERY_KEY_GET_BUDGET_MATRIX = 'QUERY_KEY_GET_BUDGET_MATRIX';
export const QUERY_KEY_GET_BUDGET_YEAR_SUMMARY =
  'QUERY_KEY_GET_BUDGET_YEAR_SUMMARY';
export const QUERY_KEY_GET_ANNUAL_PLAN = 'QUERY_KEY_GET_ANNUAL_PLAN';
const QUERY_KEY_GET_ANNUAL_PLAN_CONFIG = 'QUERY_KEY_GET_ANNUAL_PLAN_CONFIG';
export function useGetBudgets(
  page: number,
  pageSize: number,
  query?: string,
  status?: 'C' | 'O',
) {
  async function getBudgets() {
    const data = await BudgetServices.getBudgets(page, pageSize, query, status);
    return data.data;
  }

  return useQuery({
    queryKey: [QUERY_KEY_GET_BUDGETS, page, pageSize, query, status],
    queryFn: getBudgets,
    placeholderData: keepPreviousData,
  });
}

const YEAR_BUDGETS_PAGE_SIZE = 50;

/**
 * Every budget of one year, from the budgets list. The list searches the year as text, so it can
 * also return budgets of other years whose description mentions it: those are left out.
 */
export function useGetYearBudgets(year: number, enabled = true) {
  async function getYearBudgets() {
    const budgets: Budget[] = [];
    for (let page = 0; ; page++) {
      const { data } = await BudgetServices.getBudgets(
        page,
        YEAR_BUDGETS_PAGE_SIZE,
        String(year),
      );
      budgets.push(
        ...data.results.filter((budget) => Number(budget.year) === year),
      );
      // The list comes newest first, so an older year means there is nothing more to find.
      const pastTheYear = data.results.some(
        (budget) => Number(budget.year) < year,
      );
      if (
        pastTheYear ||
        data.results.length < YEAR_BUDGETS_PAGE_SIZE ||
        (page + 1) * YEAR_BUDGETS_PAGE_SIZE >= data.filtered_count
      ) {
        return budgets;
      }
    }
  }

  return useQuery({
    // Under the year summary's key, so every budget change that refreshes the summary refreshes it too.
    queryKey: [QUERY_KEY_GET_BUDGET_YEAR_SUMMARY, 'budgets', year],
    queryFn: getYearBudgets,
    enabled,
  });
}

export function useRemoveBudget() {
  async function removeBudget(budgetId: bigint) {
    const request = await BudgetServices.removeBudget(budgetId);

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGETS],
    });

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_LIST_SUMMARY],
    });

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_MATRIX],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_YEAR_SUMMARY],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ANNUAL_PLAN],
    });

    return request;
  }

  return useMutation({
    mutationFn: removeBudget,
  });
}

export interface UpdateBudgetStatusParams {
  budgetId: bigint;
  isOpen: boolean;
}

export function useUpdateBudgetStatus() {
  async function updateBudgetStatus({
    budgetId,
    isOpen,
  }: UpdateBudgetStatusParams) {
    const request = await BudgetServices.updateBudgetStatus(budgetId, isOpen);

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_MATRIX],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_YEAR_SUMMARY],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ANNUAL_PLAN],
    });
    return request;
  }

  return useMutation({
    mutationFn: updateBudgetStatus,
  });
}

export function useGetBudget(budgetId: bigint) {
  async function getBudget() {
    const data = await BudgetServices.getBudget(budgetId);
    return {
      ...data.data,
      categories: data.data.categories.map((category) => ({
        ...category,
        /**
         * Cache the initial amounts, so that we can keep item order based off those and not the current amounts,
         * to avoid the items changing order/location at runtime while the user changes input values.
         */
        initial_planned_amount_debit: category.planned_amount_debit,
        initial_planned_amount_credit: category.planned_amount_credit,
      })),
    };
  }

  return useQuery({
    queryKey: [QUERY_KEY_GET_BUDGET, budgetId],
    queryFn: getBudget,
    placeholderData: keepPreviousData,
    enabled: budgetId != -1n,
  });
}

export function useUpdateBudget() {
  async function updateBudget(requestData: UpdateBudgetRequest) {
    const request = await BudgetServices.updateBudget(requestData);

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET],
    });

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_LIST_SUMMARY],
    });

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_MATRIX],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_YEAR_SUMMARY],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ANNUAL_PLAN],
    });

    return request;
  }

  return useMutation({
    mutationFn: updateBudget,
  });
}

export function useCreateBudgetStep0() {
  async function createBudgetStep0() {
    const data = await BudgetServices.createBudgetStep0();
    return data.data;
  }

  return useQuery({
    queryKey: [QUERY_KEY_CREATE_BUDGET_STEP0],
    queryFn: createBudgetStep0,
    placeholderData: keepPreviousData,
    enabled: false,
  });
}

export function useCreateBudgetStep1() {
  async function createBudgetStep1(requestData: CreateBudgetRequest) {
    const request = await BudgetServices.createBudgetStep1(requestData);

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET],
    });

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_LIST_SUMMARY],
    });

    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_MATRIX],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_YEAR_SUMMARY],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ANNUAL_PLAN],
    });

    return request.data;
  }

  return useMutation({
    mutationFn: createBudgetStep1,
  });
}

export function useGetBudgetListSummary() {
  async function getBudgetListSummary() {
    const data = await BudgetServices.getBudgetListSummary();
    return data.data;
  }

  return useQuery({
    queryKey: [QUERY_KEY_GET_BUDGET_LIST_SUMMARY],
    queryFn: getBudgetListSummary,
    staleTime: 5 * 60 * 1_000, // 5 minutes
  });
}

export function useGetBudgetToClone(budgetId: bigint | null) {
  async function getBudget() {
    const data = await BudgetServices.getBudget(budgetId || -1n);
    return {
      ...data.data,
      categories: data.data.categories.map((category) => ({
        ...category,
        /**
         * Cache the initial amounts, so that we can keep item order based off those and not the current amounts,
         * to avoid the items changing order/location at runtime while the user changes input values.
         */
        initial_planned_amount_debit: category.planned_amount_debit,
        initial_planned_amount_credit: category.planned_amount_credit,
      })),
    };
  }

  return useQuery({
    queryKey: [QUERY_KEY_CLONE_BUDGET, budgetId],
    queryFn: getBudget,
    placeholderData: keepPreviousData,
    enabled: !!budgetId,
  });
}
export function useGetBudgetMatrix(budgetIds: bigint[]) {
  const normalizedBudgetIds = budgetIds.map((budgetId) => budgetId.toString());

  async function getBudgetMatrix({ signal }: { signal: AbortSignal }) {
    const data = await BudgetServices.getBudgetMatrix(budgetIds, signal);
    return data.data;
  }

  return useQuery({
    queryKey: [QUERY_KEY_GET_BUDGET_MATRIX, normalizedBudgetIds],
    queryFn: getBudgetMatrix,
    placeholderData: keepPreviousData,
    enabled: budgetIds.length > 0,
  });
}

export function useGetBudgetYearSummary(year: number, enabled = true) {
  async function getBudgetYearSummary({ signal }: { signal: AbortSignal }) {
    const data = await BudgetServices.getBudgetYearSummary(year, signal);
    return data.data;
  }

  return useQuery({
    queryKey: [QUERY_KEY_GET_BUDGET_YEAR_SUMMARY, year],
    queryFn: getBudgetYearSummary,
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useGetAnnualPlanOverview(year: number, enabled = true) {
  async function getAnnualPlanOverview({ signal }: { signal: AbortSignal }) {
    const data = await BudgetServices.getAnnualPlanOverview(year, signal);
    return data.data;
  }

  return useQuery({
    queryKey: [QUERY_KEY_GET_ANNUAL_PLAN, year],
    queryFn: getAnnualPlanOverview,
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useGetAnnualPlanConfig(year: number, enabled: boolean) {
  async function getAnnualPlanConfig({ signal }: { signal: AbortSignal }) {
    const data = await BudgetServices.getAnnualPlanConfig(year, signal);
    return data.data;
  }

  return useQuery({
    queryKey: [QUERY_KEY_GET_ANNUAL_PLAN_CONFIG, year],
    queryFn: getAnnualPlanConfig,
    enabled,
  });
}

export function useSaveAnnualPlanConfig() {
  async function saveAnnualPlanConfig(request: SaveAnnualPlanConfigRequest) {
    const response = await BudgetServices.saveAnnualPlanConfig(request);
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ANNUAL_PLAN_CONFIG],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ANNUAL_PLAN],
    });
    return response.data;
  }

  return useMutation({
    mutationFn: saveAnnualPlanConfig,
  });
}

export function useUpdateBudgetMatrixCell() {
  async function updateBudgetMatrixCell(
    request: UpdateBudgetMatrixCellRequest,
  ) {
    const response = await BudgetServices.updateBudgetMatrixCell(request);
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET, request.budget_id],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_MATRIX],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_YEAR_SUMMARY],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ANNUAL_PLAN],
    });
    return response.data;
  }

  return useMutation({
    mutationFn: updateBudgetMatrixCell,
  });
}

export function useUpdateBudgetDescription() {
  async function updateBudgetDescription(
    request: UpdateBudgetDescriptionRequest,
  ) {
    const response = await BudgetServices.updateBudgetDescription(request);
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET, request.budget_id],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_MATRIX],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_BUDGET_YEAR_SUMMARY],
    });
    void queryClient.invalidateQueries({
      queryKey: [QUERY_KEY_GET_ANNUAL_PLAN],
    });
    return response.data;
  }

  return useMutation({
    mutationFn: updateBudgetDescription,
  });
}
