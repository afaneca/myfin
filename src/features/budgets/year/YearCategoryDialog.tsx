import { Add, ChevronRight, Close, Tune } from '@mui/icons-material';
import {
  alpha,
  Box,
  Button,
  ButtonBase,
  Dialog,
  Divider,
  IconButton,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type { BudgetYearSummaryMonth } from '../../../services/budget/budgetServices.ts';
import { CategoryIcon } from '../../../services/category/categoryIcons.tsx';
import { getMonthsFullName } from '../../../utils/dateUtils.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import { useGoalColors } from '../../goals/goalAppearance.tsx';
import { useFormatWholeCurrency } from './AnnualPlanBlocks.tsx';
import { FavoriteButton, useMonthInSentence } from './YearCategoryCards.tsx';
import {
  hasPace,
  roundCents,
  type YearCategoryView,
  type YearPosition,
} from './yearCategoryView.ts';
import YearSpentProgress from './YearSpentProgress.tsx';

const bigFigureSx = {
  fontWeight: 700,
  letterSpacing: '-0.03em',
  fontVariantNumeric: 'tabular-nums',
  lineHeight: 1.1,
  overflowWrap: 'anywhere',
} as const;

type MonthCardProps = {
  month: BudgetYearSummaryMonth;
  position: YearPosition;
  onOpen?: () => void;
  onCreate: () => void;
};

/** One month in the dialog: its result once closed, what is left now, or its budget ahead. */
const MonthCard = ({ month, position, onOpen, onCreate }: MonthCardProps) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatWhole = useFormatWholeCurrency();
  const name = getMonthsFullName(month.month);
  const isCurrent = month.month === position.currentMonth;
  const isClosed =
    position.isPast ||
    (position.currentMonth > 0 && month.month < position.currentMonth);
  const baseSx = {
    minHeight: 104,
    width: '100%',
    p: 1.5,
    borderRadius: 2,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'flex-start',
    textAlign: 'left',
    border: '1px solid',
    fontVariantNumeric: 'tabular-nums',
  } as const;

  if (!month.has_budget) {
    return (
      <Box
        sx={{
          ...baseSx,
          borderStyle: 'dashed',
          borderColor: theme.palette.divider,
        }}
      >
        <Typography variant="body2" color="text.secondary">
          {name}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {t('budgetYear.month.noBudget')}
        </Typography>
        {month.actual > 0 && (
          <Typography variant="caption" color="text.secondary">
            {t('budgetYear.month.spent', {
              amount: formatWhole(month.actual),
            })}
          </Typography>
        )}
        <Button
          size="small"
          startIcon={<Add />}
          onClick={onCreate}
          aria-label={t('budgetYear.month.createFor', { month: name })}
          sx={{ alignSelf: 'flex-start', mt: 'auto', ml: -0.75 }}
        >
          {t('budgetYear.month.create')}
        </Button>
      </Box>
    );
  }

  const title: ReactNode = name;
  let figure: ReactNode;
  let detail: string;
  let figureColor: string = theme.palette.text.primary;
  let cardSx: object;
  const ofPlanned = t('budgetYear.month.ofPlanned', {
    spent: formatWhole(month.actual),
    planned: formatWhole(month.planned),
  });
  const left = roundCents(month.planned - month.actual);

  if (isCurrent) {
    figure =
      left < 0
        ? t('budgetYear.month.over', { amount: formatWhole(-left) })
        : t('budgetYear.month.left', { amount: formatWhole(left) });
    // Over budget reads in amber like the closed months, never in red.
    figureColor =
      left < 0
        ? theme.palette.mode === 'dark'
          ? theme.palette.warning.light
          : theme.palette.warning.dark
        : theme.palette.primary.main;
    detail = ofPlanned;
    cardSx = {
      borderColor: 'primary.main',
      bgcolor: alpha(theme.palette.primary.main, 0.08),
      color: 'primary.main',
    };
  } else if (isClosed) {
    figure = formatWhole(left, true);
    figureColor =
      left < 0
        ? theme.palette.mode === 'dark'
          ? theme.palette.warning.light
          : theme.palette.warning.dark
        : theme.palette.success.main;
    detail = ofPlanned;
    cardSx = { borderColor: 'divider', bgcolor: 'background.paper' };
  } else {
    figure = formatWhole(month.planned);
    figureColor = theme.palette.text.secondary;
    detail = t('budgetYear.month.budget');
    cardSx = { borderColor: 'transparent', bgcolor: 'action.hover' };
  }

  return (
    <ButtonBase
      onClick={onOpen}
      disabled={!onOpen}
      aria-label={t('budgetYear.month.open', { month: name })}
      sx={{
        ...baseSx,
        ...cardSx,
        '&:hover': { boxShadow: theme.shadows[2] },
      }}
    >
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography
          variant="body2"
          sx={{
            color: isCurrent ? 'primary.main' : 'text.secondary',
            fontWeight: isCurrent ? 600 : 400,
          }}
        >
          {title}
        </Typography>
        {onOpen && (
          <ChevronRight sx={{ fontSize: 18, color: 'text.secondary' }} />
        )}
      </Stack>
      <Typography
        sx={{ ...bigFigureSx, fontSize: 18, mt: 0.25, color: figureColor }}
      >
        {figure}
      </Typography>
      <Typography
        variant="caption"
        sx={{ color: isCurrent ? 'primary.main' : 'text.secondary' }}
      >
        {detail}
      </Typography>
    </ButtonBase>
  );
};

