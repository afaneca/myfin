import {
  CalendarMonthOutlined,
  ChevronLeft,
  ChevronRight,
  Close,
} from '@mui/icons-material';
import {
  alpha,
  Box,
  Button,
  ButtonBase,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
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
  LeftBudgetSection,
  MonthResults,
  PaceChip,
  structuredTooltipSlotProps,
  type TooltipContent,
  TooltipLines,
  tooltipText,
  useRemainingText,
  YearMeter,
} from '../year/AnnualPlanBlocks.tsx';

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

const sumAmounts = (items: CategoryAmount[]) =>
  Math.round(items.reduce((sum, item) => sum + item.amount, 0) * 100) / 100;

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
          height: 22,
          fontSize: 11,
          fontWeight: 600,
          borderRadius: 1,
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

type StripTileProps = {
  label: string;
  value: string;
  caption: string;
  color?: string;
  onClick: () => void;
};

const StripTile = ({
  label,
  value,
  caption,
  color,
  onClick,
}: StripTileProps) => {
  const theme = useTheme();
  return (
    <ButtonBase
      onClick={onClick}
      aria-haspopup="dialog"
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1,
        textAlign: 'left',
        borderRadius: 1.5,
        px: 1.5,
        py: 1.25,
        border: '1px solid',
        borderColor: alpha(theme.palette.text.primary, 0.08),
        bgcolor: alpha(theme.palette.text.primary, 0.03),
        transition: 'background-color 150ms, border-color 150ms',
        '&:hover, &:focus-visible': {
          bgcolor: alpha(theme.palette.text.primary, 0.07),
          borderColor: alpha(theme.palette.text.primary, 0.18),
        },
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          {label}
        </Typography>
        <Typography
          sx={{
            fontSize: 20,
            fontWeight: 700,
            lineHeight: 1.3,
            color,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {value}
        </Typography>
        <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
          {caption}
        </Typography>
      </Box>
      <ChevronRight sx={{ color: 'text.secondary', flexShrink: 0 }} />
    </ButtonBase>
  );
};

const InfoDialog = ({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) => {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ pr: 6 }}>
        {title}
        <IconButton
          aria-label={t('common.close')}
          onClick={onClose}
          sx={{ position: 'absolute', right: 12, top: 12 }}
        >
          <Close />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>{children}</DialogContent>
    </Dialog>
  );
};

const AmountRow = ({
  label,
  amount,
  strong,
  danger,
}: {
  label: ReactNode;
  amount: string;
  strong?: boolean;
  danger?: boolean;
}) => (
  <Stack
    direction="row"
    justifyContent="space-between"
    gap={2}
    sx={{ py: 0.75, borderBottom: '1px solid', borderColor: 'divider' }}
  >
    <Typography sx={{ fontSize: 14, fontWeight: strong ? 700 : 400 }}>
      {label}
    </Typography>
    <Typography
      sx={{
        fontSize: 14,
        fontWeight: strong ? 700 : 500,
        whiteSpace: 'nowrap',
        fontVariantNumeric: 'tabular-nums',
        color: danger ? 'error.main' : undefined,
      }}
    >
      {amount}
    </Typography>
  </Stack>
);

