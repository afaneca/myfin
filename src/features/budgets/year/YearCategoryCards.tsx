import { CheckCircle, Speed, Star, StarBorder } from '@mui/icons-material';
import {
  alpha,
  Box,
  ButtonBase,
  Chip,
  IconButton,
  Stack,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { amber } from '@mui/material/colors';
import type { Theme } from '@mui/material/styles';
import type { KeyboardEvent, ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type { AnnualPlanLeftBudgetMonth } from '../../../services/budget/budgetServices.ts';
import { CategoryIcon } from '../../../services/category/categoryIcons.tsx';
import { getMonthsFullName } from '../../../utils/dateUtils.ts';
import { useGoalColors } from '../../goals/goalAppearance.tsx';
import {
  structuredTooltipSlotProps,
  TooltipLines,
  tooltipText,
  useFormatWholeCurrency,
  yearBoardSx,
} from './AnnualPlanBlocks.tsx';
import {
  getSpendStatus,
  hasPace,
  roundCents,
  type SpendStatus,
  type YearCategoryView,
  type YearPosition,
} from './yearCategoryView.ts';

/** Month names stay lowercase mid-sentence everywhere but in English. */
export const useMonthInSentence = () => {
  const { i18n } = useTranslation();
  return (month: number) => {
    const name = getMonthsFullName(month);
    return i18n.language.startsWith('en') ? name : name.toLocaleLowerCase();
  };
};

/** Share of this month's budget already spent, from 0 to 100. */
export const monthFillPercent = (view: YearCategoryView) => {
  if (view.thisMonth?.has_budget) {
    if (view.thisMonth.planned <= 0) return view.thisMonth.actual > 0 ? 100 : 0;
    return Math.min(
      Math.max((view.thisMonth.actual / view.thisMonth.planned) * 100, 0),
      100,
    );
  }
  if (!view.plan) {
    const { planned_ytd: planned, actual_ytd: spent } = view.category;
    if (planned <= 0) return spent > 0 ? 100 : 0;
    return Math.min(Math.max((spent / planned) * 100, 0), 100);
  }
  if (view.yearTotal > 0 && view.thisMonth === undefined) {
    return Math.min(Math.max((view.spentYear / view.yearTotal) * 100, 0), 100);
  }
  return 0;
};

export const handleCardKeyDown =
  (onClick: () => void) => (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick();
    }
  };

type FavoriteButtonProps = {
  isFavorite: boolean;
  onToggle: () => void;
  /** The star of a category that is not a favourite shows only on hover. */
  revealOnHover?: boolean;
};

export const FavoriteButton = ({
  isFavorite,
  onToggle,
  revealOnHover = true,
}: FavoriteButtonProps) => {
  const { t } = useTranslation();
  const label = isFavorite
    ? t('budgetYear.removeFavorite')
    : t('budgetYear.addFavorite');
  return (
    <Tooltip title={label} placement="top">
      <IconButton
        size="small"
        className="favorite-toggle"
        aria-label={label}
        aria-pressed={isFavorite}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        onKeyDown={(event) => event.stopPropagation()}
        sx={{
          color: isFavorite ? amber[600] : 'text.secondary',
          opacity: revealOnHover && !isFavorite ? 0 : 1,
          transition: 'opacity 150ms',
          '&:focus-visible': { opacity: 1 },
          '@media (hover: none)': { opacity: 1 },
        }}
      >
        {isFavorite ? <Star /> : <StarBorder />}
      </IconButton>
    </Tooltip>
  );
};

/** A nearly white badge that reads on every category colour. */
const TileBadge = ({
  label,
  isOver,
  isOutOfRoom = false,
}: {
  label: string;
  isOver: boolean;
  isOutOfRoom?: boolean;
}) => (
  <Chip
    size="small"
    icon={
      isOver ? <Speed fontSize="small" /> : <CheckCircle fontSize="small" />
    }
    label={label}
    sx={(theme) => ({
      alignSelf: 'flex-start',
      maxWidth: '100%',
      height: 'auto',
      minHeight: 30,
      px: 0.5,
      '& .MuiChip-label': { whiteSpace: 'normal', py: 0.5 },
      fontWeight: 600,
      fontSize: 13,
      color: isOutOfRoom ? 'error.main' : 'text.primary',
      bgcolor: `color-mix(in srgb, ${theme.palette.background.paper} 75%, transparent)`,
      '& .MuiChip-icon': {
        color: isOutOfRoom ? 'error.main' : 'text.primary',
      },
    })}
  />
);

/** Spent against what the plan expected by today, as a badge: "130 € below plan". */
export const PaceBadge = ({ view }: { view: YearCategoryView }) => {
  const { t } = useTranslation();
  const formatWhole = useFormatWholeCurrency();
  const difference = view.paceDifference;
  if (difference === undefined || !view.plan) return null;
  const isOver = difference > 0;
  const label =
    difference === 0
      ? t('budgetYear.pace.onPlan')
      : isOver
        ? t('budgetYear.pace.above', { amount: formatWhole(difference) })
        : t('budgetYear.pace.below', { amount: formatWhole(-difference) });
  return (
    <TileBadge
      label={label}
      isOver={isOver}
      isOutOfRoom={view.plan.pace === 'red'}
    />
  );
};

/** The label of a category without a yearly margin against its budgets so far, or undefined without any. */
const useSpendLabel = () => {
  const { t } = useTranslation();
  /** With inYear, the label says it is about the year, for tiles whose figure and fill are about this month. */
  return (planned: number, actual: number, inYear = false) => {
    const status = getSpendStatus(planned, actual);
    if (status === 'none') return undefined;
    const prefix = inYear ? 'budgetYear.chip.year.' : 'budgetYear.chip.';
    if (status === 'under') return { status, label: t(`${prefix}underPlan`) };
    if (status === 'onPlan') return { status, label: t(`${prefix}onPlan`) };
    if (planned <= 0) return { status, label: t(`${prefix}noPlan`) };
    return {
      status,
      label: t(`${prefix}overPercent`, {
        percentage: Math.round(((actual - planned) / planned) * 100),
      }),
    };
  };
};

/** The badge of a tile: the pace with a yearly margin, the budgets so far without one. */
export const TileStatus = ({ view }: { view: YearCategoryView }) => {
  const spendLabel = useSpendLabel();
  if (view.plan) return <PaceBadge view={view} />;
  if (Number(view.category.exclude_from_budgets) === 1) return null;
  const spend = spendLabel(
    view.category.planned_ytd,
    view.category.actual_ytd,
    true,
  );
  if (!spend) return null;
  return (
    <TileBadge
      label={spend.label}
      isOver={spend.status === 'over' || spend.status === 'wayOver'}
    />
  );
};

/** The year of a category without a margin: spent of budgeted, or how much over it went, in bold. */
export const YearSpentLine = ({
  planned,
  spent,
}: {
  planned: number;
  spent: number;
}) => {
  const { t } = useTranslation();
  const formatWhole = useFormatWholeCurrency();
  const status = getSpendStatus(planned, spent);
  const values = {
    spent: formatWhole(spent),
    planned: formatWhole(planned),
    amount: formatWhole(spent - planned),
  };
  if (planned > 0 && (status === 'over' || status === 'wayOver')) {
    return (
      <Box component="span" sx={{ '& b': { fontWeight: 700 } }}>
        <Trans
          i18nKey="budgetYear.dialog.yearOverBudget"
          values={values}
          components={{ b: <b /> }}
        />
      </Box>
    );
  }
  return <>{t('budgetYear.dialog.yearSpentOf', values)}</>;
};

const tileAmountSx = {
  fontWeight: 700,
  letterSpacing: '-0.03em',
  fontVariantNumeric: 'tabular-nums',
  lineHeight: 1.1,
  overflowWrap: 'anywhere',
} as const;

/** How much further, in share of the month, spending may run ahead of the days gone and still be on track. */
const MONTH_PACE_SLACK = 0.05;
/** Bills paid early in the month would read as spending fast, so the pace waits until this day has passed. */
const MONTH_PACE_FIRST_DAYS = 7;
/** From this share of the month's budget spent, there is little left to pace. */
const MONTH_PACE_NEARLY_SPENT = 0.95;

/**
 * This month's pace: on track while the share of the budget spent stays within five points of the share of the
 * month gone, fast beyond. None without a budget this month, in its first week, once nearly all of it is spent, or
 * outside the current year.
 */
export const getMonthPace = (
  view: YearCategoryView,
  position: YearPosition,
  today: Date = new Date(),
): 'onTrack' | 'fast' | undefined => {
  const month = view.thisMonth;
  if (position.currentMonth === 0 || !month?.has_budget) return undefined;
  if (month.planned <= 0) return undefined;
  const spentShare = month.actual / month.planned;
  if (today.getDate() <= MONTH_PACE_FIRST_DAYS) return undefined;
  if (spentShare >= MONTH_PACE_NEARLY_SPENT - 1e-9) return undefined;
  const daysInMonth = new Date(
    today.getFullYear(),
    today.getMonth() + 1,
    0,
  ).getDate();
  const monthGone = today.getDate() / daysInMonth;
  return spentShare <= monthGone + MONTH_PACE_SLACK + 1e-9 ? 'onTrack' : 'fast';
};

/** What is left of the year and out of how much: until December with a margin, the budgets so far without one. */
const getYearRemaining = (view: YearCategoryView) => {
  if (view.plan) {
    return { left: view.yearLeft, total: view.plan.envelope };
  }
  const { planned_ytd: planned, actual_ytd: spent } = view.category;
  if (planned === 0 && spent === 0) return undefined;
  return { left: roundCents(planned - spent), total: planned };
};

/** The big figure of a favourite card and its caption: this month first, the year when the month has no budget. */
const useCardFigure = () => {
  const { t } = useTranslation();
  const monthName = useMonthInSentence();
  return (view: YearCategoryView, position: YearPosition) => {
    const { thisMonth } = view;
    if (thisMonth?.has_budget && position.currentMonth > 0) {
      return {
        figure: view.thisMonthLeft,
        caption: t(
          view.thisMonthLeft < 0
            ? 'budgetYear.tile.overIn'
            : 'budgetYear.tile.freeIn',
          { month: monthName(position.currentMonth) },
        ),
        isMonth: true,
      };
    }
    if (!view.plan) {
      return position.isFuture
        ? {
            figure: view.category.planned_year,
            caption: t('budgetYear.tile.budgetedFor', { year: position.year }),
            isMonth: false,
          }
        : {
            figure: view.category.actual_ytd,
            caption: t('budgetYear.tile.spentIn', { year: position.year }),
            isMonth: false,
          };
    }
    if (position.isFuture) {
      return {
        figure: view.yearTotal,
        caption: t('budgetYear.tile.futureYear', { year: position.year }),
        isMonth: false,
      };
    }
    const isOver = view.yearLeft < 0;
    return {
      figure: view.yearLeft,
      caption: position.isPast
        ? t(
            isOver
              ? 'budgetYear.tile.pastYearOver'
              : 'budgetYear.tile.pastYear',
            {
              year: position.year,
            },
          )
        : t(
            isOver
              ? 'budgetYear.tile.untilDecemberOver'
              : 'budgetYear.tile.untilDecember',
          ),
      isMonth: false,
    };
  };
};

/** This month's pace on a favourite card: green when on track, amber when spending fast. */
const MonthPaceBadge = ({ pace }: { pace: 'onTrack' | 'fast' }) => {
  const { t } = useTranslation();
  return (
    <Chip
      size="small"
      icon={
        pace === 'fast' ? (
          <Speed fontSize="small" />
        ) : (
          <CheckCircle fontSize="small" />
        )
      }
      label={
        pace === 'fast'
          ? t('budgetYear.pace.monthFast')
          : t('budgetYear.pace.monthOnTrack')
      }
      sx={(theme) => {
        const isDark = theme.palette.mode === 'dark';
        const palette =
          pace === 'fast' ? theme.palette.warning : theme.palette.success;
        const ink = isDark ? palette.light : palette.dark;
        return {
          alignSelf: 'flex-start',
          height: 30,
          px: 0.5,
          fontWeight: 600,
          fontSize: 13,
          color: ink,
          bgcolor: isDark
            ? 'rgba(0, 0, 0, 0.3)'
            : `color-mix(in srgb, ${theme.palette.background.paper} 70%, transparent)`,
          '& .MuiChip-icon': { color: ink },
        };
      }}
    />
  );
};

type MarginTileProps = {
  view: YearCategoryView;
  position: YearPosition;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onOpen: () => void;
};

/**
 * A favourite category, tinted like a goal card: this month's figure, a line with what is left of the year or how far
 * it went over, and this month's pace. The darker tint fills from the left with this month's share spent.
 */
export const MarginTile = ({
  view,
  position,
  isFavorite,
  onToggleFavorite,
  onOpen,
}: MarginTileProps) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const colors = useGoalColors(view.category.color_gradient);
  const formatWhole = useFormatWholeCurrency();
  const cardFigure = useCardFigure();
  const { figure, caption, isMonth } = cardFigure(view, position);
  const fill = monthFillPercent(view);
  const pace = getMonthPace(view, position);
  // When the big figure is already the year, the year line would only repeat it.
  const year = isMonth || !view.plan ? getYearRemaining(view) : undefined;
  // Without a margin the total is the budgets so far, which make the whole year only from December on.
  const soFar = !view.plan && hasPace(position);
  const yearLine =
    year && !position.isFuture
      ? year.left < 0
        ? t(
            soFar
              ? 'budgetYear.tile.yearOverTotalSoFar'
              : 'budgetYear.tile.yearOverTotal',
            {
              amount: formatWhole(-year.left),
              total: formatWhole(year.total),
              year: position.year,
            },
          )
        : t(
            soFar
              ? 'budgetYear.tile.yearLeftOfSoFar'
              : 'budgetYear.tile.yearLeftOf',
            {
              amount: formatWhole(year.left),
              total: formatWhole(year.total),
              year: position.year,
            },
          )
      : undefined;

  return (
    <Box
      role="button"
      tabIndex={0}
      aria-label={view.category.name}
      onClick={onOpen}
      onKeyDown={handleCardKeyDown(onOpen)}
      sx={{
        position: 'relative',
        overflow: 'hidden',
        minHeight: 200,
        borderRadius: 4,
        cursor: 'pointer',
        bgcolor: colors.surface,
        color: colors.ink,
        transition: 'transform 0.2s, box-shadow 0.2s',
        '&:hover, &:focus-visible': {
          transform: 'translateY(-3px)',
          boxShadow: theme.shadows[6],
          outline: 'none',
        },
        '&:hover .favorite-toggle': { opacity: 1 },
      }}
    >
      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: `${fill}%`,
          bgcolor: colors.fill,
          transition: 'width 0.4s',
        }}
      />
      <Stack
        sx={{ position: 'relative', height: '100%', p: { xs: 2, sm: 2.5 } }}
      >
        <Stack direction="row" alignItems="center" gap={1.5}>
          <Box
            sx={{
              width: { xs: 40, sm: 48 },
              height: { xs: 40, sm: 48 },
              flexShrink: 0,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              color: colors.ink,
              bgcolor: colors.badge,
            }}
          >
            <CategoryIcon iconKey={view.category.icon_key} />
          </Box>
          <Tooltip title={view.category.name} placement="top">
            <Typography
              sx={{
                flex: 1,
                minWidth: 0,
                fontWeight: 700,
                fontSize: { xs: 16, sm: 17 },
                lineHeight: 1.3,
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                overflowWrap: 'anywhere',
              }}
            >
              {view.category.name}
            </Typography>
          </Tooltip>
          <FavoriteButton isFavorite={isFavorite} onToggle={onToggleFavorite} />
        </Stack>
        <Stack
          direction="row"
          alignItems="baseline"
          flexWrap="wrap"
          columnGap={1}
          sx={{ mt: 2 }}
        >
          <Typography
            sx={{
              ...tileAmountSx,
              fontSize: 32,
              // On a tint, red reads badly: the caption says when the amount is over.
              color: colors.ink,
            }}
          >
            {formatWhole(Math.abs(figure))}
          </Typography>
          <Typography variant="body2">{caption}</Typography>
        </Stack>
        {yearLine && (
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {yearLine}
          </Typography>
        )}
        {pace && (
          <Box mt={2}>
            <MonthPaceBadge pace={pace} />
          </Box>
        )}
      </Stack>
    </Box>
  );
};