const StatementRow = ({
  label,
  value,
  bold,
}: {
  label: string;
  value: string;
  bold?: boolean;
}) => (
  <Stack
    direction="row"
    justifyContent="space-between"
    gap={3}
    sx={{ fontWeight: bold ? 700 : 400 }}
  >
    <Typography sx={{ fontWeight: 'inherit' }}>{label}</Typography>
    <Typography
      sx={{
        fontWeight: 'inherit',
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
      }}
    >
      {value}
    </Typography>
  </Stack>
);

/** How the amount left for the year adds up, from the budgets and the margin down to what was spent. */
const YearStatement = ({
  view,
  position,
}: {
  view: YearCategoryView;
  position: YearPosition;
}) => {
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const formatWhole = useFormatWholeCurrency();
  const { plan } = view;
  if (!plan) return null;
  const budgets = roundCents(
    plan.months.reduce((sum, month) => sum + month.planned, 0),
  );
  const moved = roundCents(
    plan.account.moves.reduce((sum, move) => sum + move.amount, 0),
  );
  const signed = (value: number) =>
    `${value < 0 ? '−' : '+'} ${formatNumberAsCurrency.invoke(Math.abs(value))}`;
  const totalLabel = position.isPast
    ? t('budgetYear.stats.leftAtYearEnd')
    : position.isFuture
      ? t('budgetYear.stats.toSpendInYear')
      : t('budgetYear.stats.freeUntilDecember');

  return (
    <Stack gap={1}>
      <Typography sx={{ fontWeight: 600, mb: 0.5 }}>
        {view.yearLeft < 0
          ? t('budgetYear.dialog.howWeGotThereOver', {
              amount: formatWhole(-view.yearLeft),
            })
          : t('budgetYear.dialog.howWeGotThere', {
              amount: formatWhole(view.yearLeft),
            })}
      </Typography>
      <StatementRow
        label={
          plan.months.some((month) => month.is_estimate)
            ? t('budgetYear.dialog.budgetsWithEstimates')
            : t('budgetYear.plan.breakdown.budgets')
        }
        value={formatNumberAsCurrency.invoke(budgets)}
      />
      <StatementRow
        label={t('budgetYear.plan.breakdown.margin')}
        value={signed(plan.margin)}
      />
      {plan.received > 0 && (
        <StatementRow
          label={t('budgetYear.plan.breakdown.received')}
          value={signed(plan.received)}
        />
      )}
      {plan.routed_out > 0 && (
        <StatementRow
          label={t('budgetYear.plan.breakdown.routedOut')}
          value={signed(-plan.routed_out)}
        />
      )}
      {plan.account.left_budget > 0 && (
        <StatementRow
          label={t('budgetYear.pulse.stat.leftBudget')}
          value={signed(-plan.account.left_budget)}
        />
      )}
      {moved !== 0 && (
        <StatementRow
          label={t('budgetYear.dialog.moves')}
          value={signed(moved)}
        />
      )}
      {!position.isFuture && (
        <StatementRow
          label={t('budgetYear.plan.breakdown.spent')}
          value={signed(-plan.spent_ytd)}
        />
      )}
      <Divider sx={{ my: 0.5 }} />
      <StatementRow
        bold
        label={totalLabel}
        value={formatNumberAsCurrency.invoke(view.yearLeft)}
      />
    </Stack>
  );
};

