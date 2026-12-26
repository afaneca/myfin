import {
  ChevronRight,
  ExpandLess,
  ExpandMore,
  InfoOutlined,
} from '@mui/icons-material';
import {
  alpha,
  Box,
  ButtonBase,
  Collapse,
  IconButton,
  Stack,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { type ReactNode, useId } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useGetYearBudgets } from '../../../services/budget/budgetHooks.ts';
import type {
  AnnualPlanOverviewResponse,
  Budget,
  BudgetYearSummaryResponse,
} from '../../../services/budget/budgetServices.ts';
import {
  getMonthsFullName,
  getMonthsShortName,
} from '../../../utils/dateUtils.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import { yearBoardSx } from './AnnualPlanBlocks.tsx';

type EnabledOverview = Extract<AnnualPlanOverviewResponse, { enabled: true }>;

/** Spending within this share of the plan (or 1 currency unit) counts as "on plan". */
const ON_PLAN_TOLERANCE = 0.02;

const roundCents = (value: number) => Math.round(value * 100) / 100;

const CHART_WIDTH = 1200;
/** Height of the drawing in its own units; on screen it stretches to the space it gets. */
const VIEW_HEIGHT = 100;
/** Smallest height of the plot area, in pixels; it grows to fill the card's row. */
const CHART_MIN_HEIGHT = 112;
const COMPACT_CHART_MIN_HEIGHT = 88;
/** Room above the highest point, so the line and the dot never touch the top edge. */
const CHART_HEADROOM = 1.12;

type MonthTotals = { planned: number; spent: number };

/** Planned and spent in each month, for the categories that count for the budget. */
const getMonthTotals = (summary: BudgetYearSummaryResponse): MonthTotals[] => {
  const months = Array.from({ length: 12 }, () => ({ planned: 0, spent: 0 }));
  for (const category of summary.categories) {
    if (Number(category.exclude_from_budgets) === 1) continue;
    for (const month of category.months) {
      if (!month.has_budget || month.month < 1 || month.month > 12) continue;
      months[month.month - 1].planned += month.planned;
      months[month.month - 1].spent += month.actual;
    }
  }
  return months;
};

const accumulate = (months: MonthTotals[]) => {
  let planned = 0;
  let spent = 0;
  return months.map((month) => {
    planned += month.planned;
    spent += month.spent;
    return { planned, spent };
  });
};

const toneColor = (theme: Theme, planned: number, actual: number) => {
  if (planned <= 0 && actual <= 0) return theme.palette.text.secondary;
  if (planned <= 0) return theme.palette.error.main;
  const difference = actual - planned;
  if (Math.abs(difference) <= Math.max(1, planned * ON_PLAN_TOLERANCE)) {
    return theme.palette.info.main;
  }
  if (difference < 0) return theme.palette.success.main;
  return difference / planned > 0.25
    ? theme.palette.error.main
    : theme.palette.warning.main;
};

const ChartLegend = ({ color }: { color: string }) => {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <Stack
      direction="row"
      gap={2}
      aria-hidden="true"
      sx={{ fontSize: 11, color: 'text.secondary', whiteSpace: 'nowrap' }}
    >
      <Stack direction="row" alignItems="center" gap={0.75}>
        <Box sx={{ width: 12, height: 3, borderRadius: 2, bgcolor: color }} />
        {t('budgetYear.pulse.legendSpent')}
      </Stack>
      <Stack direction="row" alignItems="center" gap={0.75}>
        <Box
          sx={{
            width: 12,
            borderTop: '2px dashed',
            borderColor: alpha(theme.palette.text.primary, 0.4),
          }}
        />
        {t('budgetYear.pulse.legendPlanned')}
      </Stack>
    </Stack>
  );
};