const spendColor = (theme: Theme, status: SpendStatus) => {
  switch (status) {
    case 'under':
      return theme.palette.success;
    case 'over':
      return theme.palette.warning;
    case 'wayOver':
      return theme.palette.error;
    default:
      return undefined;
  }
};

/** How a category without a yearly margin compares with its budgets so far. */
export const SpendChip = ({
  planned,
  actual,
}: {
  planned: number;
  actual: number;
}) => {
  const theme = useTheme();
  const spendLabel = useSpendLabel();
  const spend = spendLabel(planned, actual);
  if (!spend) return null;
  const { status, label } = spend;
  const palette = spendColor(theme, status);
  const isDark = theme.palette.mode === 'dark';
  return (
    <Chip
      size="small"
      label={label}
      sx={{
        fontWeight: 600,
        color: palette
          ? isDark
            ? palette.light
            : palette.dark
          : 'text.primary',
        bgcolor: palette
          ? alpha(palette.main, isDark ? 0.2 : 0.14)
          : 'action.selected',
      }}
    />
  );
};

/** The category icon in a round badge filled with the category's colour. */
export const CategoryAvatar = ({
  iconKey,
  colorGradient,
}: {
  iconKey: string;
  colorGradient: string;
}) => {
  const colors = useGoalColors(colorGradient);
  return (
    <Box
      sx={{
        width: 40,
        height: 40,
        borderRadius: '50%',
        flexShrink: 0,
        display: 'grid',
        placeItems: 'center',
        color: '#fff',
        bgcolor: colors.tint,
        '& svg': { fontSize: 22 },
      }}
    >
      <CategoryIcon iconKey={iconKey} />
    </Box>
  );
};

