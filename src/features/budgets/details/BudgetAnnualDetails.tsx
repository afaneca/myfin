import { CalendarMonthOutlined, ChevronRight } from '@mui/icons-material';
import {
  alpha,
  Box,
  Button,
  Chip,
  Stack,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import localStore from '../../../data/localStore.ts';
import { ROUTE_BUDGET_YEAR_SUMMARY } from '../../../providers/RoutesProvider.tsx';
import { useUserData } from '../../../providers/UserProvider.tsx';
import {
  useGetAnnualPlanConfig,
  useGetAnnualPlanOverview,
  useGetBudgetYearSummary,
} from '../../../services/budget/budgetHooks.ts';
import type {
  AnnualPlanCategory,
  AnnualPlanOverviewResponse,
} from '../../../services/budget/budgetServices.ts';
import { getCurrentYear, getMonthsFullName } from '../../../utils/dateUtils.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import {
  getRemainingForYear,
  MonthResults,
  PaceChip,
  structuredTooltipSlotProps,
  type TooltipContent,
  TooltipLines,
  tooltipText,
  useRemainingText,
  YearMeter,
} from '../year/AnnualPlanBlocks.tsx';
import YearPulse from '../year/YearPulse.tsx';

type CategoryAmount = { category_id: bigint; amount: number };

/** What the yearly plan says about one expense category of the budget being viewed. */
export type BudgetRowAnnual = {
  year: number;
  /** Month of the budget being viewed. */
  month: number;
  /** Whether that month is already closed for the yearly plan. */
  monthClosed: boolean;
  currentMonth: number;
  plan?: AnnualPlanCategory;
  /** Year to date, for categories without a yearly margin. */
  ytd?: { planned: number; actual: number; lastMonth: number };
  /** Leftovers of this month sent to other categories (closed months only). */
  sent: CategoryAmount[];
  /** Leftovers this month received from other categories (closed months only). */
  received: CategoryAmount[];
  /** What left the budget this month (closed months, categories without a yearly margin). */
  leftBudget?: number;
  /** Configured share of the leftovers sent to each destination. */
  rules: Array<{ category_id: bigint; percent: number }>;
  categoryNames: Map<string, string>;
};

type EnabledOverview = Extract<AnnualPlanOverviewResponse, { enabled: true }>;

/** Adds up amounts per category and sorts them from the largest. */
const mergeByCategory = (items: CategoryAmount[]) => {
  const totals = new Map<string, CategoryAmount>();
  for (const item of items) {
    const key = item.category_id.toString();
    const current = totals.get(key);
    totals.set(key, {
      category_id: item.category_id,
      amount: Math.round(((current?.amount ?? 0) + item.amount) * 100) / 100,
    });
  }
  return [...totals.values()].sort((a, b) => b.amount - a.amount);
};

/** Every transfer of leftovers between two categories, for one month or for the whole year. */
const getTransfers = (overview: EnabledOverview, month?: number) => {
  const transfers: Array<{
    source: bigint;
    destination: bigint;
    amount: number;
  }> = [];
  for (const plan of overview.categories) {
    const items =
      month === undefined
        ? plan.received_from
        : (plan.months.find((item) => item.month === month)?.received_from ??
          []);
    for (const item of items) {
      if (item.amount > 0) {
        transfers.push({
          source: item.category_id,
          destination: plan.category_id,
          amount: item.amount,
        });
      }
    }
  }
  return transfers.sort((a, b) => b.amount - a.amount);
};

export type AnnualAlert = 'exceeded' | 'noSlack' | 'fast';

/** Whether a category already went over its year (budgets plus margin), is about to, or is spending fast. */
export const getAnnualAlert = (
  plan: AnnualPlanCategory,
  currentMonth: number,
): AnnualAlert | undefined => {
  if (plan.spent_ytd > plan.envelope) return 'exceeded';
  if (getRemainingForYear(plan, currentMonth) < 0 || plan.pace === 'red') {
    return 'noSlack';
  }
  if (plan.pace === 'amber') return 'fast';
  return undefined;
};