/** Left side of the dialog: the category's colour, this month first, then the year. */
const DialogSummary = ({
  view,
  position,
  isFavorite,
  onToggleFavorite,
}: {
  view: YearCategoryView;
  position: YearPosition;
  isFavorite: boolean;
  onToggleFavorite: () => void;
}) => {
  const { t } = useTranslation();
  const formatWhole = useFormatWholeCurrency();
  const monthName = useMonthInSentence();
  const colors = useGoalColors(view.category.color_gradient);
  const { thisMonth, plan, category } = view;
  const showMonth = Boolean(thisMonth?.has_budget);
  const monthsLeftText =
    plan && view.monthsLeft > 1 && view.yearLeft > 0 && !position.isFuture
      ? t('budgetYear.dialog.perMonth', {
          amount: formatWhole(view.yearLeft / view.monthsLeft),
          count: view.monthsLeft,
        })
      : '';

  let label: string;
  let figure: number;
  if (showMonth && thisMonth) {
    label =
      view.thisMonthLeft < 0
        ? t('budgetYear.dialog.overIn', {
            month: monthName(position.currentMonth),
          })
        : t('budgetYear.dialog.freeIn', {
            month: monthName(position.currentMonth),
          });
    figure = view.thisMonthLeft;
  } else if (plan) {
    figure = position.isFuture ? view.yearTotal : view.yearLeft;
    if (figure < 0) {
      label = position.isPast
        ? t('budgetYear.dialog.overInYear', { year: position.year })
        : t('budgetYear.dialog.overYear');
    } else {
      label = position.isPast
        ? t('budgetYear.stats.leftAtYearEnd')
        : position.isFuture
          ? t('budgetYear.stats.toSpendInYear')
          : t('budgetYear.stats.freeUntilDecember');
    }
  } else {
    figure = category.actual_ytd;
    label = t('budgetYear.dialog.spentIn', { year: position.year });
  }

  // What is left of the year, like on the cards: with a margin until December, without one the budgets so far.
  const yearRemaining = position.isFuture
    ? undefined
    : plan
      ? showMonth
        ? { left: view.yearLeft, total: plan.envelope }
        : undefined
      : category.planned_ytd > 0 || category.actual_ytd > 0
        ? {
            left: roundCents(category.planned_ytd - category.actual_ytd),
            total: category.planned_ytd,
          }
        : undefined;
  const soFar = !plan && hasPace(position);
  const yearLine = yearRemaining && {
    key: `budgetYear.dialog.${yearRemaining.left < 0 ? 'yearOverTotal' : 'yearLeftOf'}${soFar ? 'SoFar' : ''}`,
    values: {
      amount: formatWhole(Math.abs(yearRemaining.left)),
      total: formatWhole(yearRemaining.total),
      year: position.year,
    },
  };

  return (
    <Box
      sx={{
        position: 'relative',
        overflow: 'hidden',
        bgcolor: colors.surface,
        color: colors.ink,
        minHeight: { md: '100%' },
        flexShrink: 0,
      }}
    >
      <Stack
        sx={{
          position: 'relative',
          height: { md: '100%' },
          p: { xs: 3, md: 4 },
          gap: 0.5,
        }}
      >
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="flex-start"
        >
          <Box
            sx={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              bgcolor: colors.badge,
              '& svg': { fontSize: 32 },
            }}
          >
            <CategoryIcon iconKey={category.icon_key} />
          </Box>
          <FavoriteButton
            isFavorite={isFavorite}
            onToggle={onToggleFavorite}
            revealOnHover={false}
          />
        </Stack>
        <Typography
          component="h2"
          id="year-category-dialog-title"
          sx={{
            fontSize: { xs: 24, md: 28 },
            mt: 2,
            mb: { xs: 2, md: 4 },
            overflowWrap: 'anywhere',
          }}
        >
          {category.name}
        </Typography>
        <Box>
          <Typography>{label}</Typography>
          <Typography
            sx={{
              ...bigFigureSx,
              fontSize: { xs: 44, md: 56 },
              color: colors.ink,
            }}
          >
            {formatWhole(Math.abs(figure))}
          </Typography>
          {showMonth && thisMonth && (
            <Typography sx={{ mt: 0.5 }}>
              {t('budgetYear.tile.spentOf', {
                spent: formatWhole(thisMonth.actual),
                planned: formatWhole(thisMonth.planned),
              })}
            </Typography>
          )}
          {!showMonth && !position.isFuture && plan && (
            <Typography sx={{ mt: 0.5 }}>
              {t('budgetYear.tile.spentOf', {
                spent: formatWhole(view.spentYear),
                planned: formatWhole(view.yearTotal),
              })}
            </Typography>
          )}
          {yearLine && (
            <Typography
              sx={{ mt: 2, fontSize: 18, '& b': { fontWeight: 700 } }}
            >
              <Trans
                i18nKey={yearLine.key}
                values={yearLine.values}
                components={{ b: <b /> }}
              />
            </Typography>
          )}
          {monthsLeftText && (
            <Typography variant="body2" sx={{ opacity: 0.85 }}>
              {monthsLeftText}
            </Typography>
          )}
        </Box>
        <Box sx={{ mt: 'auto' }}>
          <YearSpentProgress view={view} position={position} />
        </Box>
      </Stack>
    </Box>
  );
};