type PlainRowProps = {
  view: YearCategoryView;
  /** Where the year stands: a row with a yearly margin leads with this month, and a year ahead shows its budgets. */
  position?: YearPosition;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onOpen: () => void;
};

/** Pace of a category with a yearly margin, as a coloured chip for a row. */
const RowPaceChip = ({ view }: { view: YearCategoryView }) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatWhole = useFormatWholeCurrency();
  const difference = view.paceDifference;
  if (difference === undefined || !view.plan) return null;
  const status: SpendStatus =
    view.plan.pace === 'red'
      ? 'wayOver'
      : difference > 0
        ? 'over'
        : difference < 0
          ? 'under'
          : 'onPlan';
  const label =
    difference === 0
      ? t('budgetYear.chip.onPlan')
      : difference > 0
        ? t('budgetYear.pace.aboveShort', { amount: formatWhole(difference) })
        : t('budgetYear.pace.belowShort', { amount: formatWhole(-difference) });
  const palette = spendColor(theme, status);
  const isDark = theme.palette.mode === 'dark';
  return (
    <Chip
      size="small"
      label={label}
      sx={{
        fontWeight: 600,
        color: palette
          ? isDark
            ? palette.light
            : palette.dark
          : 'text.primary',
        bgcolor: palette
          ? alpha(palette.main, isDark ? 0.2 : 0.14)
          : 'action.selected',
      }}
    />
  );
};

