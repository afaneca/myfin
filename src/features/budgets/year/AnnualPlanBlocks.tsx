import { ExpandMore } from '@mui/icons-material';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  alpha,
  Box,
  Chip,
  Stack,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useUserData } from '../../../providers/UserProvider.tsx';
import type {
  AnnualPlanCategory,
  AnnualPlanLeftBudgetMonth,
  AnnualPlanMonth,
  AnnualPlanPace,
} from '../../../services/budget/budgetServices.ts';
import {
  getMonthsFullName,
  getMonthsShortName,
} from '../../../utils/dateUtils.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';

export const paceColor = (theme: Theme, pace: AnnualPlanPace) => {
  switch (pace) {
    case 'green':
      return theme.palette.success.main;
    case 'amber':
      return theme.palette.warning.main;
    case 'red':
      return theme.palette.error.main;
    default:
      return theme.palette.text.secondary;
  }
};

export const paceRank = (pace: AnnualPlanPace | undefined) => {
  switch (pace) {
    case 'red':
      return 0;
    case 'amber':
      return 1;
    case 'green':
      return 2;
    case 'none':
      return 3;
    default:
      return 4;
  }
};

const roundCents = (value: number) => Math.round(value * 100) / 100;

const isFutureMonth = (month: AnnualPlanMonth, currentMonth: number) =>
  !month.is_closed && month.month !== currentMonth;

/** What is left to spend until December: the free amount plus the budgets of the months still to come. */
export const getRemainingForYear = (
  plan: AnnualPlanCategory,
  currentMonth: number,
) =>
  roundCents(
    plan.free_now +
      plan.months
        .filter((month) => isFutureMonth(month, currentMonth))
        .reduce((sum, month) => sum + month.planned, 0),
  );

/** Months not yet closed, the current one included. */
const getMonthsLeft = (plan: AnnualPlanCategory) =>
  plan.months.filter((month) => !month.is_closed).length;

/** Whole-unit amounts in the user's currency, for tight spaces. */
const useFormatWholeCurrency = () => {
  const { userSessionData } = useUserData();
  const currency = userSessionData?.currency ?? 'EUR';
  return (value: number, signed = false) =>
    Intl.NumberFormat('en', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
      signDisplay: signed ? 'exceptZero' : 'auto',
    }).format(value);
};

export const PaceChip = ({ pace }: { pace: AnnualPlanPace }) => {
  const theme = useTheme();
  const { t } = useTranslation();
  if (pace === 'none') return null;
  const color = paceColor(theme, pace);
  return (
    <Chip
      size="small"
      label={t(`budgetYear.plan.pace.${pace}`)}
      sx={{
        fontWeight: 600,
        color,
        backgroundColor: alpha(color, 0.12),
      }}
    />
  );
};

/** A tooltip with a heading, one line per value and an optional note. */
export type TooltipContent = {
  title: string;
  rows?: Array<{ label: string; value: string; strong?: boolean }>;
  note?: string;
};

/** Plain text of a structured tooltip, for screen readers. */
export const tooltipText = (content: TooltipContent) =>
  [
    content.title,
    ...(content.rows ?? []).map((row) => `${row.label}: ${row.value}`),
    content.note,
  ]
    .filter(Boolean)
    .join('. ');

/** Lets structured tooltips grow past MUI's 300px default, so category names fit on one line. */
export const structuredTooltipSlotProps = {
  tooltip: { sx: { maxWidth: 'min(480px, calc(100vw - 32px))' } },
};