/** Loads the yearly plan once for the budget screen and prepares what each expense row needs. */
export const useBudgetAnnualData = ({
  enabled,
  year,
  month,
  categoryNames,
}: {
  enabled: boolean;
  year: number;
  month: number;
  categoryNames: Map<string, string>;
}) => {
  const overviewRequest = useGetAnnualPlanOverview(year, enabled);
  const summaryRequest = useGetBudgetYearSummary(year, enabled);
  const configRequest = useGetAnnualPlanConfig(year, enabled);
  const overview =
    overviewRequest.data?.enabled && overviewRequest.data.year === year
      ? overviewRequest.data
      : undefined;
  const summary =
    summaryRequest.data?.year === year ? summaryRequest.data : undefined;
  const config =
    configRequest.data?.year === year ? configRequest.data : undefined;

  const rows = useMemo(() => {
    const result = new Map<string, BudgetRowAnnual>();
    if (!enabled || !overview) return result;
    const monthClosed = month <= overview.closed_months;
    const plans = new Map(
      overview.categories.map((plan) => [plan.category_id.toString(), plan]),
    );
    const monthTransfers = monthClosed ? getTransfers(overview, month) : [];
    const leftMonth = overview.left_budget.months.find(
      (item) => item.month === month,
    );
    const ids = new Set<string>([
      ...plans.keys(),
      ...(summary?.categories ?? []).map((item) => item.category_id.toString()),
      ...(config?.routes ?? []).map((route) =>
        route.source_category_id.toString(),
      ),
    ]);
    for (const id of ids) {
      const plan = plans.get(id);
      const ytdCategory = summary?.categories.find(
        (item) => item.category_id.toString() === id,
      );
      result.set(id, {
        year,
        month,
        monthClosed,
        currentMonth: overview.current_month,
        plan,
        ytd:
          !plan && ytdCategory && summary
            ? {
                planned: ytdCategory.planned_ytd,
                actual: ytdCategory.actual_ytd,
                lastMonth: summary.last_month_to_date,
              }
            : undefined,
        sent: mergeByCategory(
          monthTransfers
            .filter((item) => item.source.toString() === id)
            .map((item) => ({
              category_id: item.destination,
              amount: item.amount,
            })),
        ),
        received: mergeByCategory(
          monthTransfers
            .filter((item) => item.destination.toString() === id)
            .map((item) => ({ category_id: item.source, amount: item.amount })),
        ),
        leftBudget: plan
          ? undefined
          : leftMonth?.categories.find(
              (item) => item.category_id.toString() === id,
            )?.amount,
        rules: (config?.routes ?? [])
          .filter((route) => route.source_category_id.toString() === id)
          .map((route) => ({
            category_id: route.destination_category_id,
            percent: route.percent,
          })),
        categoryNames,
      });
    }
    return result;
  }, [enabled, overview, summary, config, month, year, categoryNames]);

  return { overview, rows };
};

const useCategoryName = (categoryNames: Map<string, string>) => {
  const { t } = useTranslation();
  return (categoryId: bigint) =>
    categoryNames.get(categoryId.toString()) ??
    t('budgetYear.plan.flow.unknownCategory');
};

/** Small chip on the compact row when a category went over its year, or is about to. */
export const AnnualRowBadge = ({ annual }: { annual?: BudgetRowAnnual }) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const plan = annual?.plan;
  if (!annual || !plan) return null;
  const alert = getAnnualAlert(plan, annual.currentMonth);
  if (!alert) return null;
  const remaining = getRemainingForYear(plan, annual.currentMonth);
  const color =
    alert === 'fast' ? theme.palette.warning.main : theme.palette.error.main;
  const tooltip: TooltipContent = {
    title: t(`budgetDetails.annual.alert.${alert}`),
    rows: [
      {
        label: t('budgetDetails.annual.spentInYear'),
        value: formatNumberAsCurrency.invoke(plan.spent_ytd),
      },
      {
        label: t('budgetDetails.annual.expectedToday'),
        value: formatNumberAsCurrency.invoke(plan.expected_to_date),
      },
      {
        label: t('budgetDetails.annual.envelope'),
        value: formatNumberAsCurrency.invoke(plan.envelope),
      },
      {
        label: t('budgetDetails.annual.availableUntilDecember'),
        value: formatNumberAsCurrency.invoke(remaining),
        strong: true,
      },
    ],
    note: t(`budgetDetails.annual.alertHint.${alert}`),
  };
  return (
    <Tooltip
      title={<TooltipLines content={tooltip} />}
      slotProps={structuredTooltipSlotProps}
    >
      <Chip
        size="small"
        tabIndex={0}
        aria-label={tooltipText(tooltip)}
        icon={<CalendarMonthOutlined />}
        label={t(`budgetDetails.annual.alert.${alert}`)}
        sx={{
          height: 18,
          maxWidth: '100%',
          fontSize: 11,
          fontWeight: 600,
          borderRadius: 1,
          '& .MuiChip-label': { px: 0.75 },
          color,
          bgcolor: alpha(color, 0.12),
          border: '1px solid',
          borderColor: alpha(color, 0.4),
          '& .MuiChip-icon': { color: 'inherit', fontSize: 14 },
        }}
      />
    </Tooltip>
  );
};