type Props = {
  view?: YearCategoryView;
  position: YearPosition;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onClose: () => void;
  /** Budget id of each month of the year, by month number. */
  budgetIds: Map<number, bigint>;
  onOpenBudget: (budgetId: bigint) => void;
  onCreateBudget: (month: number) => void;
  onOpenPlanner?: () => void;
};

/** A category's year: this month and the year on the left, the months and the math on the right. */
const YearCategoryDialog = ({
  view,
  position,
  isFavorite,
  onToggleFavorite,
  onClose,
  budgetIds,
  onOpenBudget,
  onCreateBudget,
  onOpenPlanner,
}: Props) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const fullScreen = useMediaQuery(theme.breakpoints.down('md'));

  return (
    <Dialog
      open={Boolean(view)}
      onClose={onClose}
      fullScreen={fullScreen}
      maxWidth={false}
      aria-labelledby="year-category-dialog-title"
      slotProps={{
        paper: {
          sx: {
            width: { md: 'min(1180px, calc(100vw - 64px))' },
            borderRadius: { md: 4 },
            overflow: 'hidden',
            backgroundImage: 'none',
          },
        },
      }}
    >
      {view && (
        <Box
          sx={{
            display: { xs: 'block', md: 'grid' },
            gridTemplateColumns: { md: '5fr 7fr' },
            minHeight: { md: 620 },
            overflowY: 'auto',
          }}
        >
          <DialogSummary
            view={view}
            position={position}
            isFavorite={isFavorite}
            onToggleFavorite={onToggleFavorite}
          />
          <Box
            sx={{ p: { xs: 2.5, md: 4 }, pt: { xs: 2, md: 3 }, minWidth: 0 }}
          >
            <Stack direction="row" justifyContent="flex-end" gap={1} mb={1}>
              {view.plan && onOpenPlanner && (
                <Tooltip title={t('budgetYear.planner.open')}>
                  <IconButton
                    aria-label={t('budgetYear.planner.open')}
                    onClick={onOpenPlanner}
                  >
                    <Tune />
                  </IconButton>
                </Tooltip>
              )}
              <Tooltip title={t('common.close')}>
                <IconButton aria-label={t('common.close')} onClick={onClose}>
                  <Close />
                </IconButton>
              </Tooltip>
            </Stack>
            <Typography sx={{ fontWeight: 600, mb: 2 }}>
              {t('budgetYear.dialog.monthByMonth')}
            </Typography>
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
              {view.months.map((month) => {
                const budgetId = budgetIds.get(month.month);
                return (
                  <MonthCard
                    key={month.month}
                    month={month}
                    position={position}
                    onOpen={
                      budgetId !== undefined
                        ? () => onOpenBudget(budgetId)
                        : undefined
                    }
                    onCreate={() => onCreateBudget(month.month)}
                  />
                );
              })}
            </Box>
            {view.plan && (
              <>
                <Divider sx={{ my: 3 }} />
                <YearStatement view={view} position={position} />
              </>
            )}
          </Box>
        </Box>
      )}
    </Dialog>
  );
};

export default YearCategoryDialog;