export const TooltipLines = ({ content }: { content: TooltipContent }) => (
  <Box sx={{ py: 0.25, minWidth: 160 }}>
    <Typography
      variant="caption"
      component="div"
      sx={{ fontWeight: 700, mb: content.rows?.length ? 0.5 : 0 }}
    >
      {content.title}
    </Typography>
    {content.rows?.map((row) => (
      <Stack
        key={row.label}
        direction="row"
        justifyContent="space-between"
        gap={2}
      >
        <Typography variant="caption" component="div" sx={{ minWidth: 0 }}>
          {row.label}
        </Typography>
        <Typography
          variant="caption"
          component="div"
          sx={{
            fontWeight: row.strong ? 700 : 500,
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          {row.value}
        </Typography>
      </Stack>
    ))}
    {content.note && (
      <Typography
        variant="caption"
        component="div"
        sx={{ mt: 0.5, opacity: 0.8 }}
      >
        {content.note}
      </Typography>
    )}
  </Box>
);

type MonthCell = {
  key: number;
  label: string;
  value: string;
  caption?: string;
  tooltip: TooltipContent;
  tone: 'good' | 'bad' | 'even' | 'current' | 'future' | 'none';
};

const useMonthCells = (
  plan: AnnualPlanCategory,
  currentMonth: number,
  categoryNames: Map<string, string>,
) => {
  const { t } = useTranslation();
  const name = (categoryId: bigint) =>
    categoryNames.get(categoryId.toString()) ??
    t('budgetYear.plan.flow.unknownCategory');
  const formatWhole = useFormatWholeCurrency();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();

  return plan.months.map((month): MonthCell => {
    const label = getMonthsShortName(month.month);
    const fullName = getMonthsFullName(month.month);
    const result = roundCents(month.planned - month.actual);
    if (month.month === currentMonth) {
      return {
        key: month.month,
        label,
        value: formatWhole(result, result < 0),
        caption: result < 0 ? undefined : t('budgetYear.plan.months.toSpend'),
        tooltip: {
          title: t('budgetYear.tooltip.currentMonth', { month: fullName }),
          rows: [
            {
              label: t('budgetYear.tooltip.budget'),
              value: formatNumberAsCurrency.invoke(month.planned),
            },
            {
              label: t('budgetYear.tooltip.spentSoFar'),
              value: formatNumberAsCurrency.invoke(month.actual),
            },
            {
              label:
                result < 0
                  ? t('budgetYear.tooltip.overspent')
                  : t('budgetYear.tooltip.toSpend'),
              value: formatNumberAsCurrency.invoke(Math.abs(result)),
              strong: true,
            },
          ],
        },
        tone: result < 0 ? 'bad' : 'current',
      };
    }
    if (isFutureMonth(month, currentMonth)) {
      return {
        key: month.month,
        label,
        value: `${month.is_estimate ? '≈ ' : ''}${formatWhole(month.planned)}`,
        tooltip: {
          title: fullName,
          rows: [
            {
              label: t('budgetYear.tooltip.budget'),
              value: `${month.is_estimate ? '≈ ' : ''}${formatNumberAsCurrency.invoke(month.planned)}`,
            },
          ],
          note: month.is_estimate
            ? t('budgetYear.tooltip.estimateNote')
            : undefined,
        },
        tone: 'future',
      };
    }
    if (!month.has_budget) {
      return {
        key: month.month,
        label,
        value: '—',
        tooltip: {
          title: fullName,
          note: t('budgetYear.tooltip.noBudgetNote'),
        },
        tone: 'none',
      };
    }
    let tone: MonthCell['tone'] = 'even';
    if (result > 0) tone = 'good';
    else if (result < 0) tone = 'bad';
    return {
      key: month.month,
      label,
      value: formatWhole(result, true),
      tooltip: {
        title: fullName,
        rows: [
          {
            label: t('budgetYear.tooltip.budget'),
            value: formatNumberAsCurrency.invoke(month.planned),
          },
          {
            label: t('budgetYear.tooltip.spent'),
            value: formatNumberAsCurrency.invoke(month.actual),
          },
          {
            label:
              result < 0
                ? t('budgetYear.tooltip.overspent')
                : t('budgetYear.tooltip.leftOver'),
            value: formatNumberAsCurrency.invoke(Math.abs(result)),
            strong: true,
          },
          ...month.routed_to
            .filter((item) => item.amount > 0)
            .map((item) => ({
              label: `↗ ${t('budgetYear.tooltip.sentTo', {
                category: name(item.category_id),
              })}`,
              value: formatNumberAsCurrency.invoke(item.amount),
            })),
          ...month.received_from
            .filter((item) => item.amount > 0)
            .map((item) => ({
              label: `↙ ${t('budgetYear.tooltip.receivedFrom', {
                category: name(item.category_id),
              })}`,
              value: formatNumberAsCurrency.invoke(item.amount),
            })),
        ],
      },
      caption:
        month.routed_out > 0 || month.received > 0
          ? [
              month.routed_out > 0 ? `↗ ${formatWhole(month.routed_out)}` : '',
              month.received > 0 ? `↙ ${formatWhole(month.received)}` : '',
            ]
              .filter(Boolean)
              .join(' ')
          : undefined,
      tone,
    };
  });
};

/** Twelve cells: what each closed month left over or overspent, what is left this month, and the budgets still to come. */
export const MonthResults = ({
  plan,
  currentMonth,
  categoryNames,
}: {
  plan: AnnualPlanCategory;
  currentMonth: number;
  categoryNames: Map<string, string>;
}) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const cells = useMonthCells(plan, currentMonth, categoryNames);

  const toneStyle = (tone: MonthCell['tone']) => {
    switch (tone) {
      case 'good':
        return {
          backgroundColor: alpha(theme.palette.success.main, 0.14),
          color: theme.palette.success.dark,
        };
      case 'bad':
        return {
          backgroundColor: alpha(theme.palette.error.main, 0.14),
          color: theme.palette.error.dark,
        };
      case 'even':
        return {
          backgroundColor: alpha(theme.palette.info.main, 0.14),
          color: theme.palette.info.dark,
        };
      case 'current':
        return {
          border: `2px solid ${theme.palette.text.primary}`,
          color: theme.palette.text.primary,
        };
      case 'none':
        return {
          border: `1px dashed ${theme.palette.divider}`,
          color: theme.palette.text.secondary,
        };
      default:
        return {
          backgroundColor: alpha(theme.palette.text.primary, 0.06),
          color: theme.palette.text.secondary,
        };
    }
  };

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" mb={0.75}>
        {t('budgetYear.plan.months.title')}
      </Typography>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'repeat(4, minmax(0, 1fr))',
            sm: 'repeat(6, minmax(0, 1fr))',
            lg: 'repeat(12, minmax(0, 1fr))',
          },
          gap: 0.5,
        }}
      >
        {cells.map((cell) => (
          <Tooltip
            key={cell.key}
            title={<TooltipLines content={cell.tooltip} />}
            slotProps={structuredTooltipSlotProps}
            placement="top"
          >
            <Box
              aria-label={tooltipText(cell.tooltip)}
              sx={{
                borderRadius: 1,
                px: 0.25,
                py: 0.75,
                textAlign: 'center',
                minWidth: 0,
                ...toneStyle(cell.tone),
              }}
            >
              <Typography sx={{ fontSize: 11, lineHeight: 1.2 }}>
                {cell.label}
              </Typography>
              <Typography
                sx={{
                  fontSize: 13,
                  fontWeight: cell.tone === 'future' ? 400 : 700,
                  lineHeight: 1.3,
                  whiteSpace: 'nowrap',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {cell.value}
              </Typography>
              {cell.caption && (
                <Typography sx={{ fontSize: 10, lineHeight: 1.2 }}>
                  {cell.caption}
                </Typography>
              )}
            </Box>
          </Tooltip>
        ))}
      </Box>
      {currentMonth > 0 && currentMonth < 12 && (
        <Typography variant="caption" color="text.secondary">
          {t('budgetYear.plan.months.futureHint')}
        </Typography>
      )}
    </Box>
  );
};

