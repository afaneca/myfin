import { axios } from '../../data/axios.ts';
import { Category } from '../category/categoryServices.ts';

export type BudgetBreakdownItem = {
  label: string;
  amount: number;
  sort_order?: number;
};
export type BudgetBreakdowns = {
  expense_items?: BudgetBreakdownItem[];
  income_items?: BudgetBreakdownItem[];
};

export type BudgetCategory = Category &
  BudgetBreakdowns & {
    avg_12_months_credit: number;
    avg_12_months_debit: number;
    avg_lifetime_credit: number;
    avg_lifetime_debit: number;
    avg_previous_month_credit: number;
    avg_previous_month_debit: number;
    avg_same_month_previous_year_credit: number;
    avg_same_month_previous_year_debit: number;
    budgets_budget_id: number;
    planned_amount_credit: number;
    planned_amount_debit: number;
    current_amount_credit: number;
    current_amount_debit: number;
    initial_planned_amount_debit?: number;
    initial_planned_amount_credit?: number;
  };

export type BudgetCategoryTooltipData = Pick<
  BudgetCategory,
  | 'description'
  | 'exclude_from_budgets'
  | 'avg_12_months_credit'
  | 'avg_12_months_debit'
  | 'avg_lifetime_credit'
  | 'avg_lifetime_debit'
  | 'avg_previous_month_credit'
  | 'avg_previous_month_debit'
  | 'avg_same_month_previous_year_credit'
  | 'avg_same_month_previous_year_debit'
  | 'planned_amount_credit'
  | 'planned_amount_debit'
  | 'current_amount_credit'
  | 'current_amount_debit'
>;

export type Budget = {
  budget_id: bigint;
  balance_change_percentage: number;
  balance_value: number;
  credit_amount: number;
  debit_amount: number;
  is_open: 0 | 1;
  month: number;
  year: number;
  observations: string;
  savings_rate_percentage: number;
};

export type BudgetDetails = {
  budget_id: bigint;
  balance_change_percentage: number;
  balance_value: number;
  credit_amount: number;
  debit_amount: number;
  is_open: 0 | 1;
  month: number;
  year: number;
  observations: string;
  savings_rate_percentage: number;
  debit_essential_trx_total: number;
  initial_balance: number;
  categories: BudgetCategory[];
};

export type BudgetMatrixCategory = Pick<
  Category,
  | 'category_id'
  | 'name'
  | 'description'
  | 'color_gradient'
  | 'icon_key'
  | 'exclude_from_budgets'
  | 'status'
  | 'type'
> &
  Pick<
    BudgetCategory,
    | 'avg_12_months_credit'
    | 'avg_12_months_debit'
    | 'avg_lifetime_credit'
    | 'avg_lifetime_debit'
    | 'avg_previous_month_credit'
    | 'avg_previous_month_debit'
    | 'avg_same_month_previous_year_credit'
    | 'avg_same_month_previous_year_debit'
  >;

export type BudgetMatrixTooltip = Pick<
  BudgetCategoryTooltipData,
  | 'avg_previous_month_credit'
  | 'avg_previous_month_debit'
  | 'avg_same_month_previous_year_credit'
  | 'avg_same_month_previous_year_debit'
>;

export type BudgetMatrixValue = BudgetBreakdowns & {
  category_id: bigint;
  planned_amount_credit: number;
  planned_amount_debit: number;
  current_amount_credit: number;
  current_amount_debit: number;
  tooltip?: BudgetMatrixTooltip;
};

export type BudgetMatrixItem = {
  budget_id: bigint;
  month: number;
  year: number;
  observations: string;
  is_open: boolean;
  initial_balance: number;
  categories: BudgetMatrixValue[];
  totals: Omit<BudgetMatrixValue, 'category_id'>;
};

export type BudgetMatrixResponse = {
  categories: BudgetMatrixCategory[];
  budgets: BudgetMatrixItem[];
};

export type BudgetYearSummaryMonth = {
  month: number;
  has_budget: boolean;
  planned: number;
  actual: number;
};

export type BudgetYearSummaryTotals = {
  planned_ytd: number;
  actual_ytd: number;
  unbudgeted_actual_ytd: number;
  planned_year: number;
  /** Income fields come from newer APIs only. */
  planned_income_ytd?: number;
  actual_income_ytd?: number;
  planned_income_year?: number;
};

export type BudgetYearSummaryCategory = BudgetYearSummaryTotals &
  Pick<
    Category,
    | 'category_id'
    | 'name'
    | 'type'
    | 'color_gradient'
    | 'icon_key'
    | 'exclude_from_budgets'
  > & {
    months: BudgetYearSummaryMonth[];
  };