/** The two lines of a row with a yearly margin: this month first, then until December. */
const MarginRowAmount = ({
  view,
  position,
}: {
  view: YearCategoryView;
  position: YearPosition;
}) => {
  const { t } = useTranslation();
  const formatWhole = useFormatWholeCurrency();
  const monthName = useMonthInSentence();
  const { thisMonth } = view;
  const showMonth =
    thisMonth?.has_budget === true && !position.isPast && !position.isFuture;
  return (
    <>
      {showMonth && (
        <Typography
          component="span"
          sx={{ display: 'block', color: 'text.primary', fontWeight: 600 }}
        >
          {t(
            view.thisMonthLeft < 0
              ? 'budgetYear.row.monthOver'
              : 'budgetYear.row.month',
            {
              amount: formatWhole(Math.abs(view.thisMonthLeft)),
              month: monthName(position.currentMonth),
            },
          )}
        </Typography>
      )}
      <Box
        component="span"
        sx={{ display: 'block', '& b': { fontWeight: 700 } }}
      >
        {position.isFuture ? (
          <Trans
            i18nKey="budgetYear.tile.futureYearAmount"
            values={{
              amount: formatWhole(view.yearTotal),
              year: position.year,
            }}
            components={{ b: <b /> }}
          />
        ) : (
          <Trans
            i18nKey={
              view.yearLeft < 0
                ? 'budgetYear.tile.yearOver'
                : 'budgetYear.tile.year'
            }
            values={{ amount: formatWhole(Math.abs(view.yearLeft)) }}
            components={{ b: <b /> }}
          />
        )}
      </Box>
    </>
  );
};