const StatementLine = ({
  label,
  value,
  bold,
}: {
  label: ReactNode;
  value: string;
  bold?: boolean;
}) => (
  <>
    <Typography
      component="dt"
      variant="body2"
      color={bold ? 'text.primary' : 'text.secondary'}
      fontWeight={bold ? 700 : 400}
      sx={
        bold
          ? { borderTop: '1px solid', borderColor: 'divider', pt: 0.75 }
          : undefined
      }
    >
      {label}
    </Typography>
    <Typography
      component="dd"
      variant="body2"
      fontWeight={bold ? 700 : 400}
      sx={{
        m: 0,
        textAlign: 'right',
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
        ...(bold
          ? { borderTop: '1px solid', borderColor: 'divider', pt: 0.75 }
          : {}),
      }}
    >
      {value}
    </Typography>
  </>
);

/** How the amount left for the year adds up, and how much of it is above the normal budgets. */
const RemainingBreakdown = ({
  plan,
  currentMonth,
  remaining,
}: {
  plan: AnnualPlanCategory;
  currentMonth: number;
  remaining: number;
}) => {
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const plannedYear = roundCents(
    plan.months.reduce((sum, month) => sum + month.planned, 0),
  );
  const normalAhead = roundCents(remaining - plan.free_now);
  const signed = (value: number) =>
    `${value < 0 ? '−' : '+'} ${formatNumberAsCurrency.invoke(Math.abs(value))}`;

  return (
    <Accordion
      disableGutters
      elevation={0}
      sx={{
        backgroundColor: 'transparent',
        borderTop: '1px solid',
        borderColor: 'divider',
        '&::before': { display: 'none' },
      }}
    >
      <AccordionSummary expandIcon={<ExpandMore />} sx={{ px: 0 }}>
        <Typography variant="body2" fontWeight={600}>
          {t('budgetYear.plan.breakdown.title', {
            amount: formatNumberAsCurrency.invoke(remaining),
          })}
        </Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ px: 0, pt: 0 }}>
        <Box
          component="dl"
          sx={{
            m: 0,
            display: 'grid',
            gridTemplateColumns: '1fr auto',
            columnGap: 3,
            rowGap: 0.75,
            maxWidth: 480,
          }}
        >
          <StatementLine
            label={t('budgetYear.plan.breakdown.budgets')}
            value={formatNumberAsCurrency.invoke(plannedYear)}
          />
          <StatementLine
            label={t('budgetYear.plan.breakdown.margin')}
            value={signed(plan.margin)}
          />
          {plan.received > 0 && (
            <StatementLine
              label={t('budgetYear.plan.breakdown.received')}
              value={signed(plan.received)}
            />
          )}
          {plan.routed_out > 0 && (
            <StatementLine
              label={t('budgetYear.plan.breakdown.routedOut')}
              value={signed(-plan.routed_out)}
            />
          )}
          <StatementLine
            label={t('budgetYear.plan.breakdown.spent')}
            value={signed(-plan.spent_ytd)}
          />
          <StatementLine
            bold
            label={t('budgetYear.plan.breakdown.remaining')}
            value={formatNumberAsCurrency.invoke(remaining)}
          />
        </Box>
        {normalAhead > 0 && (
          <Typography
            variant="body2"
            color="text.secondary"
            mt={1.5}
            sx={{ maxWidth: 640 }}
          >
            {plan.free_now >= 0
              ? t('budgetYear.plan.breakdown.split', {
                  normal: formatNumberAsCurrency.invoke(normalAhead),
                  extra: formatNumberAsCurrency.invoke(plan.free_now),
                })
              : t('budgetYear.plan.breakdown.splitShort', {
                  normal: formatNumberAsCurrency.invoke(normalAhead),
                  missing: formatNumberAsCurrency.invoke(-plan.free_now),
                })}
          </Typography>
        )}
        {currentMonth === 0 && plan.months.every((m) => !m.is_closed) && (
          <Typography variant="body2" color="text.secondary" mt={1.5}>
            {t('budgetYear.plan.breakdown.notStarted')}
          </Typography>
        )}
      </AccordionDetails>
    </Accordion>
  );
};