export type BudgetYearSummaryResponse = {
  year: number;
  last_month_to_date: number;
  budget_months: number[];
  categories: BudgetYearSummaryCategory[];
  totals: BudgetYearSummaryTotals;
};

export type AnnualPlanPace = 'green' | 'amber' | 'red' | 'none';

export type AnnualPlanMonth = {
  month: number;
  has_budget: boolean;
  is_estimate: boolean;
  is_closed: boolean;
  planned: number;
  actual: number;
  routed_out: number;
  received: number;
  routed_to: Array<{ category_id: bigint; amount: number }>;
  received_from: Array<{ category_id: bigint; amount: number }>;
};

export type AnnualPlanCategory = Pick<
  Category,
  | 'category_id'
  | 'name'
  | 'type'
  | 'color_gradient'
  | 'icon_key'
  | 'exclude_from_budgets'
> & {
  margin: number;
  closed_pool: number;
  this_month_remaining: number;
  free_now: number;
  envelope: number;
  spent_ytd: number;
  expected_to_date: number;
  received: number;
  routed_out: number;
  pace: AnnualPlanPace;
  received_from: Array<{ category_id: bigint; amount: number }>;
  routed_to: Array<{ category_id: bigint; amount: number }>;
  /** Whether the part of a month's surplus that is not sent elsewhere stays in the category. */
  keep_surplus: boolean;
  account: AnnualPlanAccount;
  months: AnnualPlanMonth[];
};

/** How a planned category's available amount came to be. */
export type AnnualPlanAccount = {
  margin: number;
  kept_surplus: number;
  overspent: number;
  left_budget: number;
  received: number;
  routed_out: number;
  /** Positive when money came in, negative when it went out; a null category is out of the budget. */
  moves: Array<{
    move_id: bigint;
    category_id: bigint | null;
    amount: number;
    moved_timestamp: number;
  }>;
  this_month_remaining: number;
  free_now: number;
};

/**
 * Money that left the budget in a closed month: what categories without annual planning did not
 * spend (minus what they overspent) and did not send to other categories.
 */
export type AnnualPlanLeftBudgetMonth = {
  month: number;
  amount: number;
  categories: Array<{ category_id: bigint; amount: number }>;
};

export type AnnualPlanOverviewResponse =
  | { enabled: false; year: number }
  | {
      enabled: true;
      year: number;
      current_month: number;
      closed_months: number;
      year_fraction: number;
      inherited: boolean;
      categories: AnnualPlanCategory[];
      left_budget: {
        total: number;
        /** Part of the total moved out of the budget by hand. */
        moved: number;
        months: AnnualPlanLeftBudgetMonth[];
      };
      totals: {
        free_now: number;
        categories_to_watch: number;
        routed: number;
      };
    };

export type AnnualPlanRoute = {
  source_category_id: bigint;
  destination_category_id: bigint;
  percent: number;
};

export type AnnualPlanPlan = {
  category_id: bigint;
  margin: number;
  keep_surplus: boolean;
};

/** A one-off move of available money; a null destination takes it out of the budget. */
export type AnnualPlanMove = {
  move_id?: bigint;
  source_category_id: bigint;
  destination_category_id: bigint | null;
  amount: number;
  moved_timestamp?: number;
};

export type AnnualPlanConfig = {
  year: number;
  version: number;
  inherited: boolean;
  inherited_from_year: number | null;
  plans: AnnualPlanPlan[];
  routes: AnnualPlanRoute[];
  moves: AnnualPlanMove[];
};

export type SaveAnnualPlanConfigRequest = {
  year: number;
  version: number;
  plans: AnnualPlanPlan[];
  routes: AnnualPlanRoute[];
  moves: AnnualPlanMove[];
};

export type UpdateBudgetMatrixCellRequest = BudgetBreakdowns & {
  budget_id: bigint;
  category_id: bigint;
  planned_expense?: number;
  planned_income?: number;
};

export type UpdateBudgetDescriptionRequest = {
  budget_id: bigint;
  observations: string;
};
export type GetBudgetsResponse = {
  filtered_count: number;
  results: Budget[];
  total_count: number;
};

const getBudgets = (
  page: number,
  page_size: number,
  query?: string,
  status?: 'C' | 'O',
) => {
  return axios.get<GetBudgetsResponse>(`/budgets/filteredByPage/${page}`, {
    params: {
      page_size,
      query,
      status,
    },
  });
};

const removeBudget = (budgetId: bigint) => {
  return axios.delete<string>(`/budgets`, { data: { budget_id: budgetId } });
};

const getBudget = (budgetId: bigint) => {
  return axios.get<BudgetDetails>(`/budgets/${budgetId}`);
};

