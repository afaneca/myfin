import type { Account } from '../../../services/auth/authServices.ts';
import { AccountType } from '../../../services/auth/authServices.ts';
import type { Transaction } from '../../../services/trx/trxServices.ts';
import { TransactionType } from '../../../services/trx/trxServices.ts';
import { roundCents } from './yearCategoryView.ts';

const isTrue = (value: unknown) => value === true || Number(value) === 1;

/**
 * What a transaction adds to a category's spending, with the API's budget rules: expenses, except those on an
 * investment account, and transfers into an account excluded from budgets. Income never counts.
 */
export const budgetSpendOf = (
  trx: Transaction,
  accounts: Map<string, Account>,
): number => {
  const from = accounts.get(String(trx.accounts_account_from_id));
  const to = accounts.get(String(trx.accounts_account_to_id));
  if (trx.type === TransactionType.Expense) {
    if (
      from?.type === AccountType.Investing ||
      to?.type === AccountType.Investing
    ) {
      return 0;
    }
    return Number(trx.amount) || 0;
  }
  if (
    trx.type === TransactionType.Transfer &&
    isTrue(to?.exclude_from_budgets)
  ) {
    return Number(trx.amount) || 0;
  }
  return 0;
};

export type WeekSpending = {
  /** Spent from the week's first day in this month. */
  spent: number;
  /** The share of what was left at the week's start that falls to the week's days; never below 0. */
  budget: number;
  /** Days of the week inside this month, and how many of them have started. */
  days: number;
  daysGone: number;
};

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

/**
 * This week, Monday to Sunday but only its days inside the current month: what was spent, and its share of what the
 * month had left when the week began, spread evenly over the days left in the month.
 */
export const getWeekSpending = (
  monthBudget: number,
  transactions: Transaction[],
  accounts: Map<string, Account>,
  today: Date = new Date(),
): WeekSpending => {
  const day = startOfDay(today);
  const monthStart = new Date(day.getFullYear(), day.getMonth(), 1);
  const nextMonth = new Date(day.getFullYear(), day.getMonth() + 1, 1);
  const daysInMonth = new Date(
    day.getFullYear(),
    day.getMonth() + 1,
    0,
  ).getDate();
  // Monday is the first day of the week.
  const monday = new Date(day);
  monday.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  const weekStart = monday < monthStart ? monthStart : monday;
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const weekEndDay =
    sunday.getMonth() === day.getMonth() ? sunday.getDate() : daysInMonth;
  const afterWeek = new Date(day.getFullYear(), day.getMonth(), weekEndDay + 1);
  const days = weekEndDay - weekStart.getDate() + 1;
  const daysGone = day.getDate() - weekStart.getDate() + 1;

  let before = 0;
  let spent = 0;
  for (const trx of transactions) {
    if (trx.date_timestamp === undefined) continue;
    const date = new Date(trx.date_timestamp * 1000);
    if (date < monthStart || date >= nextMonth) continue;
    const amount = budgetSpendOf(trx, accounts);
    if (date < weekStart) before += amount;
    else if (date < afterWeek) spent += amount;
  }
  const daysLeft = daysInMonth - weekStart.getDate() + 1;
  const budget = Math.max(((monthBudget - before) / daysLeft) * days, 0);
  return {
    spent: roundCents(spent),
    budget: roundCents(budget),
    days,
    daysGone,
  };
};