type BarMarker = {
  key: string;
  value: number;
  label: string;
  style: 'solid' | 'dashed';
};

/** Spending so far against the year: markers for what was expected by today and for the budgets alone; the bar ends at budgets plus margin. */
export const YearProgressBar = ({
  plan,
  remaining,
}: {
  plan: AnnualPlanCategory;
  remaining: number;
}) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const total = roundCents(plan.spent_ytd + remaining);
  const plannedYear = roundCents(
    plan.months.reduce((sum, month) => sum + month.planned, 0),
  );
  const scale = Math.max(total, plan.spent_ytd, 0.01);
  const position = (value: number) =>
    `${Math.min(Math.max(value / scale, 0), 1) * 100}%`;
  const fill =
    plan.pace === 'none'
      ? theme.palette.info.main
      : paceColor(theme, plan.pace);

  const markers: BarMarker[] = [];
  if (plan.pace !== 'none') {
    markers.push({
      key: 'expected',
      value: plan.expected_to_date,
      label: t('budgetYear.plan.bar.expected', {
        amount: formatNumberAsCurrency.invoke(plan.expected_to_date),
      }),
      style: 'solid',
    });
  }
  if (plannedYear > 0 && Math.abs(plannedYear - total) >= 0.01) {
    markers.push({
      key: 'budgets',
      value: plannedYear,
      label: t('budgetYear.plan.bar.budgets', {
        amount: formatNumberAsCurrency.invoke(plannedYear),
      }),
      style: 'dashed',
    });
  }
  const summary = [
    t('budgetYear.plan.bar.spent', {
      amount: formatNumberAsCurrency.invoke(plan.spent_ytd),
    }),
    ...markers.map((marker) => marker.label),
    t('budgetYear.plan.bar.total', {
      amount: formatNumberAsCurrency.invoke(total),
    }),
  ].join('. ');

  const markerLine = (style: BarMarker['style']) =>
    style === 'solid'
      ? { backgroundColor: theme.palette.text.primary, width: 2 }
      : {
          width: 0,
          borderLeft: `2px dashed ${theme.palette.text.secondary}`,
        };

  return (
    <Box>
      <Box
        role="img"
        aria-label={summary}
        sx={{
          position: 'relative',
          height: 16,
          borderRadius: 1,
          backgroundColor: alpha(theme.palette.text.primary, 0.08),
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            width: position(plan.spent_ytd),
            backgroundColor: fill,
          }}
        />
        {markers.map((marker) => (
          <Box
            key={marker.key}
            sx={{
              position: 'absolute',
              top: -2,
              bottom: -2,
              left: `calc(${position(marker.value)} - 1px)`,
              ...markerLine(marker.style),
            }}
          />
        ))}
      </Box>
      <Stack
        direction="row"
        flexWrap="wrap"
        columnGap={2}
        rowGap={0.5}
        mt={0.75}
      >
        <Stack direction="row" alignItems="center" gap={0.75}>
          <Box
            sx={{ width: 12, height: 10, borderRadius: 0.5, bgcolor: fill }}
          />
          <Typography variant="caption" color="text.secondary">
            {t('budgetYear.plan.bar.spent', {
              amount: formatNumberAsCurrency.invoke(plan.spent_ytd),
            })}
          </Typography>
        </Stack>
        {markers.map((marker) => (
          <Stack
            key={marker.key}
            direction="row"
            alignItems="center"
            gap={0.75}
          >
            <Box sx={{ height: 12, ...markerLine(marker.style) }} />
            <Typography variant="caption" color="text.secondary">
              {marker.label}
            </Typography>
          </Stack>
        ))}
        <Typography variant="caption" color="text.secondary">
          {t('budgetYear.plan.bar.total', {
            amount: formatNumberAsCurrency.invoke(total),
          })}
        </Typography>
      </Stack>
    </Box>
  );
};