/** Yearly plan summary for the budgets list: three tiles that open the details. */
export const BudgetAnnualStrip = ({
  overview,
  categoryNames,
  onPreviousYear,
  onNextYear,
}: {
  overview: EnabledOverview;
  categoryNames: Map<string, string>;
  onPreviousYear: () => void;
  onNextYear: () => void;
}) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const name = useCategoryName(categoryNames);
  const [dialog, setDialog] = useState<'left' | 'routed' | 'watch' | null>(
    null,
  );
  const year = overview.year;
  const leftAmount = overview.left_budget.total;
  const transfers = getTransfers(overview);
  const routedAmount = sumAmounts(
    transfers.map((item) => ({
      category_id: item.destination,
      amount: item.amount,
    })),
  );
  const watched = overview.categories
    .map((plan) => ({
      plan,
      alert: getAnnualAlert(plan, overview.current_month),
    }))
    .filter(
      (item): item is { plan: AnnualPlanCategory; alert: AnnualAlert } =>
        item.alert !== undefined,
    )
    .sort((a, b) => {
      const rank = { exceeded: 0, noSlack: 1, fast: 2 };
      return rank[a.alert] - rank[b.alert];
    });

  const period = String(year);

  return (
    <Box
      sx={{
        mb: 2,
        p: 2,
        borderRadius: 2,
        border: '1px solid',
        borderColor: alpha(theme.palette.text.primary, 0.08),
        background:
          theme.palette.mode === 'dark'
            ? 'linear-gradient(110deg, #14202d, #111b27)'
            : theme.palette.background.paper,
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        gap={1}
        sx={{ mb: 1.5 }}
      >
        <Stack direction="row" alignItems="center" gap={1}>
          <Box
            sx={{
              width: 34,
              height: 34,
              borderRadius: 1.5,
              display: 'grid',
              placeItems: 'center',
              color: 'info.main',
              bgcolor: alpha(theme.palette.info.main, 0.14),
            }}
          >
            <CalendarMonthOutlined sx={{ fontSize: 20 }} />
          </Box>
          <Box>
            <Typography sx={{ fontSize: 14, fontWeight: 650 }}>
              {t('budgetDetails.annual.stripTitle', { year })}
            </Typography>
            {overview.closed_months < 12 && (
              <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                {t('budgetDetails.annual.stripClosedHint', {
                  count: overview.closed_months,
                })}
              </Typography>
            )}
          </Box>
        </Stack>
        <Stack direction="row" alignItems="center" gap={0.5}>
          <IconButton
            size="small"
            aria-label={t('budgetYear.previousYear')}
            onClick={onPreviousYear}
          >
            <ChevronLeft fontSize="small" />
          </IconButton>
          <IconButton
            size="small"
            aria-label={t('budgetYear.nextYear')}
            onClick={onNextYear}
          >
            <ChevronRight fontSize="small" />
          </IconButton>
          <Button
            size="small"
            endIcon={<ChevronRight sx={{ fontSize: 16 }} />}
            onClick={() =>
              navigate(`${ROUTE_BUDGET_YEAR_SUMMARY}?year=${year}`)
            }
            sx={{ textTransform: 'none', fontSize: 12 }}
          >
            {t('budgetDetails.annual.openYear')}
          </Button>
        </Stack>
      </Stack>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            md: 'repeat(3, minmax(0, 1fr))',
          },
          gap: 1,
        }}
      >
        <StripTile
          label={t('budgetDetails.annual.leftTile', { period })}
          value={formatNumberAsCurrency.invoke(leftAmount)}
          caption={t('budgetDetails.annual.leftTileCaption')}
          color={leftAmount < 0 ? theme.palette.error.main : undefined}
          onClick={() => setDialog('left')}
        />
        <StripTile
          label={t('budgetDetails.annual.routedTile', { period })}
          value={formatNumberAsCurrency.invoke(routedAmount)}
          caption={t('budgetDetails.annual.routedTileCaption', {
            count: transfers.length,
          })}
          onClick={() => setDialog('routed')}
        />
        <StripTile
          label={t('budgetDetails.annual.watchTile')}
          value={t('budgetDetails.annual.watchCount', {
            count: watched.length,
          })}
          caption={
            watched.length
              ? watched
                  .slice(0, 3)
                  .map((item) => item.plan.name)
                  .join(', ')
              : t('budgetDetails.annual.watchNone')
          }
          color={
            watched.some((item) => item.alert !== 'fast')
              ? theme.palette.error.main
              : watched.length
                ? theme.palette.warning.main
                : undefined
          }
          onClick={() => setDialog('watch')}
        />
      </Box>

      <InfoDialog
        open={dialog === 'left'}
        title={t('budgetDetails.annual.leftTile', { period })}
        onClose={() => setDialog(null)}
      >
        <LeftBudgetSection
          total={overview.left_budget.total}
          months={overview.left_budget.months}
          categoryNames={categoryNames}
        />
      </InfoDialog>

      <InfoDialog
        open={dialog === 'routed'}
        title={t('budgetDetails.annual.routedTile', { period })}
        onClose={() => setDialog(null)}
      >
        <Typography sx={{ fontSize: 14, color: 'text.secondary', mb: 2 }}>
          {t('budgetDetails.annual.routedDescription')}
        </Typography>
        {transfers.length === 0 ? (
          <Typography sx={{ fontSize: 14 }}>
            {t('budgetDetails.annual.routedNone', { period })}
          </Typography>
        ) : (
          <>
            {transfers.map((item) => (
              <AmountRow
                key={`${item.source}-${item.destination}`}
                label={`${name(item.source)} → ${name(item.destination)}`}
                amount={formatNumberAsCurrency.invoke(item.amount)}
              />
            ))}
            <AmountRow
              label={t('budgetYear.tooltip.total')}
              amount={formatNumberAsCurrency.invoke(routedAmount)}
              strong
            />
          </>
        )}
      </InfoDialog>

      <InfoDialog
        open={dialog === 'watch'}
        title={t('budgetDetails.annual.watchTile')}
        onClose={() => setDialog(null)}
      >
        <Typography sx={{ fontSize: 14, color: 'text.secondary', mb: 2 }}>
          {t('budgetDetails.annual.watchDescription')}
        </Typography>
        {watched.length === 0 ? (
          <Typography sx={{ fontSize: 14 }}>
            {t('budgetDetails.annual.watchNone')}
          </Typography>
        ) : (
          <Stack gap={2.5}>
            {watched.map(({ plan, alert }) => {
              const remaining = getRemainingForYear(
                plan,
                overview.current_month,
              );
              return (
                <Box key={plan.category_id.toString()}>
                  <Stack
                    direction="row"
                    alignItems="center"
                    justifyContent="space-between"
                    gap={1}
                    sx={{ mb: 0.5 }}
                  >
                    <Typography sx={{ fontSize: 15, fontWeight: 650 }}>
                      {plan.name}
                    </Typography>
                    <AnnualAlertLabel alert={alert} />
                  </Stack>
                  <Typography
                    sx={{ fontSize: 13, color: 'text.secondary', mb: 0.5 }}
                  >
                    {t(`budgetDetails.annual.alertHint.${alert}`)}
                  </Typography>
                  <AmountRow
                    label={t('budgetDetails.annual.spentInYear')}
                    amount={formatNumberAsCurrency.invoke(plan.spent_ytd)}
                  />
                  <AmountRow
                    label={t('budgetDetails.annual.expectedToday')}
                    amount={formatNumberAsCurrency.invoke(
                      plan.expected_to_date,
                    )}
                  />
                  <AmountRow
                    label={t('budgetDetails.annual.envelope')}
                    amount={formatNumberAsCurrency.invoke(plan.envelope)}
                  />
                  <AmountRow
                    label={t('budgetDetails.annual.availableUntilDecember')}
                    amount={formatNumberAsCurrency.invoke(remaining)}
                    strong
                    danger={remaining < 0}
                  />
                </Box>
              );
            })}
          </Stack>
        )}
      </InfoDialog>
    </Box>
  );
};