/** A category in a list: spent against budgets so far, or this month and the year with a yearly margin. */
export const PlainCategoryRow = ({
  view,
  position,
  isFavorite,
  onToggleFavorite,
  onOpen,
}: PlainRowProps) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatWhole = useFormatWholeCurrency();
  const colors = useGoalColors(view.category.color_gradient);
  const { category } = view;
  const isExcluded = Number(category.exclude_from_budgets) === 1;
  const barMax = Math.max(category.planned_ytd, category.actual_ytd, 0.01);
  // With a margin the bar is the year's spending against budgets plus margin.
  const barPercent =
    view.plan && position
      ? Math.min(
          Math.max(view.spentYear / Math.max(view.yearTotal, 0.01), 0),
          1,
        ) * 100
      : (Math.max(category.actual_ytd, 0) / barMax) * 100;

  return (
    <Box
      role="button"
      tabIndex={0}
      aria-label={category.name}
      onClick={onOpen}
      onKeyDown={handleCardKeyDown(onOpen)}
      sx={{
        display: 'grid',
        cursor: 'pointer',
        width: '100%',
        textAlign: 'left',
        alignItems: 'center',
        columnGap: { xs: 2, lg: 3 },
        rowGap: 1,
        px: { xs: 2, sm: 3 },
        py: 2,
        opacity: isExcluded ? 0.6 : 1,
        gridTemplateColumns: {
          xs: 'minmax(0, 1fr) auto auto',
          md: 'minmax(120px, 2fr) minmax(120px, 1.4fr) minmax(60px, 1.6fr) auto auto',
        },
        gridTemplateAreas: {
          // On a phone the chip sits by the amount, so the name keeps the first line.
          xs: '"name name fav" "amount chip chip" "bar bar bar"',
          md: '"name amount bar fav chip"',
        },
        '&:hover, &:focus-visible': {
          bgcolor: 'action.hover',
          outline: 'none',
        },
        '&:hover .favorite-toggle': { opacity: 1 },
        '& + &': { borderTop: '1px solid', borderColor: 'divider' },
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        gap={2}
        sx={{ gridArea: 'name', minWidth: 0 }}
      >
        <CategoryAvatar
          iconKey={category.icon_key}
          colorGradient={category.color_gradient}
        />
        <Box minWidth={0}>
          <Typography noWrap title={category.name} sx={{ fontWeight: 600 }}>
            {category.name}
          </Typography>
          {isExcluded && (
            <Typography variant="caption" color="text.secondary">
              {t('budgetYear.excludedFromTotals')}
            </Typography>
          )}
        </Box>
      </Stack>
      <Typography
        variant="body2"
        sx={{
          gridArea: 'amount',
          color: 'text.secondary',
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'normal',
        }}
      >
        {view.plan && position ? (
          <MarginRowAmount view={view} position={position} />
        ) : position?.isFuture ? (
          `${formatWhole(category.planned_year)} ${t('budgetYear.tile.budgetedFor', { year: position.year })}`
        ) : (
          t('budgetYear.tile.spentOf', {
            spent: formatWhole(category.actual_ytd),
            planned: formatWhole(category.planned_ytd),
          })
        )}
      </Typography>
      <Box
        aria-hidden="true"
        sx={{
          gridArea: 'bar',
          // A year ahead has nothing spent yet, so an empty bar would say nothing.
          visibility: position?.isFuture ? 'hidden' : 'visible',
          height: 8,
          borderRadius: 4,
          bgcolor: alpha(theme.palette.text.primary, 0.08),
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            height: '100%',
            width: `${barPercent}%`,
            borderRadius: 4,
            bgcolor: colors.tint,
          }}
        />
      </Box>
      <Box sx={{ gridArea: 'fav' }}>
        <FavoriteButton isFavorite={isFavorite} onToggle={onToggleFavorite} />
      </Box>
      <Box sx={{ gridArea: 'chip', textAlign: 'right' }}>
        {view.plan ? (
          <RowPaceChip view={view} />
        ) : (
          <SpendChip
            planned={category.planned_ytd}
            actual={category.actual_ytd}
          />
        )}
      </Box>
    </Box>
  );
};

export const PlainRowList = ({ children }: { children: ReactNode }) => {
  const theme = useTheme();
  return (
    <Box sx={{ ...yearBoardSx(theme), overflow: 'hidden' }}>{children}</Box>
  );
};

/** One figure at the top of the page: an icon in a soft circle, a label, the value and a short note. */
export const YearStatCard = ({
  icon,
  color,
  label,
  value,
  note,
  valueColor,
  onClick,
  inline = false,
}: {
  /** Without its own border, for a row of figures inside another card. */
  inline?: boolean;
  icon: ReactNode;
  color: string;
  label: string;
  value: string;
  note?: string;
  valueColor?: string;
  onClick?: () => void;
}) => {
  const theme = useTheme();
  const content = (
    <Stack direction="row" alignItems="center" gap={2} sx={{ minWidth: 0 }}>
      <Box
        sx={{
          width: 48,
          height: 48,
          borderRadius: '50%',
          flexShrink: 0,
          display: { xs: 'none', sm: 'grid' },
          placeItems: 'center',
          color,
          bgcolor: alpha(color, theme.palette.mode === 'dark' ? 0.2 : 0.12),
        }}
      >
        {icon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography
          variant="caption"
          component="p"
          color="text.secondary"
          sx={{ lineHeight: 1.4 }}
        >
          {label}
        </Typography>
        <Stack
          direction="row"
          alignItems="baseline"
          flexWrap="wrap"
          columnGap={1}
        >
          <Typography
            variant="h5"
            sx={{
              fontWeight: 700,
              fontVariantNumeric: 'tabular-nums',
              whiteSpace: 'nowrap',
              color: valueColor ?? 'text.primary',
            }}
          >
            {value}
          </Typography>
          {note && (
            <Typography variant="caption" color="text.secondary">
              {note}
            </Typography>
          )}
        </Stack>
      </Box>
    </Stack>
  );
  const cardSx = {
    ...(inline ? { minWidth: 0 } : yearBoardSx(theme)),
    px: inline ? 0 : { xs: 2, sm: 2.5 },
    py: inline ? 0.5 : 2,
    display: 'flex',
    alignItems: 'center',
    textAlign: 'left',
    justifyContent: 'flex-start',
  } as const;
  if (!onClick) return <Box sx={cardSx}>{content}</Box>;
  return (
    <ButtonBase
      onClick={onClick}
      sx={{ ...cardSx, '&:hover': { bgcolor: 'action.hover' } }}
    >
      {content}
    </ButtonBase>
  );
};

export const CountBadge = ({ count }: { count: number }) => (
  <Box
    component="span"
    sx={{
      display: 'inline-grid',
      placeItems: 'center',
      minWidth: 26,
      height: 22,
      px: 0.75,
      ml: 1,
      borderRadius: 999,
      fontSize: 13,
      fontWeight: 600,
      color: 'text.secondary',
      bgcolor: 'action.selected',
      verticalAlign: 'middle',
    }}
  >
    {count}
  </Box>
);

/** What left the budget in each closed month, as plain numbers; the tooltip lists the categories. */
export const LeftBudgetMonths = ({
  months,
  categoryNames,
}: {
  months: AnnualPlanLeftBudgetMonth[];
  categoryNames: Map<string, string>;
}) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatWhole = useFormatWholeCurrency();
  const byMonth = new Map(months.map((month) => [month.month, month]));
  const negativeColor =
    theme.palette.mode === 'dark'
      ? theme.palette.warning.light
      : theme.palette.warning.dark;

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: 'repeat(2, minmax(0, 1fr))',
          sm: 'repeat(4, minmax(0, 1fr))',
        },
        gap: 1.5,
      }}
    >
      {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => {
        const entry = byMonth.get(month);
        const name = getMonthsFullName(month);
        const card = (
          <Box
            tabIndex={entry ? 0 : undefined}
            aria-label={
              entry
                ? tooltipText({
                    title: name,
                    rows: entry.categories.map((item) => ({
                      label:
                        categoryNames.get(item.category_id.toString()) ??
                        t('budgetYear.plan.flow.unknownCategory'),
                      value: formatWhole(item.amount, true),
                    })),
                  })
                : undefined
            }
            sx={{
              p: 1.5,
              borderRadius: 2,
              border: '1px solid',
              borderColor: entry ? 'divider' : 'transparent',
              bgcolor: entry ? 'background.paper' : 'action.hover',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <Typography variant="body2" color="text.secondary">
              {name}
            </Typography>
            <Typography
              sx={{
                ...tileAmountSx,
                fontSize: 18,
                mt: 0.25,
                color: !entry
                  ? 'text.disabled'
                  : entry.amount < 0
                    ? negativeColor
                    : theme.palette.success.main,
              }}
            >
              {entry ? formatWhole(entry.amount, true) : '—'}
            </Typography>
          </Box>
        );
        if (!entry) return <Box key={month}>{card}</Box>;
        return (
          <Tooltip
            key={month}
            placement="top"
            slotProps={structuredTooltipSlotProps}
            title={
              <TooltipLines
                content={{
                  title: name,
                  rows: entry.categories.map((item) => ({
                    label:
                      categoryNames.get(item.category_id.toString()) ??
                      t('budgetYear.plan.flow.unknownCategory'),
                    value: formatWhole(item.amount, true),
                  })),
                }}
              />
            }
          >
            {card}
          </Tooltip>
        );
      })}
    </Box>
  );
};