type PlanProps = {
  plan: AnnualPlanCategory;
  currentMonth: number;
};

/** Where this category's leftovers went, and what it received from others. */
const MoneyFlow = ({
  plan,
  categoryNames,
}: {
  plan: AnnualPlanCategory;
  categoryNames: Map<string, string>;
}) => {
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const name = (categoryId: bigint) =>
    categoryNames.get(categoryId.toString()) ??
    t('budgetYear.plan.flow.unknownCategory');
  const list = (items: Array<{ category_id: bigint; amount: number }>) =>
    items
      .filter((item) => item.amount > 0)
      .map(
        (item) =>
          `${name(item.category_id)} ${formatNumberAsCurrency.invoke(item.amount)}`,
      )
      .join(' · ');
  const received = list(plan.received_from);
  const sent = list(plan.routed_to);
  if (!received && !sent) return null;

  return (
    <Stack gap={0.5}>
      {received && (
        <Typography variant="body2">
          <Box component="span" color="text.secondary">
            {t('budgetYear.plan.flow.receivedFrom')}{' '}
          </Box>
          {received}
        </Typography>
      )}
      {sent && (
        <Typography variant="body2">
          <Box component="span" color="text.secondary">
            {t('budgetYear.plan.flow.sentTo')}{' '}
          </Box>
          {sent}
        </Typography>
      )}
      <Typography variant="caption" color="text.secondary">
        {t('budgetYear.plan.flow.monthsHint')}
      </Typography>
    </Stack>
  );
};