const AnnualAlertLabel = ({ alert }: { alert: AnnualAlert }) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const color =
    alert === 'fast' ? theme.palette.warning.main : theme.palette.error.main;
  return (
    <Chip
      size="small"
      label={t(`budgetDetails.annual.alert.${alert}`)}
      sx={{ fontWeight: 600, color, bgcolor: alpha(color, 0.12) }}
    />
  );
};

/** Loads the yearly plan for the budgets list; renders nothing when annual planning is off. */
export const BudgetListAnnualStrip = () => {
  const { userSessionData } = useUserData();
  const enabled = Boolean(userSessionData?.annual_planning_enabled);
  const [year, setYear] = useState(getCurrentYear());
  const overviewRequest = useGetAnnualPlanOverview(year, enabled);
  const summaryRequest = useGetBudgetYearSummary(year, enabled);
  const overview =
    overviewRequest.data?.enabled && overviewRequest.data.year === year
      ? overviewRequest.data
      : undefined;
  const summary = summaryRequest.data;
  const categoryNames = useMemo(
    () =>
      new Map(
        [...(summary?.categories ?? []), ...(overview?.categories ?? [])].map(
          (category) =>
            [category.category_id.toString(), category.name] as const,
        ),
      ),
    [summary, overview],
  );
  if (!enabled || !overview) return null;
  return (
    <BudgetAnnualStrip
      overview={overview}
      categoryNames={categoryNames}
      onPreviousYear={() => setYear((current) => current - 1)}
      onNextYear={() => setYear((current) => current + 1)}
    />
  );
};