/** Plan for the whole year as a dashed line, spending so far as a line over a soft area. */
const YearChart = ({
  months,
  lastMonth,
  color,
  minHeight,
}: {
  months: MonthTotals[];
  lastMonth: number;
  color: string;
  minHeight: number;
}) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const fillId = `year-pulse-fill-${useId()}`;
  const running = accumulate(months);
  const max =
    Math.max(
      ...running.map((month) => Math.max(month.planned, month.spent)),
      0.01,
    ) * CHART_HEADROOM;
  // January sits on the left edge and December on the right one, so the chart lines up with the
  // legend and the rest of the card instead of leaving half a column empty on each side.
  const share = (index: number) => index / 11;
  const x = (index: number) => share(index) * CHART_WIDTH;
  const y = (value: number) => VIEW_HEIGHT - (value / max) * VIEW_HEIGHT;
  const path = (values: number[]) =>
    values
      .map((value, index) => `${index ? 'L' : 'M'} ${x(index)} ${y(value)}`)
      .join(' ');
  const plannedLine = path(running.map((month) => month.planned));
  const spentLine = path(
    running.slice(0, lastMonth).map((month) => month.spent),
  );
  const spentArea =
    lastMonth > 1
      ? `${spentLine} L ${x(lastMonth - 1)} ${VIEW_HEIGHT} L ${x(0)} ${VIEW_HEIGHT} Z`
      : '';
  const current = lastMonth > 0 ? running[lastMonth - 1] : undefined;
  const plannedStroke = alpha(theme.palette.text.primary, 0.4);

  return (
    <Box
      role="img"
      aria-label={
        current
          ? t('budgetYear.pulse.chartLabel', {
              month: getMonthsFullName(lastMonth),
              spent: formatNumberAsCurrency.invoke(current.spent),
              planned: formatNumberAsCurrency.invoke(current.planned),
            })
          : undefined
      }
      sx={{
        minWidth: 0,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Box
        sx={{
          position: 'relative',
          flex: 1,
          minHeight,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Box
          component="svg"
          viewBox={`0 0 ${CHART_WIDTH} ${VIEW_HEIGHT}`}
          preserveAspectRatio="none"
          sx={{ display: 'block', width: '100%', height: '100%' }}
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          {spentArea && <path d={spentArea} fill={`url(#${fillId})`} />}
          <path
            d={plannedLine}
            fill="none"
            stroke={plannedStroke}
            strokeWidth={1.5}
            strokeDasharray="4 5"
            vectorEffect="non-scaling-stroke"
          />
          {lastMonth > 1 && (
            <path
              d={spentLine}
              fill="none"
              stroke={color}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </Box>
        {current && (
          <Box
            sx={{
              position: 'absolute',
              left: `${share(lastMonth - 1) * 100}%`,
              top: `${(y(current.spent) / VIEW_HEIGHT) * 100}%`,
              width: 9,
              height: 9,
              ml: '-4.5px',
              mt: '-4.5px',
              borderRadius: '50%',
              bgcolor: color,
              boxShadow: `0 0 0 4px ${alpha(color, 0.18)}`,
            }}
          />
        )}
      </Box>
      <MonthAxis highlight={lastMonth} />
    </Box>
  );
};

/** The months' initials under a chart, with January on the left edge and December on the right. */
const MonthAxis = ({ highlight }: { highlight?: number }) => (
  <Box aria-hidden="true" sx={{ position: 'relative', height: 15, mt: 0.75 }}>
    {Array.from({ length: 12 }, (_, index) => (
      <Typography
        key={getMonthsShortName(index + 1)}
        sx={{
          position: 'absolute',
          left: `${(index / 11) * 100}%`,
          // Centred under its point, except at the edges, where it lines up with them.
          transform:
            index === 0
              ? 'none'
              : index === 11
                ? 'translateX(-100%)'
                : 'translateX(-50%)',
          fontSize: 10,
          lineHeight: '15px',
          color: index + 1 === highlight ? 'text.primary' : 'text.secondary',
          fontWeight: index + 1 === highlight ? 700 : 400,
        }}
      >
        {getMonthsShortName(index + 1)
          .charAt(0)
          .toUpperCase()}
      </Typography>
    ))}
  </Box>
);

type PlanMonth = { income: number; expenses: number } | undefined;

/** Planned income and expenses of each month, from its budget; months without one stay empty. */
const getPlanMonths = (budgets: Budget[]): PlanMonth[] => {
  const months: PlanMonth[] = Array.from({ length: 12 }, () => undefined);
  for (const budget of budgets) {
    const month = Number(budget.month);
    if (month < 1 || month > 12) continue;
    const previous = months[month - 1];
    months[month - 1] = {
      income: (previous?.income ?? 0) + Number(budget.credit_amount),
      expenses: (previous?.expenses ?? 0) + Number(budget.debit_amount),
    };
  }
  return months;
};

const PlanLegend = ({ showMargins }: { showMargins: boolean }) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const item = (label: string, line: ReactNode) => (
    <Stack direction="row" alignItems="center" gap={0.75}>
      {line}
      {label}
    </Stack>
  );
  return (
    <Stack
      direction="row"
      gap={2}
      aria-hidden="true"
      sx={{ fontSize: 11, color: 'text.secondary', whiteSpace: 'nowrap' }}
    >
      {item(
        t('budgetYear.pulse.legendIncome'),
        <Box
          sx={{
            width: 12,
            height: 3,
            borderRadius: 2,
            bgcolor: theme.palette.success.main,
          }}
        />,
      )}
      {item(
        t('budgetYear.pulse.legendExpenses'),
        <Box
          sx={{
            width: 12,
            height: 3,
            borderRadius: 2,
            bgcolor: theme.palette.primary.main,
          }}
        />,
      )}
      {showMargins &&
        item(
          t('budgetYear.pulse.legendMargins'),
          <Box
            sx={{
              width: 12,
              height: 3,
              borderRadius: 2,
              bgcolor: theme.palette.warning.main,
            }}
          />,
        )}
    </Stack>
  );
};

/**
 * Planned income and expenses added up month by month. The yearly margins are spread evenly over
 * the year as a band on top of the expenses, and the gap left between that band and the income is
 * shaded: it is what the plan really leaves over.
 */
const PlanChart = ({
  months,
  margins,
  minHeight,
}: {
  months: PlanMonth[];
  margins: number;
  minHeight: number;
}) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const incomeColor = theme.palette.success.main;
  const expenseColor = theme.palette.primary.main;
  const marginColor = theme.palette.warning.main;

  let income = 0;
  let expenses = 0;
  const running = months.map((month) => {
    if (!month) return undefined;
    income += month.income;
    expenses += month.expenses;
    return { income, expenses };
  });
  const gapColor =
    income - expenses - margins < 0 ? theme.palette.error.main : incomeColor;
  // Scaled to what is drawn: the months with a budget and their share of the margins.
  const max =
    Math.max(
      ...running.map((point, index) =>
        point
          ? Math.max(
              point.income,
              point.expenses + (margins * (index + 1)) / 12,
            )
          : 0,
      ),
      0.01,
    ) * CHART_HEADROOM;
  const share = (index: number) => index / 11;
  const x = (index: number) => share(index) * CHART_WIDTH;
  const y = (value: number) => VIEW_HEIGHT - (value / max) * VIEW_HEIGHT;

  // Months in a row that have a budget; a month without one breaks the lines.
  const runs: number[][] = [];
  running.forEach((point, index) => {
    if (!point) return;
    const run = runs[runs.length - 1];
    if (run && run[run.length - 1] === index - 1) run.push(index);
    else runs.push([index]);
  });
  const path = (indexes: number[], value: (index: number) => number) =>
    indexes
      .map(
        (index, position) =>
          `${position ? 'L' : 'M'} ${x(index)} ${y(value(index))}`,
      )
      .join(' ');
  const incomeAt = (index: number) => running[index]?.income ?? 0;
  const expensesAt = (index: number) => running[index]?.expenses ?? 0;
  // A twelfth of the margins for each month, added up like the rest.
  const committedAt = (index: number) =>
    expensesAt(index) + (margins * (index + 1)) / 12;
  const showMargins = margins > 0;
  const singles = runs.filter((run) => run.length === 1).map((run) => run[0]);
  const dot = (left: number, value: number, color: string, key: string) => (
    <Box
      key={key}
      sx={{
        position: 'absolute',
        left: `${left * 100}%`,
        top: `${(y(value) / VIEW_HEIGHT) * 100}%`,
        width: 7,
        height: 7,
        ml: '-3.5px',
        mt: '-3.5px',
        borderRadius: '50%',
        bgcolor: color,
      }}
    />
  );
  const line = {
    fill: 'none',
    strokeWidth: 2.5,
    strokeLinejoin: 'round',
    strokeLinecap: 'round',
    vectorEffect: 'non-scaling-stroke',
  } as const;

  return (
    <Box
      role="img"
      aria-label={t('budgetYear.pulse.planChartLabel', {
        income: formatNumberAsCurrency.invoke(roundCents(income)),
        expenses: formatNumberAsCurrency.invoke(roundCents(expenses)),
        margins: formatNumberAsCurrency.invoke(roundCents(margins)),
      })}
      sx={{
        minWidth: 0,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Box
        sx={{
          position: 'relative',
          flex: 1,
          minHeight,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Box
          component="svg"
          viewBox={`0 0 ${CHART_WIDTH} ${VIEW_HEIGHT}`}
          preserveAspectRatio="none"
          sx={{ display: 'block', width: '100%', height: '100%' }}
        >
          {runs
            .filter((run) => run.length > 1)
            .map((run) => (
              <g key={run[0]}>
                <path
                  d={`${path(run, incomeAt)} ${path([...run].reverse(), committedAt).replace('M', 'L')} Z`}
                  fill={alpha(gapColor, 0.14)}
                />
                {showMargins && (
                  <>
                    <path
                      d={`${path(run, committedAt)} ${path([...run].reverse(), expensesAt).replace('M', 'L')} Z`}
                      fill={alpha(marginColor, 0.35)}
                    />
                    <path
                      d={path(run, committedAt)}
                      stroke={marginColor}
                      {...line}
                      strokeWidth={1.5}
                    />
                  </>
                )}
                <path d={path(run, incomeAt)} stroke={incomeColor} {...line} />
                <path
                  d={path(run, expensesAt)}
                  stroke={expenseColor}
                  {...line}
                />
              </g>
            ))}
        </Box>
        {singles.flatMap((index) => [
          dot(share(index), incomeAt(index), incomeColor, `i${index}`),
          dot(share(index), expensesAt(index), expenseColor, `e${index}`),
          ...(showMargins
            ? [dot(share(index), committedAt(index), marginColor, `m${index}`)]
            : []),
        ])}
      </Box>
      <MonthAxis />
    </Box>
  );
};

/** One figure in the row under the chart: the value first, what it is underneath. */
const Stat = ({
  label,
  value,
  color,
  onClick,
}: {
  label: string;
  value: ReactNode;
  color?: string;
  onClick?: () => void;
}) => {
  const content = (
    <>
      <Stack direction="row" alignItems="center" gap={0.25}>
        <Typography
          sx={{
            fontSize: 17,
            fontWeight: 700,
            lineHeight: 1.3,
            letterSpacing: '-0.01em',
            fontVariantNumeric: 'tabular-nums',
            color: color ?? 'text.primary',
            whiteSpace: 'nowrap',
          }}
        >
          {value}
        </Typography>
        {onClick && (
          <ChevronRight
            className="stat-chevron"
            sx={{
              fontSize: 18,
              color: 'text.secondary',
              transition: 'transform 150ms',
            }}
          />
        )}
      </Stack>
      <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.25 }}>
        {label}
      </Typography>
    </>
  );
  if (!onClick) return <Box sx={{ minWidth: 0 }}>{content}</Box>;
  return (
    <ButtonBase
      onClick={onClick}
      sx={{
        minWidth: 0,
        display: 'block',
        textAlign: 'left',
        borderRadius: 1,
        '&:hover .stat-chevron, &.Mui-focusVisible .stat-chevron': {
          transform: 'translateX(3px)',
          color: 'text.primary',
        },
      }}
    >
      {content}
    </ButtonBase>
  );
};

/**
 * The year in one card: a plain sentence with what was spent against what was planned, a chart of
 * both added up month by month, and a few figures underneath.
 */
const YearPulse = ({
  summary,
  overview,
  onLeftBudgetClick,
  action,
  compact = false,
  collapsed = false,
  onToggleCollapsed,
  figures,
}: {
  summary: BudgetYearSummaryResponse;
  overview?: EnabledOverview;
  onLeftBudgetClick?: () => void;
  /** Optional button such as a link to the year page: under the chart, or on the top line when collapsed. */
  action?: ReactNode;
  /** Shorter version for places where the card is not the main content, such as the budgets list. */
  compact?: boolean;
  /** Shows only the top line. */
  collapsed?: boolean;
  /** When given, the card shows a button to collapse and expand it. */
  onToggleCollapsed?: () => void;
  /** Figures to show under the chart instead of the card's own. */
  figures?: ReactNode[];
}) => {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const { totals } = summary;
  const lastMonth = summary.last_month_to_date;
  const months = getMonthTotals(summary);
  const difference = roundCents(totals.actual_ytd - totals.planned_ytd);
  const color = toneColor(theme, totals.planned_ytd, totals.actual_ytd);
  const restOfYear = roundCents(totals.planned_year - totals.planned_ytd);
  // Month names stay lowercase mid-sentence everywhere but in English.
  const monthName = (month: number) => {
    const name = getMonthsShortName(month).replace('.', '');
    return i18n.language.startsWith('en') ? name : name.toLocaleLowerCase();
  };

  // Before the year starts, the card shows its plan instead: the budgets' planned income minus
  // their planned expenses and the yearly margins, since a margin is money the categories may
  // still spend on top of their budgets.
  const yearBudgets = useGetYearBudgets(summary.year, lastMonth === 0);
  const planMonths = getPlanMonths(yearBudgets.data ?? []);
  const plannedIncome = roundCents(
    planMonths.reduce((sum, month) => sum + (month?.income ?? 0), 0),
  );
  const plannedExpenses = roundCents(
    planMonths.reduce((sum, month) => sum + (month?.expenses ?? 0), 0),
  );
  const margins = roundCents(
    (overview?.categories ?? []).reduce((sum, plan) => sum + plan.margin, 0),
  );
  const planBalance = roundCents(plannedIncome - plannedExpenses - margins);
  const notStarted =
    lastMonth === 0 &&
    planMonths.some(Boolean) &&
    (plannedIncome > 0 || plannedExpenses > 0);
  const planCaption =
    planBalance < 0
      ? t('budgetYear.pulse.plan.short')
      : plannedIncome > 0
        ? t('budgetYear.pulse.plan.leftShare', {
            percentage: Math.round((planBalance / plannedIncome) * 100),
          })
        : t('budgetYear.pulse.plan.left');
  const planFigure =
    planBalance < 0
      ? `−${formatNumberAsCurrency.invoke(-planBalance)}`
      : formatNumberAsCurrency.invoke(planBalance);
  const planColor =
    planBalance < 0 ? theme.palette.error.main : theme.palette.text.primary;

  let verdict = t('budgetYear.status.onPlan');
  if (totals.planned_ytd <= 0 && totals.actual_ytd <= 0) {
    verdict = t('budgetYear.status.none');
  } else if (totals.planned_ytd <= 0) {
    verdict = t('budgetYear.status.overWithoutPlan', {
      amount: formatNumberAsCurrency.invoke(difference),
    });
  } else if (color === theme.palette.success.main) {
    verdict = t('budgetYear.status.under', {
      amount: formatNumberAsCurrency.invoke(-difference),
    });
  } else if (color !== theme.palette.info.main) {
    verdict = t('budgetYear.status.over', {
      amount: formatNumberAsCurrency.invoke(difference),
      percentage: Math.round((difference / totals.planned_ytd) * 100),
    });
  }

  const pastMonths = months.slice(0, lastMonth);
  const peakIndex = pastMonths.reduce(
    (best, month, index) =>
      month.spent > pastMonths[best].spent ? index : best,
    0,
  );
  const plans = overview?.categories ?? [];
  const attention = plans.filter(
    (plan) => plan.pace === 'amber' || plan.pace === 'red',
  ).length;
  const leftBudget = overview?.left_budget.total ?? 0;

  // A year that has not started shows only what its plan adds up to.
  const planStats: ReactNode[] = [];
  if (notStarted) {
    planStats.push(
      <Stat
        key="plannedIncome"
        label={t('budgetYear.pulse.stat.plannedIncome')}
        value={formatNumberAsCurrency.invoke(plannedIncome)}
      />,
      <Stat
        key="plannedExpenses"
        label={t('budgetYear.pulse.stat.plannedExpenses')}
        value={formatNumberAsCurrency.invoke(plannedExpenses)}
      />,
    );
    if (margins > 0) {
      planStats.push(
        <Stat
          key="yearlyMargins"
          label={t('budgetYear.pulse.stat.yearlyMargins')}
          value={formatNumberAsCurrency.invoke(margins)}
        />,
      );
    }
  }
  const yearStats: ReactNode[] = [];
  if (lastMonth > 0) {
    yearStats.push(
      <Stat
        key="average"
        label={t('budgetYear.pulse.stat.average')}
        value={formatNumberAsCurrency.invoke(
          roundCents(totals.actual_ytd / lastMonth),
        )}
      />,
    );
  }
  if (overview && plans.length > 0) {
    yearStats.push(
      <Stat
        key="onPace"
        label={t('budgetYear.pulse.stat.onPace')}
        value={`${plans.length - attention} / ${plans.length}`}
      />,
      <Stat
        key="attention"
        label={t('budgetYear.pulse.stat.attention', { count: attention })}
        value={attention}
        color={attention > 0 ? theme.palette.error.main : undefined}
      />,
    );
  }
  if (overview && overview.left_budget.months.length > 0) {
    yearStats.push(
      <Stat
        key="leftBudget"
        label={t('budgetYear.pulse.stat.leftBudget')}
        value={formatNumberAsCurrency.invoke(leftBudget)}
        color={leftBudget < 0 ? theme.palette.error.main : undefined}
        onClick={onLeftBudgetClick}
      />,
    );
  }
  if (!overview) {
    if (lastMonth > 1 && pastMonths[peakIndex].spent > 0) {
      yearStats.push(
        <Stat
          key="peak"
          label={t('budgetYear.pulse.stat.peakMonth', {
            month: getMonthsFullName(peakIndex + 1),
          })}
          value={formatNumberAsCurrency.invoke(pastMonths[peakIndex].spent)}
        />,
      );
    }
    if (lastMonth < 12) {
      yearStats.push(
        <Stat
          key="rest"
          label={t('budgetYear.pulse.stat.restOfYear')}
          value={formatNumberAsCurrency.invoke(restOfYear)}
        />,
      );
    }
    if (totals.unbudgeted_actual_ytd > 0) {
      yearStats.push(
        <Stat
          key="unbudgeted"
          label={t('budgetYear.pulse.stat.unbudgeted')}
          value={formatNumberAsCurrency.invoke(totals.unbudgeted_actual_ytd)}
          color={theme.palette.warning.main}
        />,
      );
    }
  }

  const stats = figures ?? (notStarted ? planStats : yearStats);

  const headline = (
    <Trans
      i18nKey="budgetYear.pulse.headline"
      values={{
        spent: formatNumberAsCurrency.invoke(totals.actual_ytd),
        planned: formatNumberAsCurrency.invoke(totals.planned_ytd),
      }}
      components={{ b: <b /> }}
    />
  );
  const pillColor = color;
  const headlineSx = {
    color: 'text.secondary',
    '& b': {
      color: 'text.primary',
      fontWeight: 700,
      letterSpacing: '-0.02em',
      fontVariantNumeric: 'tabular-nums',
      whiteSpace: 'nowrap',
    },
  } as const;
  const verdictPill = (
    <Box
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: 1.25,
        py: 0.5,
        borderRadius: 999,
        fontSize: 13,
        fontWeight: 600,
        whiteSpace: 'nowrap',
        color: pillColor,
        bgcolor: alpha(pillColor, 0.12),
      }}
    >
      <Box
        sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: pillColor }}
      />
      {verdict}
    </Box>
  );
  const period = (
    <Stack direction="row" alignItems="center" gap={0.75}>
      <Typography
        sx={{
          fontSize: 12,
          fontWeight: 600,
          color: 'text.secondary',
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          whiteSpace: 'nowrap',
        }}
      >
        {notStarted
          ? t('budgetYear.pulse.planPeriod', { year: summary.year })
          : lastMonth > 0
            ? t('budgetYear.pulse.period', {
                year: summary.year,
                from: monthName(1),
                to: monthName(lastMonth),
              })
            : String(summary.year)}
      </Typography>
      {lastMonth === 0 && (
        <Tooltip title={t('budgetYear.nothingToDate')}>
          <InfoOutlined
            tabIndex={0}
            aria-label={t('budgetYear.nothingToDate')}
            sx={{ fontSize: 16, color: 'text.disabled' }}
          />
        </Tooltip>
      )}
    </Stack>
  );
  const toggle = onToggleCollapsed && (
    <Tooltip
      title={
        collapsed
          ? t('budgetYear.pulse.expand')
          : t('budgetYear.pulse.collapse')
      }
    >
      <IconButton
        size="small"
        onClick={onToggleCollapsed}
        aria-expanded={!collapsed}
        aria-label={
          collapsed
            ? t('budgetYear.pulse.expand')
            : t('budgetYear.pulse.collapse')
        }
        sx={{ color: 'text.secondary', mr: -0.5 }}
      >
        {collapsed ? <ExpandMore /> : <ExpandLess />}
      </IconButton>
    </Tooltip>
  );

  return (
    <Box
      sx={{
        ...yearBoardSx(theme),
        p: compact ? { xs: 2, md: 2.5 } : { xs: 2, md: 3 },
        py: collapsed ? { xs: 1.25, md: 1.25 } : undefined,
      }}
    >
      <Stack direction="row" alignItems="center" gap={2} sx={{ minHeight: 32 }}>
        {period}
        {collapsed && (
          <Stack
            direction="row"
            alignItems="center"
            gap={1.5}
            sx={{ minWidth: 0, flex: 1, display: { xs: 'none', sm: 'flex' } }}
          >
            {notStarted ? (
              <Typography noWrap sx={{ fontSize: 15, color: 'text.secondary' }}>
                <Box
                  component="b"
                  sx={{
                    color: planColor,
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {planFigure}
                </Box>{' '}
                {planCaption}
              </Typography>
            ) : (
              <>
                <Typography noWrap sx={{ ...headlineSx, fontSize: 15 }}>
                  {headline}
                </Typography>
                <Box sx={{ display: { xs: 'none', md: 'block' } }}>
                  {verdictPill}
                </Box>
              </>
            )}
          </Stack>
        )}
        <Box sx={{ flex: collapsed ? undefined : 1 }} />
        {!collapsed && (notStarted || lastMonth > 0) && (
          <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
            {notStarted ? (
              <PlanLegend showMargins={margins > 0} />
            ) : (
              <ChartLegend color={color} />
            )}
          </Box>
        )}
        {collapsed && action}
        {toggle}
      </Stack>

      <Collapse in={!collapsed} unmountOnExit>
        <Box
          sx={{
            mt: compact ? 1 : 2,
            display: 'grid',
            gridTemplateColumns: {
              xs: 'minmax(0, 1fr)',
              md: 'minmax(0, 5fr) minmax(0, 7fr)',
            },
            columnGap: 5,
            rowGap: compact ? 2 : 3,
            alignItems: 'stretch',
          }}
        >
          <Box
            minWidth={0}
            sx={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-end',
              pb: { md: compact ? 2.5 : 3 },
            }}
          >
            {notStarted ? (
              <Box>
                <Typography
                  component="p"
                  sx={{
                    fontSize: compact ? { xs: 30, sm: 34 } : { xs: 34, sm: 42 },
                    fontWeight: 700,
                    lineHeight: 1.1,
                    letterSpacing: '-0.03em',
                    fontVariantNumeric: 'tabular-nums',
                    color: planColor,
                  }}
                >
                  {planFigure}
                </Typography>
                <Typography
                  component="p"
                  sx={{ mt: 0.75, fontSize: 14, color: 'text.secondary' }}
                >
                  {planCaption}
                  <Tooltip title={t('budgetYear.pulse.planHint')}>
                    <InfoOutlined
                      tabIndex={0}
                      aria-label={t('budgetYear.pulse.planHint')}
                      sx={{
                        fontSize: 16,
                        ml: 0.75,
                        verticalAlign: 'middle',
                        color: 'text.disabled',
                      }}
                    />
                  </Tooltip>
                </Typography>
              </Box>
            ) : (
              <>
                <Typography
                  component="p"
                  sx={{
                    ...headlineSx,
                    fontSize: compact ? { xs: 18, sm: 21 } : { xs: 20, sm: 24 },
                    lineHeight: 1.4,
                    textWrap: 'balance',
                  }}
                >
                  {headline}
                  <Tooltip title={t('budgetYear.plannedToDateHint')}>
                    <InfoOutlined
                      tabIndex={0}
                      aria-label={t('budgetYear.plannedToDateHint')}
                      sx={{
                        fontSize: 16,
                        ml: 0.75,
                        verticalAlign: 'middle',
                        color: 'text.disabled',
                      }}
                    />
                  </Tooltip>
                </Typography>
                <Box sx={{ mt: compact ? 1 : 1.5 }}>{verdictPill}</Box>
              </>
            )}
          </Box>
          {notStarted ? (
            <PlanChart
              months={planMonths}
              margins={margins}
              minHeight={compact ? COMPACT_CHART_MIN_HEIGHT : CHART_MIN_HEIGHT}
            />
          ) : (
            <YearChart
              months={months}
              lastMonth={lastMonth}
              color={color}
              minHeight={compact ? COMPACT_CHART_MIN_HEIGHT : CHART_MIN_HEIGHT}
            />
          )}
        </Box>

        {(stats.length > 0 || action) && (
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            alignItems={{ xs: 'stretch', sm: 'center' }}
            flexWrap={{ sm: 'wrap' }}
            gap={2}
            sx={{
              mt: compact ? 2 : 3,
              pt: compact ? 1.5 : 2,
              borderTop: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Box
              sx={{
                // Keeps the width of its figures, so the action wraps instead of covering them
                flex: '1 0 auto',
                display: 'grid',
                gridTemplateColumns: {
                  xs: 'repeat(2, minmax(0, 1fr))',
                  md: `repeat(${stats.length}, max-content)`,
                },
                rowGap: 2,
                columnGap: { xs: 2, md: 3 },
                '& > * + *': {
                  borderLeft: { md: '1px solid' },
                  borderColor: { md: 'divider' },
                  pl: { md: 3 },
                },
              }}
            >
              {stats}
            </Box>
            {action}
          </Stack>
        )}
      </Collapse>
    </Box>
  );
};

export default YearPulse;