/** Small figure with its label, used side by side in the year section. */
const Figure = ({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) => (
  <Box sx={{ minWidth: 0 }}>
    <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
      {label}
    </Typography>
    <Typography
      sx={{
        fontSize: 15,
        fontWeight: 700,
        color,
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
      }}
    >
      {value}
    </Typography>
  </Box>
);

/** One label and value per line, with the value aligned to the right. */
const ValueRow = ({
  label,
  value,
  color,
}: {
  label: ReactNode;
  value: string;
  color?: string;
}) => (
  <Stack
    direction="row"
    justifyContent="space-between"
    alignItems="baseline"
    gap={2}
    sx={{ py: 0.5 }}
  >
    <Typography sx={{ fontSize: 13, minWidth: 0 }}>{label}</Typography>
    <Typography
      sx={{
        fontSize: 13,
        fontWeight: 600,
        color,
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
      }}
    >
      {value}
    </Typography>
  </Stack>
);

const SectionTitle = ({ title, hint }: { title: string; hint?: string }) => (
  <Box sx={{ mb: 0.5 }}>
    <Typography sx={{ fontSize: 12, fontWeight: 650 }}>{title}</Typography>
    {hint && (
      <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
        {hint}
      </Typography>
    )}
  </Box>
);

/** What happens to this month's leftovers: what was sent and received, or where they go when it closes. */
const LeftoverLines = ({ annual }: { annual: BudgetRowAnnual }) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const name = useCategoryName(annual.categoryNames);
  const monthName = getMonthsFullName(annual.month);
  const tracked = Boolean(annual.plan);
  const restLabel = t(
    tracked
      ? 'budgetDetails.annual.staysInCategory'
      : 'budgetDetails.annual.leavesBudget',
  );

  if (annual.monthClosed) {
    const hasLeft = annual.leftBudget !== undefined && annual.leftBudget !== 0;
    const empty = !annual.sent.length && !annual.received.length && !hasLeft;
    return (
      <Box>
        <SectionTitle
          title={t('budgetDetails.annual.leftoversClosedTitle', {
            month: monthName,
          })}
          hint={
            empty
              ? t('budgetDetails.annual.noLeftoverMoves', { month: monthName })
              : undefined
          }
        />
        {annual.sent.map((item) => (
          <ValueRow
            key={`sent-${item.category_id}`}
            label={`↗ ${t('budgetDetails.annual.sentTo', {
              category: name(item.category_id),
            })}`}
            value={formatNumberAsCurrency.invoke(item.amount)}
          />
        ))}
        {annual.received.map((item) => (
          <ValueRow
            key={`received-${item.category_id}`}
            label={`↙ ${t('budgetDetails.annual.receivedFrom', {
              category: name(item.category_id),
            })}`}
            value={formatNumberAsCurrency.invoke(item.amount)}
          />
        ))}
        {hasLeft && annual.leftBudget !== undefined && (
          <ValueRow
            label={t(
              annual.leftBudget > 0
                ? 'budgetDetails.annual.leftBudgetRow'
                : 'budgetDetails.annual.overspentRow',
            )}
            value={formatNumberAsCurrency.invoke(annual.leftBudget)}
            color={annual.leftBudget < 0 ? theme.palette.error.main : undefined}
          />
        )}
      </Box>
    );
  }

  const totalPercent = annual.rules.reduce(
    (sum, rule) => sum + rule.percent,
    0,
  );
  return (
    <Box>
      <SectionTitle
        title={t('budgetDetails.annual.leftoversOpenTitle', {
          month: monthName,
        })}
        hint={t('budgetDetails.annual.leftoversOpenHint')}
      />
      {annual.rules.map((rule) => (
        <ValueRow
          key={rule.category_id.toString()}
          label={`↗ ${name(rule.category_id)}`}
          value={`${rule.percent}%`}
        />
      ))}
      {totalPercent < 100 && (
        <ValueRow label={restLabel} value={`${100 - totalPercent}%`} />
      )}
    </Box>
  );
};

