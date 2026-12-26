import { alpha, Box, darken, Stack, Typography, useTheme } from '@mui/material';
import { amber } from '@mui/material/colors';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useGetAccounts } from '../../../services/account/accountHooks.ts';
import { useGetCategoryMonthSpending } from '../../../services/trx/trxHooks.ts';
import { TransactionType } from '../../../services/trx/trxServices.ts';
import { getMonthsFullName } from '../../../utils/dateUtils.ts';
import { useGoalColors } from '../../goals/goalAppearance.tsx';
import { useFormatWholeCurrency } from './AnnualPlanBlocks.tsx';
import { getWeekSpending } from './weekSpending.ts';
import {
  hasPace,
  type YearCategoryView,
  type YearPosition,
} from './yearCategoryView.ts';

type ProgressRow = {
  key: string;
  label: string;
  /** Spent and budget, shown next to the label. */
  amounts?: string;
  /** Share of the budget spent; undefined when there is no percentage to show. */
  share?: number;
  isOver: boolean;
  /** Where today falls in the period, from 0 to 1. */
  today?: number;
};

const dayOfYear = (date: Date) => {
  const start = new Date(date.getFullYear(), 0, 1);
  const startOfToday = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );
  return Math.round((startOfToday.getTime() - start.getTime()) / 86400000) + 1;
};

const daysInYear = (year: number) =>
  new Date(year, 1, 29).getMonth() === 1 ? 366 : 365;

const ProgressBar = ({ row, color }: { row: ProgressRow; color: string }) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  // Amber, apart from the orange of some categories, and never red.
  const overColor = amber[600];
  const width = row.isOver ? 100 : Math.min((row.share ?? 0) * 100, 100);
  return (
    <Box>
      <Stack
        direction="row"
        alignItems="baseline"
        justifyContent="space-between"
        gap={1}
      >
        <Typography sx={{ fontWeight: 500, minWidth: 0 }}>
          {row.label}
          {row.amounts && (
            <Typography
              component="span"
              variant="body2"
              color="text.secondary"
              sx={{ ml: 1, fontVariantNumeric: 'tabular-nums' }}
            >
              {row.amounts}
            </Typography>
          )}
        </Typography>
        {row.share !== undefined && (
          <Typography
            sx={{
              fontWeight: 700,
              fontVariantNumeric: 'tabular-nums',
              color: row.isOver
                ? isDark
                  ? amber[400]
                  : darken(amber[800], 0.25)
                : 'text.primary',
            }}
          >
            {Math.round(row.share * 100)}%
          </Typography>
        )}
      </Stack>
      <Box
        aria-hidden="true"
        sx={{ position: 'relative', height: 10, mt: 0.75, mb: 0.5 }}
      >
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            borderRadius: 5,
            bgcolor: alpha(theme.palette.text.primary, isDark ? 0.14 : 0.08),
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              height: '100%',
              width: `${width}%`,
              borderRadius: 5,
              bgcolor: row.isOver ? overColor : color,
            }}
          />
        </Box>
        {row.today !== undefined && (
          <Box
            sx={{
              position: 'absolute',
              top: -4,
              bottom: -4,
              left: `${Math.min(Math.max(row.today, 0), 1) * 100}%`,
              width: 3,
              transform: 'translateX(-50%)',
              borderRadius: 1,
              bgcolor: 'text.primary',
            }}
          />
        )}
      </Box>
    </Box>
  );
};

/**
 * "Already spent": this week, this month and the year as bars in the category's colour, each with a mark for today.
 * The week comes from the month's transactions, so it shows up once they load and stays hidden if they fail.
 */
