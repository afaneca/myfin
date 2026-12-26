import {
  alpha,
  Box,
  Stack,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
import type { ReactNode } from 'react';
import { useLayoutEffect, useRef } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useUserData } from '../../../providers/UserProvider.tsx';
import type {
  AnnualPlanCategory,
  AnnualPlanMonth,
  AnnualPlanPace,
} from '../../../services/budget/budgetServices.ts';
import { ColorGradient } from '../../../consts';
import CategoryIconBadge from '../../../services/category/CategoryIconBadge.tsx';
import {
  getMonthsFullName,
  getMonthsShortName,
} from '../../../utils/dateUtils.ts';
import { cssGradients } from '../../../utils/gradientUtils.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';

/** Category card: a light tonal lift over the page panel, with a hairline border. */
export const yearCardSx = (theme: Theme) => ({
  border: '1px solid',
  borderColor: alpha(theme.palette.text.primary, 0.08),
  borderRadius: 2,
  bgcolor:
    theme.palette.mode === 'dark'
      ? alpha(theme.palette.text.primary, 0.04)
      : theme.palette.background.paper,
  minWidth: 0,
});

/** Summary card: same lift as the category cards, with the theme divider as border. */
export const yearBoardSx = (theme: Theme) => ({
  border: '1px solid',
  borderColor: 'divider',
  borderRadius: 2,
  bgcolor:
    theme.palette.mode === 'dark'
      ? alpha(theme.palette.text.primary, 0.04)
      : 'background.paper',
  minWidth: 0,
});

/** Large figures share the budget details style: bold, tight and tabular. */
const figureSx = {
  fontWeight: 700,
  letterSpacing: '-0.04em',
  fontVariantNumeric: 'tabular-nums',
  lineHeight: 1.15,
};

export const sectionTitleSx = { fontSize: 15, fontWeight: 600 };

/** The category icon inside a tile tinted with a status color. */
export const CategoryTile = ({
  iconKey,
  colorGradient,
  color,
}: {
  iconKey: string;
  colorGradient: string;
  color: string;
}) => (
  <Box
    sx={{
      width: 44,
      height: 44,
      display: 'grid',
      placeItems: 'center',
      flexShrink: 0,
      bgcolor: alpha(color, 0.1),
      borderRadius: 1.5,
      '& > div': {
        bgcolor: 'transparent',
        width: 38,
        height: 38,
        '& svg': { fontSize: 24 },
      },
    }}
  >
    <CategoryIconBadge iconKey={iconKey} colorGradient={colorGradient} />
  </Box>
);

/** Small tinted label for a status, optionally explained in a tooltip. */
export const StatusPill = ({
  label,
  color,
  tooltip,
}: {
  label: string;
  color: string;
  tooltip?: string;
}) => {
  const pill = (
    <Box
      component="span"
      tabIndex={tooltip ? 0 : undefined}
      aria-label={tooltip ? `${label}. ${tooltip}` : undefined}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        px: 1,
        py: 0.25,
        borderRadius: 1,
        fontSize: 11,
        fontWeight: 600,
        lineHeight: 1.6,
        whiteSpace: 'nowrap',
        color,
        bgcolor: alpha(color, 0.1),
        cursor: tooltip ? 'help' : 'default',
      }}
    >
      {label}
    </Box>
  );
  return tooltip ? (
    <Tooltip title={tooltip} placement="top">
      {pill}
    </Tooltip>
  ) : (
    pill
  );
};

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
export const getMonthsLeft = (plan: AnnualPlanCategory) =>
  plan.months.filter((month) => !month.is_closed).length;