export const useRemainingText = () => {
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  return (plan: AnnualPlanCategory, currentMonth: number) => {
    const remaining = getRemainingForYear(plan, currentMonth);
    const monthsLeft = getMonthsLeft(plan);
    const perMonth =
      monthsLeft > 0 && remaining > 0 ? roundCents(remaining / monthsLeft) : 0;
    return {
      remaining,
      monthsLeft,
      perMonth,
      perMonthText:
        perMonth > 0
          ? t(
              currentMonth > 0
                ? 'budgetYear.plan.perMonthWithCurrent'
                : 'budgetYear.plan.perMonth',
              {
                amount: formatNumberAsCurrency.invoke(perMonth),
                count: monthsLeft,
                month: currentMonth > 0 ? getMonthsFullName(currentMonth) : '',
              },
            )
          : '',
    };
  };
};

/** Detailed block for a favorite category with a yearly margin. */
export const PlanDetails = ({
  plan,
  currentMonth,
  categoryNames,
}: PlanProps & { categoryNames: Map<string, string> }) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const remainingText = useRemainingText();
  const { remaining, monthsLeft, perMonthText } = remainingText(
    plan,
    currentMonth,
  );
  const paceDifference = roundCents(plan.spent_ytd - plan.expected_to_date);
  const color = paceColor(theme, plan.pace);

  return (
    <Stack gap={2}>
      <Box>
        <Typography variant="body2" color="text.secondary">
          {monthsLeft > 0
            ? t('budgetYear.plan.remainingLabel')
            : t('budgetYear.plan.remainingLabelYearEnded')}
        </Typography>
        <Typography
          variant="h4"
          fontWeight={700}
          sx={{
            lineHeight: 1.15,
            color: remaining < 0 ? 'error.main' : 'text.primary',
          }}
        >
          {formatNumberAsCurrency.invoke(remaining)}
        </Typography>
        {perMonthText && (
          <Typography variant="body2" color="text.secondary" mt={0.5}>
            {perMonthText}
          </Typography>
        )}
      </Box>

      <YearProgressBar plan={plan} remaining={remaining} />

      {plan.pace !== 'none' && (
        <Typography
          variant="body2"
          sx={{
            color,
            backgroundColor: alpha(color, 0.08),
            borderRadius: 1,
            px: 1.5,
            py: 1,
          }}
        >
          {t('budgetYear.plan.paceSentence', {
            spent: formatNumberAsCurrency.invoke(plan.spent_ytd),
            expected: formatNumberAsCurrency.invoke(plan.expected_to_date),
          })}{' '}
          {paceDifference > 0
            ? t('budgetYear.plan.aheadOfPlan', {
                amount: formatNumberAsCurrency.invoke(paceDifference),
              })
            : t('budgetYear.plan.behindPlan', {
                amount: formatNumberAsCurrency.invoke(-paceDifference),
              })}
          {plan.pace === 'red' && ` ${t('budgetYear.plan.noSlackHint')}`}
        </Typography>
      )}

      <MonthResults
        plan={plan}
        currentMonth={currentMonth}
        categoryNames={categoryNames}
      />

      <MoneyFlow plan={plan} categoryNames={categoryNames} />

      <RemainingBreakdown
        plan={plan}
        currentMonth={currentMonth}
        remaining={remaining}
      />
    </Stack>
  );
};

/** One-line summary for a category with a yearly margin in the list. */
export const PlanSummary = ({ plan, currentMonth }: PlanProps) => {
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const remainingText = useRemainingText();
  const { remaining, perMonth, monthsLeft } = remainingText(plan, currentMonth);

  return (
    <Stack
      direction="row"
      flexWrap="wrap"
      alignItems="center"
      columnGap={1.5}
      rowGap={0.5}
      justifyContent={{ xs: 'flex-start', md: 'flex-end' }}
    >
      <PaceChip pace={plan.pace} />
      <Typography variant="body2">
        <Trans
          i18nKey={
            monthsLeft > 0
              ? 'budgetYear.plan.remainingShort'
              : 'budgetYear.plan.remainingShortYearEnded'
          }
          values={{ amount: formatNumberAsCurrency.invoke(remaining) }}
          components={{ b: <strong /> }}
        />
        {perMonth > 0 && (
          <Box component="span" color="text.secondary">
            {' '}
            {t('budgetYear.plan.perMonthShort', {
              amount: formatNumberAsCurrency.invoke(perMonth),
            })}
          </Box>
        )}
      </Typography>
    </Stack>
  );
};