const YearSpentProgress = ({
  view,
  position,
}: {
  view: YearCategoryView;
  position: YearPosition;
}) => {
  const { t } = useTranslation();
  const formatWhole = useFormatWholeCurrency();
  const colors = useGoalColors(view.category.color_gradient);
  const { thisMonth, plan, category } = view;
  const monthBudget =
    position.currentMonth > 0 && thisMonth?.has_budget && thisMonth.planned > 0
      ? thisMonth.planned
      : undefined;
  const today = new Date();

  const accountsRequest = useGetAccounts();
  const monthRequest = useGetCategoryMonthSpending(
    {
      month: position.currentMonth,
      year: position.year,
      cat_id: BigInt(category.category_id),
      type: TransactionType.Expense,
    },
    monthBudget !== undefined,
  );
  const accounts = useMemo(
    () =>
      new Map(
        (accountsRequest.data ?? []).map((account) => [
          String(account.account_id),
          account,
        ]),
      ),
    [accountsRequest.data],
  );

  if (position.isFuture) return null;
  const rows: ProgressRow[] = [];

  if (
    monthBudget !== undefined &&
    thisMonth &&
    monthRequest.data &&
    accountsRequest.data
  ) {
    const week = getWeekSpending(
      monthBudget,
      monthRequest.data,
      accounts,
      today,
    );
    const isOver =
      week.spent > week.budget + 0.005 || (week.budget <= 0 && week.spent > 0);
    // Nothing left and nothing spent: the week has nothing to say.
    if (week.budget > 0 || week.spent > 0)
      rows.push({
        key: 'week',
        label: t('budgetYear.dialog.thisWeek'),
        amounts: t('budgetYear.month.ofPlanned', {
          spent: formatWhole(week.spent),
          planned: formatWhole(week.budget),
        }),
        share:
          isOver || week.budget <= 0 ? undefined : week.spent / week.budget,
        isOver,
        today: week.daysGone / week.days,
      });
  }

  if (monthBudget !== undefined && thisMonth) {
    const daysInMonth = new Date(
      today.getFullYear(),
      today.getMonth() + 1,
      0,
    ).getDate();
    rows.push({
      key: 'month',
      label: getMonthsFullName(position.currentMonth),
      share: thisMonth.actual / monthBudget,
      isOver: thisMonth.actual > monthBudget,
      today: today.getDate() / daysInMonth,
    });
  }

  // With a margin, the year is everything it can spend; without one, the budgets so far.
  const yearSpent = plan ? plan.spent_ytd : category.actual_ytd;
  const yearTotal = plan ? plan.envelope : category.planned_ytd;
  if (yearTotal > 0) {
    const soFar = !plan && hasPace(position);
    let yearToday: number | undefined;
    if (position.currentMonth > 0) {
      const elapsed = dayOfYear(today);
      yearToday = plan
        ? elapsed / daysInYear(position.year)
        : elapsed /
          dayOfYear(new Date(position.year, position.currentMonth, 0));
    }
    rows.push({
      key: 'year',
      label: soFar
        ? t('budgetYear.dialog.yearSoFar', { year: position.year })
        : String(position.year),
      share: yearSpent / yearTotal,
      isOver: plan ? view.yearLeft < 0 : yearSpent > yearTotal,
      today: yearToday,
    });
  }

  if (rows.length === 0) return null;
  const hasToday = rows.some((row) => row.today !== undefined);

  return (
    <Box
      sx={{
        mt: 4,
        p: { xs: 2, sm: 2.5 },
        borderRadius: 4,
        bgcolor: 'background.paper',
        color: 'text.primary',
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        mb={1.5}
      >
        <Typography sx={{ fontWeight: 600 }}>
          {t('budgetYear.dialog.spentProgress')}
        </Typography>
        {hasToday && (
          <Stack direction="row" alignItems="center" gap={0.75}>
            <Box
              aria-hidden="true"
              sx={{
                width: 3,
                height: 16,
                borderRadius: 1,
                bgcolor: 'text.primary',
              }}
            />
            <Typography variant="body2" color="text.secondary">
              {t('budgetYear.dialog.today')}
            </Typography>
          </Stack>
        )}
      </Stack>
      <Stack gap={1.75}>
        {rows.map((row) => (
          <ProgressBar key={row.key} row={row} color={colors.tint} />
        ))}
      </Stack>
    </Box>
  );
};

export default YearSpentProgress;