/** Year section shown when an expense row is expanded. */
export const AnnualRowDetails = ({ annual }: { annual: BudgetRowAnnual }) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const remainingText = useRemainingText();
  const plan = annual.plan;
  const remaining = plan ? remainingText(plan, annual.currentMonth) : undefined;
  const ytdDifference = annual.ytd
    ? Math.round((annual.ytd.planned - annual.ytd.actual) * 100) / 100
    : 0;

  return (
    <Box
      role="region"
      aria-label={t('budgetDetails.annual.sectionTitle', { year: annual.year })}
      sx={{
        mt: 1,
        border: '1px solid',
        borderColor: alpha(theme.palette.text.primary, 0.08),
        borderRadius: 1.5,
        background: alpha(theme.palette.text.primary, 0.035),
        p: { xs: 1.25, sm: 1.5 },
        display: 'flex',
        flexDirection: 'column',
        gap: 1.5,
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        gap={1}
      >
        <Box>
          <Typography sx={{ fontSize: 13, fontWeight: 650 }}>
            {t('budgetDetails.annual.sectionTitle', { year: annual.year })}
          </Typography>
          {!plan && annual.ytd && (
            <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
              {t('budgetDetails.annual.ytdRange', {
                month: getMonthsFullName(Math.max(annual.ytd.lastMonth, 1)),
              })}
            </Typography>
          )}
        </Box>
        <Button
          size="small"
          endIcon={<ChevronRight sx={{ fontSize: 16 }} />}
          onClick={() =>
            navigate(`${ROUTE_BUDGET_YEAR_SUMMARY}?year=${annual.year}`)
          }
          sx={{ textTransform: 'none', fontSize: 12, py: 0, minHeight: 0 }}
        >
          {t('budgetDetails.annual.openYear')}
        </Button>
      </Stack>

      {plan && remaining && (
        <Stack gap={1.5}>
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            gap={1}
            flexWrap="wrap"
          >
            <Box>
              <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                {t('budgetDetails.annual.availableUntilDecember')}
              </Typography>
              <Typography
                sx={{
                  fontSize: 20,
                  fontWeight: 700,
                  lineHeight: 1.3,
                  fontVariantNumeric: 'tabular-nums',
                  color:
                    remaining.remaining < 0 ? 'error.main' : 'text.primary',
                }}
              >
                {formatNumberAsCurrency.invoke(remaining.remaining)}
              </Typography>
              {remaining.perMonthText && (
                <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                  {remaining.perMonthText}
                </Typography>
              )}
            </Box>
            <PaceChip plan={plan} />
          </Stack>
          <YearMeter plan={plan} remaining={remaining.remaining} />
          <Box>
            <Typography
              sx={{ fontSize: 11, color: 'text.secondary', mb: 0.75 }}
            >
              {t('budgetYear.plan.months.title')}
            </Typography>
            <MonthResults
              plan={plan}
              currentMonth={annual.currentMonth}
              categoryNames={annual.categoryNames}
            />
          </Box>
        </Stack>
      )}

      {!plan && annual.ytd && (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 1.5,
          }}
        >
          <Figure
            label={t('budgetDetails.annual.spentInYear')}
            value={formatNumberAsCurrency.invoke(annual.ytd.actual)}
          />
          <Figure
            label={t('budgetDetails.annual.budgetedInYear')}
            value={formatNumberAsCurrency.invoke(annual.ytd.planned)}
          />
          <Figure
            label={t(
              ytdDifference < 0
                ? 'budgetDetails.annual.overBudget'
                : 'budgetDetails.annual.underBudget',
            )}
            value={formatNumberAsCurrency.invoke(Math.abs(ytdDifference))}
            color={
              ytdDifference < 0
                ? theme.palette.error.main
                : theme.palette.success.main
            }
          />
        </Box>
      )}

      <Box
        sx={{
          borderTop: '1px solid',
          borderColor: alpha(theme.palette.text.primary, 0.08),
          pt: 1.25,
        }}
      >
        <LeftoverLines annual={annual} />
      </Box>
    </Box>
  );
};

/** The current year at a glance on the budgets list, with a way into the year page; hidden when annual planning is off. */
export const BudgetListAnnualStrip = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { userSessionData } = useUserData();
  const enabled = Boolean(userSessionData?.annual_planning_enabled);
  const year = getCurrentYear();
  const [collapsed, setCollapsed] = useState(() =>
    localStore.getYearCardCollapsed(),
  );
  const overviewRequest = useGetAnnualPlanOverview(year, enabled);
  const summaryRequest = useGetBudgetYearSummary(year, enabled);
  const overview =
    overviewRequest.data?.enabled && overviewRequest.data.year === year
      ? overviewRequest.data
      : undefined;
  const summary = summaryRequest.data;
  if (!enabled || !summary || summary.year !== year) return null;
  return (
    <Box sx={{ mb: 2 }}>
      <YearPulse
        summary={summary}
        overview={overview}
        compact
        collapsed={collapsed}
        onToggleCollapsed={() => {
          localStore.setYearCardCollapsed(!collapsed);
          setCollapsed(!collapsed);
        }}
        action={
          <Button
            variant="outlined"
            size="small"
            endIcon={<ChevronRight />}
            onClick={() =>
              navigate(`${ROUTE_BUDGET_YEAR_SUMMARY}?year=${year}`)
            }
            sx={{
              flexShrink: 0,
              pl: 1.75,
              pr: 1.25,
              py: 0.75,
              // Capitals have no descenders, so the default line height leaves more room above
              // the text than below; a line height of 1 centres the letters themselves.
              lineHeight: 1,
              '& .MuiButton-endIcon': { ml: 0.25, mr: -0.5 },
            }}
          >
            {t('budgetYear.pulse.open')}
          </Button>
        }
      />
    </Box>
  );
};