const updateBudgetStatus = (budgetId: bigint, isOpen: boolean) => {
  return axios.put<string>(`/budgets/status`, {
    budget_id: budgetId,
    is_open: !isOpen,
  });
};

export type UpdateBudgetCatValues = BudgetBreakdowns & {
  category_id: string;
  planned_value_debit: string;
  planned_value_credit: string;
};

export type UpdateBudgetRequest = {
  budget_id: number;
  month: number;
  year: number;
  observations: string;
  cat_values_arr: UpdateBudgetCatValues[];
};

const updateBudget = (request: UpdateBudgetRequest) => {
  return axios.put<string>(`/budgets/`, {
    budget_id: request.budget_id,
    month: request.month,
    year: request.year,
    observations: request.observations,
    cat_values_arr: JSON.stringify(request.cat_values_arr),
  });
};

export type CreateBudgetStepResponse = {
  categories: BudgetCategory[];
  initial_balance: string;
};

const createBudgetStep0 = () => {
  return axios.post<CreateBudgetStepResponse>(`/budgets/step0`);
};

export type CreateBudgetRequest = {
  month: number;
  year: number;
  observations: string;
  cat_values_arr: UpdateBudgetCatValues[];
};

export type CreateBudgetResponse = {
  budget_id: number;
};
const createBudgetStep1 = (request: CreateBudgetRequest) => {
  return axios.post<CreateBudgetResponse>(`/budgets/step1`, {
    month: request.month,
    year: request.year,
    observations: request.observations,
    cat_values_arr: JSON.stringify(request.cat_values_arr),
  });
};

export type BudgetListSummaryItem = {
  month: number;
  year: number;
  budget_id: bigint;
};

const getBudgetListSummary = () => {
  return axios.get<BudgetListSummaryItem[]>(`/budgets/list/summary`);
};

const getBudgetMatrix = (budgetIds: bigint[], signal?: AbortSignal) => {
  return axios.get<BudgetMatrixResponse>(`/budgets/matrix`, {
    params: { budget_ids: budgetIds.join(',') },
    signal,
  });
};

const getBudgetYearSummary = (year: number, signal?: AbortSignal) => {
  return axios.get<BudgetYearSummaryResponse>(
    `/budgets/annual/${year}/summary`,
    { signal },
  );
};

const getAnnualPlanOverview = (year: number, signal?: AbortSignal) => {
  return axios.get<AnnualPlanOverviewResponse>(`/budgets/annual/${year}`, {
    signal,
  });
};

const getAnnualPlanConfig = (year: number, signal?: AbortSignal) => {
  return axios.get<AnnualPlanConfig>(`/budgets/annual/${year}/config`, {
    signal,
  });
};

const saveAnnualPlanConfig = (request: SaveAnnualPlanConfigRequest) => {
  return axios.put<AnnualPlanConfig>(`/budgets/annual/${request.year}/config`, {
    version: request.version,
    plans: request.plans.map((plan) => ({
      category_id: plan.category_id.toString(),
      margin: plan.margin,
      keep_surplus: plan.keep_surplus,
    })),
    routes: request.routes.map((route) => ({
      source_category_id: route.source_category_id.toString(),
      destination_category_id: route.destination_category_id.toString(),
      percent: route.percent,
    })),
    moves: request.moves.map((move) => ({
      source_category_id: move.source_category_id.toString(),
      destination_category_id:
        move.destination_category_id === null
          ? null
          : move.destination_category_id.toString(),
      amount: move.amount,
      ...(move.moved_timestamp === undefined
        ? {}
        : { moved_timestamp: move.moved_timestamp }),
    })),
  });
};

const updateBudgetMatrixCell = (request: UpdateBudgetMatrixCellRequest) => {
  return axios.put<string>(`/budgets/${request.budget_id}`, {
    category_id: request.category_id,
    planned_expense: request.planned_expense,
    planned_income: request.planned_income,
    expense_items: request.expense_items,
    income_items: request.income_items,
  });
};

const updateBudgetDescription = (request: UpdateBudgetDescriptionRequest) => {
  return axios.put<string>(`/budgets/${request.budget_id}/description`, {
    observations: request.observations,
  });
};
export default {
  getBudgets,
  removeBudget,
  getBudget,
  updateBudgetStatus,
  updateBudget,
  createBudgetStep0,
  createBudgetStep1,
  getBudgetListSummary,
  getBudgetMatrix,
  getBudgetYearSummary,
  getAnnualPlanOverview,
  getAnnualPlanConfig,
  saveAnnualPlanConfig,
  updateBudgetMatrixCell,
  updateBudgetDescription,
};