/** Whole-unit amounts in the user's currency, for tight spaces. */
export const useFormatWholeCurrency = () => {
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

/** The pace explained in one sentence: what was spent against what the plan expected by now. */
export const usePaceSentence = () => {
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  return (plan: AnnualPlanCategory) => {
    const difference = roundCents(plan.spent_ytd - plan.expected_to_date);
    return [
      t('budgetYear.plan.paceSentence', {
        spent: formatNumberAsCurrency.invoke(plan.spent_ytd),
        expected: formatNumberAsCurrency.invoke(plan.expected_to_date),
      }),
      difference > 0
        ? t('budgetYear.plan.aheadOfPlan', {
            amount: formatNumberAsCurrency.invoke(difference),
          })
        : t('budgetYear.plan.behindPlan', {
            amount: formatNumberAsCurrency.invoke(-difference),
          }),
      plan.pace === 'red' ? t('budgetYear.plan.noSlackHint') : '',
    ]
      .filter(Boolean)
      .join(' ');
  };
};

/** Pace of a category with a yearly margin; the tooltip says why. */
export const PaceChip = ({ plan }: { plan: AnnualPlanCategory }) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const paceSentence = usePaceSentence();
  if (plan.pace === 'none') return null;
  return (
    <StatusPill
      label={t(`budgetYear.plan.pace.${plan.pace}`)}
      color={paceColor(theme, plan.pace)}
      tooltip={paceSentence(plan)}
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

type MonthTone = 'good' | 'bad' | 'even' | 'future' | 'none';

/** One month of a horizontal month strip. */
type MonthTile = {
  key: number;
  label: string;
  value: string;
  caption?: string;
  tooltip: TooltipContent;
  tone: MonthTone;
  /** Signed amount drawn as a small bar around the middle line; none for months still to come. */
  amount?: number;
  isCurrent?: boolean;
};

const toneColors = (theme: Theme, tone: MonthTone) => {
  switch (tone) {
    case 'good':
      return {
        color: theme.palette.success.main,
        background: alpha(theme.palette.success.main, 0.08),
      };
    case 'bad':
      return {
        color: theme.palette.error.main,
        background: alpha(theme.palette.error.main, 0.08),
      };
    case 'even':
      return {
        color: theme.palette.info.main,
        background: alpha(theme.palette.info.main, 0.08),
      };
    case 'none':
      return { color: theme.palette.text.secondary, background: 'transparent' };
    default:
      return {
        color: theme.palette.text.secondary,
        background: alpha(theme.palette.text.primary, 0.04),
      };
  }
};

const BAR_HALF = 18;

const MonthTileView = ({ tile, scale }: { tile: MonthTile; scale: number }) => {
  const theme = useTheme();
  const { color, background } = toneColors(theme, tile.tone);
  const barHeight =
    tile.amount !== undefined && tile.amount !== 0 && scale > 0
      ? Math.max(3, Math.round((Math.abs(tile.amount) / scale) * BAR_HALF))
      : 0;
  const border = tile.isCurrent
    ? `1px solid ${theme.palette.primary.main}`
    : tile.tone === 'none'
      ? `1px dashed ${theme.palette.divider}`
      : '1px solid transparent';

  return (
    <Tooltip
      title={<TooltipLines content={tile.tooltip} />}
      slotProps={structuredTooltipSlotProps}
      placement="top"
    >
      <Box
        tabIndex={0}
        aria-label={tooltipText(tile.tooltip)}
        sx={{
          flex: '0 0 64px',
          minHeight: 104,
          boxSizing: 'border-box',
          borderRadius: 1,
          border,
          bgcolor: tile.isCurrent
            ? alpha(theme.palette.primary.main, 0.08)
            : background,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 0.5,
          py: 1,
        }}
      >
        <Typography
          sx={{
            fontSize: 11,
            lineHeight: 1.2,
            color: tile.isCurrent ? 'text.primary' : 'text.secondary',
            fontWeight: tile.isCurrent ? 700 : 400,
          }}
        >
          {tile.label}
        </Typography>
        <Box
          aria-hidden="true"
          sx={{ position: 'relative', width: 10, height: BAR_HALF * 2 }}
        >
          <Box
            sx={{
              position: 'absolute',
              left: -8,
              right: -8,
              top: BAR_HALF,
              height: '1px',
              bgcolor: 'divider',
            }}
          />
          {barHeight > 0 && (
            <Box
              sx={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: (tile.amount ?? 0) > 0 ? BAR_HALF - barHeight : BAR_HALF,
                height: barHeight,
                borderRadius: '3px',
                bgcolor: tile.isCurrent ? theme.palette.primary.main : color,
              }}
            />
          )}
        </Box>
        <Typography
          sx={{
            fontSize: 11,
            lineHeight: 1.2,
            fontWeight: tile.tone === 'future' ? 400 : 700,
            color:
              tile.isCurrent && tile.tone !== 'bad' ? 'primary.main' : color,
            whiteSpace: 'nowrap',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {tile.value}
        </Typography>
        {tile.caption && (
          <Typography
            sx={{
              fontSize: 10,
              lineHeight: 1.2,
              color: 'text.secondary',
              whiteSpace: 'nowrap',
            }}
          >
            {tile.caption}
          </Typography>
        )}
      </Box>
    </Tooltip>
  );
};

/** Months side by side in a row that scrolls sideways, opened at the month in focus. */
const MonthTileStrip = ({
  tiles,
  focusIndex,
  padding = 0,
}: {
  tiles: MonthTile[];
  focusIndex: number;
  padding?: number;
}) => {
  const theme = useTheme();
  const ref = useRef<HTMLDivElement>(null);
  const scale = Math.max(...tiles.map((tile) => Math.abs(tile.amount ?? 0)), 0);

  useLayoutEffect(() => {
    const container = ref.current;
    const target = container?.children[focusIndex] as HTMLElement | undefined;
    if (!container || !target) return;
    const paddingRight =
      Number.parseFloat(getComputedStyle(container).paddingRight) || 0;
    container.scrollLeft = Math.max(
      0,
      target.offsetLeft +
        target.offsetWidth +
        paddingRight -
        container.clientWidth,
    );
  }, [focusIndex]);

  return (
    <Box
      ref={ref}
      sx={{
        position: 'relative',
        display: 'flex',
        gap: 0.75,
        overflowX: 'auto',
        px: padding,
        pb: 0.75,
        scrollbarWidth: 'thin',
        scrollbarColor: `${alpha(theme.palette.text.primary, 0.2)} transparent`,
      }}
    >
      {tiles.map((tile) => (
        <MonthTileView key={tile.key} tile={tile} scale={scale} />
      ))}
    </Box>
  );
};

const usePlanTiles = (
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

  return plan.months.map((month): MonthTile => {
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
        tone: result < 0 ? 'bad' : 'future',
        amount: result,
        isCurrent: true,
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
    let tone: MonthTone = 'even';
    if (result > 0) tone = 'good';
    else if (result < 0) tone = 'bad';
    return {
      key: month.month,
      label,
      value: formatWhole(result, true),
      amount: result,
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

/** The month the strip opens at: the current one, or else the last closed one. */
const planFocusIndex = (plan: AnnualPlanCategory, currentMonth: number) => {
  if (currentMonth > 0) return currentMonth - 1;
  const closed = plan.months.filter((month) => month.is_closed);
  return closed.length > 0 ? closed[closed.length - 1].month - 1 : 0;
};

/** What each closed month left over or overspent, what is left this month, and the budgets still to come. */
export const MonthResults = ({
  plan,
  currentMonth,
  categoryNames,
  padding = 0,
}: {
  plan: AnnualPlanCategory;
  currentMonth: number;
  categoryNames: Map<string, string>;
  padding?: number;
}) => {
  const tiles = usePlanTiles(plan, currentMonth, categoryNames);
  return (
    <MonthTileStrip
      tiles={tiles}
      focusIndex={planFocusIndex(plan, currentMonth)}
      padding={padding}
    />
  );
};

/** One bar for the year: spent so far, a tick where the plan expected to be by today, and the end at budgets plus margin. */
export const YearMeter = ({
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
  const scale = Math.max(total, plan.spent_ytd, 0.01);
  const position = (value: number) =>
    `${Math.min(Math.max(value / scale, 0), 1) * 100}%`;
  const fill =
    plan.pace === 'none'
      ? theme.palette.info.main
      : paceColor(theme, plan.pace);
  const expected = t('budgetYear.plan.bar.expected', {
    amount: formatNumberAsCurrency.invoke(plan.expected_to_date),
  });
  const spent = formatNumberAsCurrency.invoke(plan.spent_ytd);
  const cap = formatNumberAsCurrency.invoke(total);
  const summary = [
    t('budgetYear.plan.bar.spent', { amount: spent }),
    plan.pace !== 'none' ? expected : '',
    t('budgetYear.plan.bar.total', { amount: cap }),
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <Box>
      <Box
        role="img"
        aria-label={summary}
        sx={{
          position: 'relative',
          height: 10,
          borderRadius: 5,
          bgcolor: alpha(theme.palette.text.primary, 0.13),
        }}
      >
        <Box
          sx={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            width: position(plan.spent_ytd),
            borderRadius: 5,
            bgcolor: fill,
          }}
        />
        {plan.pace !== 'none' && (
          <Tooltip title={expected} placement="top">
            <Box
              sx={{
                position: 'absolute',
                top: -4,
                bottom: -4,
                left: `calc(${position(plan.expected_to_date)} - 1px)`,
                width: 2,
                borderRadius: 1,
                bgcolor: 'text.primary',
                cursor: 'help',
                '&::after': {
                  content: '""',
                  position: 'absolute',
                  inset: '-4px -6px',
                },
              }}
            />
          </Tooltip>
        )}
      </Box>
      <Stack
        direction="row"
        justifyContent="space-between"
        gap={2}
        mt={1}
        sx={{
          fontSize: 12,
          color: 'text.secondary',
          fontVariantNumeric: 'tabular-nums',
          '& b': { color: 'text.primary', fontWeight: 600 },
        }}
      >
        <span>
          <Trans
            i18nKey="budgetYear.plan.meter.spent"
            values={{ amount: spent }}
            components={{ b: <b /> }}
          />
        </span>
        <span>
          <Trans
            i18nKey="budgetYear.plan.meter.cap"
            values={{ amount: cap }}
            components={{ b: <b /> }}
          />
        </span>
      </Stack>
    </Box>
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
/** The category's own colour, as the CSS gradient its icon badge uses. */
export const categoryGradient = (colorGradient?: string | null) =>
  cssGradients[colorGradient as ColorGradient] ?? undefined;

/** Top of the yearly planning dialogs: title and subtitle, with any buttons on the right. */
export const DialogHeader = ({
  id,
  title,
  subtitle,
  actions,
}: {
  id: string;
  title: string;
  subtitle: string;
  actions?: ReactNode;
}) => (
  <Stack direction="row" alignItems="flex-start" gap={1} sx={{ p: 3, pb: 2 }}>
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography id={id} component="h2" sx={{ fontSize: 20, fontWeight: 600 }}>
        {title}
      </Typography>
      <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 0.5 }}>
        {subtitle}
      </Typography>
    </Box>
    {actions}
  </Stack>
);

/** A figure in a tinted tile, for the totals at the top of a dialog. */
export const AccentStat = ({
  label,
  value,
  color,
  children,
}: {
  label: string;
  value: ReactNode;
  color: string;
  children?: ReactNode;
}) => (
  <Box
    sx={{
      px: 2,
      py: 1.5,
      borderRadius: 2,
      minWidth: 0,
      bgcolor: alpha(color, 0.08),
      border: '1px solid',
      borderColor: alpha(color, 0.24),
    }}
  >
    <Typography
      sx={{
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        color,
      }}
    >
      {label}
    </Typography>
    <Typography
      sx={{
        ...figureSx,
        fontSize: 24,
        mt: 0.5,
        overflowWrap: 'anywhere',
      }}
    >
      {value}
    </Typography>
    {children}
  </Box>
);
