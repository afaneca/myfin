import { InfoOutlined } from '@mui/icons-material';
import {
  alpha,
  Box,
  ButtonBase,
  Stack,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { type ReactNode, useId } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type {
  AnnualPlanOverviewResponse,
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
const CHART_HEIGHT = 120;

/** Planned and spent per month, added up from January, for the categories that count for the budget. */
const getCumulativeMonths = (summary: BudgetYearSummaryResponse) => {
  const planned = Array<number>(12).fill(0);
  const spent = Array<number>(12).fill(0);
  for (const category of summary.categories) {
    if (Number(category.exclude_from_budgets) === 1) continue;
    for (const month of category.months) {
      if (!month.has_budget || month.month < 1 || month.month > 12) continue;
      planned[month.month - 1] += month.planned;
      spent[month.month - 1] += month.actual;
    }
  }
  let plannedSum = 0;
  let spentSum = 0;
  return planned.map((value, index) => {
    plannedSum += value;
    spentSum += spent[index];
    return { planned: plannedSum, spent: spentSum };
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

/** Plan for the whole year as a dashed line, spending so far as a filled area. */
const YearChart = ({
  summary,
  color,
}: {
  summary: BudgetYearSummaryResponse;
  color: string;
}) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const months = getCumulativeMonths(summary);
  const lastMonth = summary.last_month_to_date;
  const max = Math.max(
    ...months.map((month) => Math.max(month.planned, month.spent)),
    0.01,
  );
  const x = (index: number) => ((index + 1) / 12) * CHART_WIDTH;
  const y = (value: number) =>
    CHART_HEIGHT - (value / max) * (CHART_HEIGHT - 8);
  const plannedLine = [
    `M 0 ${CHART_HEIGHT}`,
    ...months.map((month, index) => `L ${x(index)} ${y(month.planned)}`),
  ].join(' ');
  const spentPoints = months
    .slice(0, lastMonth)
    .map((month, index) => `L ${x(index)} ${y(month.spent)}`);
  const spentLine = [`M 0 ${CHART_HEIGHT}`, ...spentPoints].join(' ');
  const spentArea =
    lastMonth > 0 ? `${spentLine} L ${x(lastMonth - 1)} ${CHART_HEIGHT} Z` : '';
  const current = lastMonth > 0 ? months[lastMonth - 1] : undefined;
  const fillId = `year-pulse-fill-${useId()}`;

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
      sx={{ minWidth: 0 }}
    >
      <Box sx={{ position: 'relative', height: CHART_HEIGHT }}>
        <Box
          component="svg"
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          preserveAspectRatio="none"
          sx={{ display: 'block', width: '100%', height: '100%' }}
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          {spentArea && <path d={spentArea} fill={`url(#${fillId})`} />}
          <path
            d={plannedLine}
            fill="none"
            stroke={alpha(theme.palette.text.primary, 0.45)}
            strokeWidth={1.5}
            strokeDasharray="5 5"
            vectorEffect="non-scaling-stroke"
          />
          {lastMonth > 0 && (
            <path
              d={spentLine}
              fill="none"
              stroke={color}
              strokeWidth={2.5}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </Box>
        {current && (
          <Box
            sx={{
              position: 'absolute',
              left: `${(lastMonth / 12) * 100}%`,
              top: y(current.spent),
              width: 10,
              height: 10,
              ml: '-5px',
              mt: '-5px',
              borderRadius: '50%',
              bgcolor: color,
              boxShadow: `0 0 0 4px ${alpha(color, 0.2)}`,
            }}
          />
        )}
      </Box>
      <Box
        aria-hidden="true"
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
          mt: 0.75,
        }}
      >
        {months.map((_, index) => (
          <Typography
            key={getMonthsShortName(index + 1)}
            sx={{
              fontSize: 10,
              textAlign: 'right',
              color:
                index + 1 === lastMonth ? 'text.primary' : 'text.secondary',
              fontWeight: index + 1 === lastMonth ? 700 : 400,
            }}
          >
            {getMonthsShortName(index + 1).charAt(0)}
          </Typography>
        ))}
      </Box>
      <Stack
        direction="row"
        gap={2}
        justifyContent="flex-end"
        mt={0.75}
        sx={{ fontSize: 11, color: 'text.secondary' }}
      >
        <Stack direction="row" alignItems="center" gap={0.75}>
          <Box sx={{ width: 14, height: 3, borderRadius: 2, bgcolor: color }} />
          {t('budgetYear.pulse.legendSpent')}
        </Stack>
        <Stack direction="row" alignItems="center" gap={0.75}>
          <Box
            sx={{
              width: 14,
              borderTop: '2px dashed',
              borderColor: alpha(theme.palette.text.primary, 0.45),
            }}
          />
          {t('budgetYear.pulse.legendPlanned')}
        </Stack>
      </Stack>
    </Box>
  );
};

const Fact = ({ color, children }: { color?: string; children: ReactNode }) => (
  <Stack
    direction="row"
    alignItems="center"
    gap={0.75}
    sx={{
      fontSize: 13,
      color: 'text.secondary',
      '& b': { color: 'text.primary', fontWeight: 600 },
    }}
  >
    {color && (
      <Box
        sx={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          bgcolor: color,
          flexShrink: 0,
        }}
      />
    )}
    <span>{children}</span>
  </Stack>
);

/**
 * The year in one card: a plain sentence with what was spent against what was planned, a chart of
 * both added up month by month, and a line of facts underneath.
 */
const YearPulse = ({
  summary,
  overview,
  onLeftBudgetClick,
  action,
}: {
  summary: BudgetYearSummaryResponse;
  overview?: EnabledOverview;
  onLeftBudgetClick?: () => void;
  /** Optional button shown next to the heading, such as a link to the year page. */
  action?: ReactNode;
}) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const { totals } = summary;
  const lastMonth = summary.last_month_to_date;
  const difference = roundCents(totals.actual_ytd - totals.planned_ytd);
  const color = toneColor(theme, totals.planned_ytd, totals.actual_ytd);
  const restOfYear = roundCents(totals.planned_year - totals.planned_ytd);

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

  const plans = overview?.categories ?? [];
  const onPace = plans.filter((plan) => plan.pace === 'green').length;
  const attention = plans.filter(
    (plan) => plan.pace === 'amber' || plan.pace === 'red',
  ).length;
  const plannedIds = new Set(plans.map((plan) => plan.category_id.toString()));
  const withoutMargin = summary.categories.filter(
    (category) =>
      !plannedIds.has(category.category_id.toString()) &&
      Number(category.exclude_from_budgets) !== 1,
  ).length;
  const leftBudget = overview?.left_budget.total ?? 0;

  return (
    <Box sx={{ ...yearBoardSx(theme), p: { xs: 2, md: 3 } }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            md: 'minmax(0, 1fr) minmax(0, 1.15fr)',
          },
          columnGap: 4,
          rowGap: 2.5,
          alignItems: 'center',
        }}
      >
        <Box minWidth={0}>
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            gap={1}
          >
            <Typography
              sx={{
                fontSize: 12,
                color: 'text.secondary',
                letterSpacing: '0.02em',
              }}
            >
              {lastMonth > 0
                ? t('budgetYear.pulse.period', {
                    year: summary.year,
                    month: getMonthsFullName(lastMonth),
                  })
                : String(summary.year)}
            </Typography>
            {action}
          </Stack>
          <Typography
            component="p"
            sx={{
              mt: 1,
              fontSize: { xs: 20, sm: 24 },
              lineHeight: 1.35,
              color: 'text.secondary',
              '& b': {
                color: 'text.primary',
                fontWeight: 700,
                letterSpacing: '-0.02em',
                fontVariantNumeric: 'tabular-nums',
                whiteSpace: 'nowrap',
              },
            }}
          >
            <Trans
              i18nKey="budgetYear.pulse.headline"
              values={{
                spent: formatNumberAsCurrency.invoke(totals.actual_ytd),
                planned: formatNumberAsCurrency.invoke(totals.planned_ytd),
              }}
              components={{ b: <b /> }}
            />
            <Tooltip title={t('budgetYear.plannedToDateHint')}>
              <InfoOutlined
                tabIndex={0}
                aria-label={t('budgetYear.plannedToDateHint')}
                sx={{
                  fontSize: 16,
                  ml: 0.75,
                  verticalAlign: 'middle',
                  color: 'text.secondary',
                }}
              />
            </Tooltip>
          </Typography>
          <Typography sx={{ mt: 1, fontSize: 14, fontWeight: 600, color }}>
            {verdict}
          </Typography>
        </Box>
        <YearChart summary={summary} color={color} />
      </Box>

      <Stack
        direction="row"
        flexWrap="wrap"
        columnGap={3}
        rowGap={1}
        sx={{
          mt: 2.5,
          pt: 2,
          borderTop: '1px solid',
          borderColor: 'divider',
        }}
      >
        {overview ? (
          <>
            <Fact color={theme.palette.success.main}>
              {t('budgetYear.pulse.onPace', { count: onPace })}
            </Fact>
            <Fact
              color={
                attention > 0
                  ? theme.palette.error.main
                  : theme.palette.text.disabled
              }
            >
              {t('budgetYear.pulse.attention', { count: attention })}
            </Fact>
            <Fact color={theme.palette.text.disabled}>
              {t('budgetYear.pulse.withoutMargin', { count: withoutMargin })}
            </Fact>
            {overview.left_budget.months.length > 0 && (
              <ButtonBase
                onClick={onLeftBudgetClick}
                disabled={!onLeftBudgetClick}
                sx={{
                  ml: { md: 'auto' },
                  borderRadius: 1,
                  fontSize: 13,
                  color: 'text.secondary',
                  '& b': {
                    color: leftBudget < 0 ? 'error.main' : 'success.main',
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                  },
                  '&:hover .pulse-link, &.Mui-focusVisible .pulse-link': {
                    textDecoration: 'underline',
                  },
                }}
              >
                <span>
                  <Trans
                    i18nKey="budgetYear.pulse.leftBudget"
                    values={{
                      amount: formatNumberAsCurrency.invoke(leftBudget),
                    }}
                    components={{ b: <b /> }}
                  />
                  {onLeftBudgetClick && (
                    <Box
                      component="span"
                      className="pulse-link"
                      sx={{ ml: 1, color: 'primary.main' }}
                    >
                      {t('budgetYear.board.monthByMonth')}
                    </Box>
                  )}
                </span>
              </ButtonBase>
            )}
          </>
        ) : (
          <>
            {lastMonth < 12 && (
              <Fact>
                <Trans
                  i18nKey="budgetYear.pulse.restOfYear"
                  values={{ amount: formatNumberAsCurrency.invoke(restOfYear) }}
                  components={{ b: <b /> }}
                />
              </Fact>
            )}
            {totals.unbudgeted_actual_ytd > 0 && (
              <Fact color={theme.palette.warning.main}>
                <Trans
                  i18nKey="budgetYear.pulse.unbudgeted"
                  values={{
                    amount: formatNumberAsCurrency.invoke(
                      totals.unbudgeted_actual_ytd,
                    ),
                  }}
                  components={{ b: <b /> }}
                />
              </Fact>
            )}
          </>
        )}
      </Stack>
    </Box>
  );
};

export default YearPulse;