const YearTableRow = ({
  plan,
  currentMonth,
  categoryNames,
}: {
  plan: AnnualPlanCategory;
  currentMonth: number;
  categoryNames: Map<string, string>;
}) => {
  const theme = useTheme();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const cells = useMonthCells(plan, currentMonth, categoryNames);
  const remaining = getRemainingForYear(plan, currentMonth);
  const toneColor = (tone: MonthCell['tone']) => {
    switch (tone) {
      case 'good':
        return theme.palette.success.main;
      case 'bad':
        return theme.palette.error.main;
      case 'even':
        return theme.palette.info.main;
      case 'current':
        return theme.palette.text.primary;
      default:
        return theme.palette.text.secondary;
    }
  };

  return (
    <Box component="tr">
      <Box
        component="th"
        scope="row"
        sx={{
          textAlign: 'left',
          py: 1,
          pr: 2,
          position: 'sticky',
          left: 0,
          backgroundColor: 'background.paper',
          zIndex: 1,
        }}
      >
        <Stack direction="row" alignItems="center" gap={1}>
          <Box
            sx={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              flexShrink: 0,
              backgroundColor: paceColor(theme, plan.pace),
            }}
          />
          <Typography variant="body2" fontWeight={600} noWrap>
            {plan.name}
          </Typography>
        </Stack>
      </Box>
      {cells.map((cell) => (
        <Tooltip
          key={cell.key}
          title={<TooltipLines content={cell.tooltip} />}
          slotProps={structuredTooltipSlotProps}
          placement="top"
        >
          <Box
            component="td"
            aria-label={tooltipText(cell.tooltip)}
            sx={{
              px: 1,
              py: 1,
              textAlign: 'right',
              whiteSpace: 'nowrap',
              fontVariantNumeric: 'tabular-nums',
              fontSize: 13,
              color: toneColor(cell.tone),
              fontWeight: cell.tone === 'future' ? 400 : 600,
              outline:
                cell.tone === 'current'
                  ? `1px solid ${theme.palette.divider}`
                  : undefined,
            }}
          >
            {cell.value}
            {cell.caption && cell.tone !== 'current' && (
              <Box
                component="span"
                sx={{
                  display: 'block',
                  fontSize: 11,
                  fontWeight: 400,
                  color: 'text.secondary',
                }}
              >
                {cell.caption}
              </Box>
            )}
          </Box>
        </Tooltip>
      ))}
      <Box
        component="td"
        sx={{
          pl: 2,
          py: 1,
          textAlign: 'right',
          whiteSpace: 'nowrap',
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
          color: remaining < 0 ? 'error.main' : 'text.primary',
        }}
      >
        {formatNumberAsCurrency.invoke(remaining)}
      </Box>
    </Box>
  );
};

/** All categories with a yearly margin, month by month, in one table. */
export const YearTable = ({
  plans,
  currentMonth,
  categoryNames,
}: {
  plans: AnnualPlanCategory[];
  currentMonth: number;
  categoryNames: Map<string, string>;
}) => {
  const { t } = useTranslation();
  return (
    <Box>
      <Typography variant="body2" color="text.secondary" mb={1}>
        {t('budgetYear.plan.table.description')}
      </Typography>
      <Box sx={{ overflowX: 'auto' }}>
        <Box
          component="table"
          sx={{ borderCollapse: 'collapse', minWidth: '100%' }}
        >
          <Box component="thead">
            <Box component="tr">
              <Box
                component="th"
                sx={{
                  textAlign: 'left',
                  pr: 2,
                  position: 'sticky',
                  left: 0,
                  backgroundColor: 'background.paper',
                  zIndex: 1,
                }}
              >
                <Typography variant="caption" color="text.secondary">
                  {t('budgetYear.plan.table.category')}
                </Typography>
              </Box>
              {Array.from({ length: 12 }, (_, index) => index + 1).map(
                (month) => (
                  <Box
                    component="th"
                    key={month}
                    sx={{ px: 1, textAlign: 'right' }}
                  >
                    <Typography
                      variant="caption"
                      color={
                        month === currentMonth
                          ? 'text.primary'
                          : 'text.secondary'
                      }
                      fontWeight={month === currentMonth ? 700 : 400}
                    >
                      {getMonthsShortName(month)}
                    </Typography>
                  </Box>
                ),
              )}
              <Box component="th" sx={{ pl: 2, textAlign: 'right' }}>
                <Typography variant="caption" color="text.secondary">
                  {t('budgetYear.plan.table.remaining')}
                </Typography>
              </Box>
            </Box>
          </Box>
          <Box
            component="tbody"
            sx={{
              '& tr': { borderTop: '1px solid', borderColor: 'divider' },
            }}
          >
            {plans.map((plan) => (
              <YearTableRow
                key={plan.category_id.toString()}
                plan={plan}
                currentMonth={currentMonth}
                categoryNames={categoryNames}
              />
            ))}
          </Box>
        </Box>
      </Box>
      <Typography
        variant="caption"
        color="text.secondary"
        display="block"
        mt={1}
      >
        {t('budgetYear.plan.table.legend')}
      </Typography>
    </Box>
  );
};

