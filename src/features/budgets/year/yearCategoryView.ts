import type {
  AnnualPlanCategory,
  BudgetYearSummaryCategory,
  BudgetYearSummaryMonth,
} from '../../../services/budget/budgetServices.ts';
import { getMonthsLeft, getRemainingForYear } from './AnnualPlanBlocks.tsx';

/** Spending within this share of the plan (or 1 currency unit) counts as "on plan". */
const ON_PLAN_TOLERANCE = 0.02;
/** Spending above this share of the plan counts as "way over". */
export const WAY_OVER_RATIO = 1.25;

export type SpendStatus = 'none' | 'under' | 'onPlan' | 'over' | 'wayOver';

export const roundCents = (value: number) => Math.round(value * 100) / 100;

export const getSpendStatus = (
  planned: number,
  actual: number,
): SpendStatus => {
  if (planned <= 0 && actual <= 0) return 'none';
  if (planned <= 0) return 'wayOver';
  const difference = actual - planned;
  if (Math.abs(difference) <= Math.max(1, planned * ON_PLAN_TOLERANCE)) {
    return 'onPlan';
  }
  if (difference < 0) return 'under';
  return actual > planned * WAY_OVER_RATIO ? 'wayOver' : 'over';
};

/** Where the year being shown stands: the current month is 0 outside the current year. */
export type YearPosition = {
  year: number;
  currentMonth: number;
  isPast: boolean;
  isFuture: boolean;
};

/** Like the API, the pace shows only from January to November of the current year. */
export const hasPace = (position: YearPosition) =>
  position.currentMonth > 0 && position.currentMonth < 12;

/** What a category shows on its tile, row and dialog, with or without a yearly margin. */
export type YearCategoryView = {
  id: string;
  category: BudgetYearSummaryCategory;
  plan?: AnnualPlanCategory;
  months: BudgetYearSummaryMonth[];
  /** The current month's budget and spending; undefined outside the current year. */
  thisMonth?: BudgetYearSummaryMonth;
  /** Left to spend this month: negative when the month is overspent. */
  thisMonthLeft: number;
  /** Left until December with the margin, or at the end of a past year. */
  yearLeft: number;
  /** Budgets plus margin and what came in from other categories, less what went out. */
  yearTotal: number;
  spentYear: number;
  monthsLeft: number;
  /** Spent against what the plan expected by today; undefined when there is no pace to show. */
  paceDifference?: number;
};

export const buildCategoryView = (
  category: BudgetYearSummaryCategory,
  plan: AnnualPlanCategory | undefined,
  position: YearPosition,
): YearCategoryView => {
  const months: BudgetYearSummaryMonth[] = plan
    ? plan.months.map((month) => ({
        month: month.month,
        has_budget: month.has_budget,
        planned: month.has_budget ? month.planned : 0,
        actual: month.actual,
      }))
    : category.months;
  const thisMonth =
    position.currentMonth > 0
      ? months.find((month) => month.month === position.currentMonth)
      : undefined;
  const thisMonthLeft =
    thisMonth?.has_budget === true
      ? roundCents(thisMonth.planned - thisMonth.actual)
      : 0;

  if (!plan) {
    return {
      id: category.category_id.toString(),
      category,
      months,
      thisMonth,
      thisMonthLeft,
      yearLeft: roundCents(category.planned_year - category.actual_ytd),
      yearTotal: category.planned_year,
      spentYear: category.actual_ytd,
      monthsLeft: 0,
    };
  }

  const yearLeft = getRemainingForYear(plan, position.currentMonth);
  return {
    id: category.category_id.toString(),
    category,
    plan,
    months,
    thisMonth,
    thisMonthLeft,
    yearLeft,
    yearTotal: roundCents(plan.spent_ytd + yearLeft),
    spentYear: plan.spent_ytd,
    monthsLeft: getMonthsLeft(plan),
    paceDifference: hasPace(position)
      ? Math.round(plan.spent_ytd - plan.expected_to_date)
      : undefined,
  };
};

/** A category with a yearly margin but nothing planned or spent yet, shaped like the year summary's. */
export const summaryCategoryFromPlan = (
  plan: AnnualPlanCategory,
): BudgetYearSummaryCategory => ({
  category_id: plan.category_id,
  name: plan.name,
  type: plan.type,
  color_gradient: plan.color_gradient,
  icon_key: plan.icon_key,
  exclude_from_budgets: plan.exclude_from_budgets,
  months: plan.months.map((month) => ({
    month: month.month,
    has_budget: month.has_budget,
    planned: month.has_budget ? month.planned : 0,
    actual: month.actual,
  })),
  planned_ytd: 0,
  actual_ytd: 0,
  unbudgeted_actual_ytd: 0,
  planned_year: 0,
});