/** Money that left the budget in each closed month, with the categories it came from. */
export const LeftBudgetSection = ({
  total,
  months,
  categoryNames,
  year,
}: {
  total: number;
  months: AnnualPlanLeftBudgetMonth[];
  categoryNames: Map<string, string>;
  year: number;
}) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const formatWhole = useFormatWholeCurrency();
  const byMonth = new Map(months.map((month) => [month.month, month]));
  const name = (categoryId: bigint) =>
    categoryNames.get(categoryId.toString()) ??
    t('budgetYear.plan.flow.unknownCategory');

  return (
    <Box
      sx={{
        p: 2,
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 1,
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'baseline' }}
        gap={1}
      >
        <Box>
          <Typography variant="subtitle1" fontWeight={700}>
            {t('budgetYear.leftBudget.title', { year })}
          </Typography>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ maxWidth: 640 }}
          >
            {t('budgetYear.leftBudget.description')}
          </Typography>
        </Box>
        <Typography
          variant="h5"
          fontWeight={700}
          sx={{ color: total < 0 ? 'error.main' : 'text.primary' }}
        >
          {formatNumberAsCurrency.invoke(total)}
        </Typography>
      </Stack>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'repeat(4, minmax(0, 1fr))',
            sm: 'repeat(6, minmax(0, 1fr))',
            lg: 'repeat(12, minmax(0, 1fr))',
          },
          gap: 0.5,
          mt: 1.5,
        }}
      >
        {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => {
          const entry = byMonth.get(month);
          const amount = entry?.amount ?? 0;
          const tooltip: TooltipContent = entry
            ? {
                title: getMonthsFullName(month),
                rows: [
                  ...entry.categories.map((item) => ({
                    label: name(item.category_id),
                    value: formatNumberAsCurrency.invoke(item.amount),
                  })),
                  {
                    label: t('budgetYear.tooltip.total'),
                    value: formatNumberAsCurrency.invoke(amount),
                    strong: true,
                  },
                ],
              }
            : {
                title: getMonthsFullName(month),
                note: t('budgetYear.tooltip.notClosedNote'),
              };
          let background = alpha(theme.palette.text.primary, 0.04);
          if (entry && amount > 0) {
            background = alpha(theme.palette.success.main, 0.14);
          } else if (entry && amount < 0) {
            background = alpha(theme.palette.error.main, 0.14);
          }
          return (
            <Tooltip
              key={month}
              title={<TooltipLines content={tooltip} />}
              slotProps={structuredTooltipSlotProps}
              placement="top"
            >
              <Box
                aria-label={tooltipText(tooltip)}
                sx={{
                  borderRadius: 1,
                  py: 0.5,
                  textAlign: 'center',
                  backgroundColor: background,
                }}
              >
                <Typography sx={{ fontSize: 11, lineHeight: 1.2 }}>
                  {getMonthsShortName(month)}
                </Typography>
                <Typography
                  sx={{
                    fontSize: 12,
                    fontWeight: entry ? 700 : 400,
                    color: entry ? 'text.primary' : 'text.secondary',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {entry ? formatWhole(amount, amount < 0) : '—'}
                </Typography>
              </Box>
            </Tooltip>
          );
        })}
      </Box>
    </Box>
  );
};
