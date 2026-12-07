import {
  CallSplit,
  ChevronLeft,
  ChevronRight,
  ExpandMore,
  InfoOutlined,
  Search,
  Star,
  StarBorder,
  TrendingDown,
  Tune,
} from '@mui/icons-material';
import {
  Alert,
  alpha,
  Box,
  Button,
  ButtonBase,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  Paper,
  Skeleton,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import localStore from '../../../data/localStore.ts';
import { useUserData } from '../../../providers/UserProvider.tsx';
import {
  useGetAnnualPlanOverview,
  useGetBudgetYearSummary,
} from '../../../services/budget/budgetHooks.ts';
import type {
  AnnualPlanCategory,
  BudgetYearSummaryCategory,
  BudgetYearSummaryMonth,
} from '../../../services/budget/budgetServices.ts';
import {
  getCurrentYear,
  getMonthsFullName,
  getMonthsShortName,
} from '../../../utils/dateUtils.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import AnnualMarginsDialog from './AnnualMarginsDialog.tsx';
import {
  CategoryTile,
  figureSx,
  LeftBudgetSection,
  PaceChip,
  PlanDetails,
  paceColor,
  paceRank,
  StatusPill,
  sectionTitleSx,
  structuredTooltipSlotProps,
  type TooltipContent,
  TooltipLines,
  tooltipText,
  useRemainingText,
  YearTable,
  yearBoardSx,
  yearCardSx,
} from './AnnualPlanBlocks.tsx';
import SurplusRoutesDialog from './SurplusRoutesDialog.tsx';

/** Spending within this share of the plan (or 1 currency unit) counts as "on plan". */
const ON_PLAN_TOLERANCE = 0.02;
/** Spending above this share of the plan counts as "way over". */
const WAY_OVER_RATIO = 1.25;

const LEFT_BUDGET_ANCHOR = 'year-left-budget';

type SpendStatus = 'none' | 'under' | 'onPlan' | 'over' | 'wayOver';

const roundCents = (value: number) => Math.round(value * 100) / 100;

export const getSpendStatus = (
  planned: number,
  actual: number,
): SpendStatus => {
  if (planned <= 0 && actual <= 0) return 'none';
  if (planned <= 0) return 'wayOver';
  const difference = actual - planned;
  if (Math.abs(difference) <= Math.max(1, planned * ON_PLAN_TOLERANCE)) {
    return 'onPlan';
  }
  if (difference < 0) return 'under';
  return actual > planned * WAY_OVER_RATIO ? 'wayOver' : 'over';
};

const statusColor = (theme: Theme, status: SpendStatus) => {
  switch (status) {
    case 'under':
      return theme.palette.success.main;
    case 'onPlan':
      return theme.palette.info.main;
    case 'over':
      return theme.palette.warning.main;
    case 'wayOver':
      return theme.palette.error.main;
    default:
      return theme.palette.text.disabled;
  }
};

const normalizeText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Share of the year-to-date plan already spent; spending without a plan sorts first. */
const spentRatio = (category: BudgetYearSummaryCategory) => {
  if (category.planned_ytd > 0) {
    return category.actual_ytd / category.planned_ytd;
  }
  return category.actual_ytd > 0 ? Number.POSITIVE_INFINITY : 0;
};

const sortCategories = (categories: BudgetYearSummaryCategory[]) =>
  [...categories].sort((left, right) => {
    const excludedOrder =
      Number(left.exclude_from_budgets) - Number(right.exclude_from_budgets);
    if (excludedOrder !== 0) return excludedOrder;
    const ratioOrder = spentRatio(right) - spentRatio(left);
    if (ratioOrder !== 0 && !Number.isNaN(ratioOrder)) return ratioOrder;
    return left.name.localeCompare(right.name);
  });

const useFavoriteCategories = () => {
  const { userSessionData } = useUserData();
  const userId = userSessionData?.user_id?.toString() ?? 'anonymous';
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    localStore.getFavoriteCategoryIds(userId),
  );

  const toggleFavorite = (categoryId: bigint) => {
    const id = categoryId.toString();
    setFavoriteIds((current) => {
      const next = current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id];
      localStore.setFavoriteCategoryIds(userId, next);
      return next;
    });
  };

  return { favoriteIds, toggleFavorite };
};

/** The full sentence behind a spending pill. */
const useStatusText = () => {
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  return (planned: number, actual: number) => {
    const status = getSpendStatus(planned, actual);
    const difference = roundCents(actual - planned);
    switch (status) {
      case 'none':
        return t('budgetYear.status.none');
      case 'onPlan':
        return t('budgetYear.status.onPlan');
      case 'under':
        return t('budgetYear.status.under', {
          amount: formatNumberAsCurrency.invoke(-difference),
        });
      default:
        return planned > 0
          ? t('budgetYear.status.over', {
              amount: formatNumberAsCurrency.invoke(difference),
              percentage: Math.round((difference / planned) * 100),
            })
          : t('budgetYear.status.overWithoutPlan', {
              amount: formatNumberAsCurrency.invoke(difference),
            });
    }
  };
};

/** Short spending label: Under, On plan, +38% or No plan. */
const SpendPill = ({
  planned,
  actual,
}: {
  planned: number;
  actual: number;
}) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const statusText = useStatusText();
  const status = getSpendStatus(planned, actual);
  if (status === 'none') return null;
  let label = t('budgetYear.chip.noPlan');
  if (status === 'under') label = t('budgetYear.chip.under');
  else if (status === 'onPlan') label = t('budgetYear.chip.onPlan');
  else if (planned > 0) {
    label = t('budgetYear.chip.over', {
      percentage: Math.round(((actual - planned) / planned) * 100),
    });
  }
  return (
    <StatusPill
      label={label}
      color={statusColor(theme, status)}
      tooltip={statusText(planned, actual)}
    />
  );
};

type BoardCardProps = {
  label: string;
  value: string;
  caption: string;
  color: string;
  icon?: ReactNode;
  valueColor?: string;
  hint?: string;
  action?: string;
  onClick?: () => void;
};

/** One card of the summary board, same recipe as the budget details board. */
const BoardCard = ({
  label,
  value,
  caption,
  color,
  icon,
  valueColor,
  hint,
  action,
  onClick,
}: BoardCardProps) => {
  const theme = useTheme();
  const content = (
    <>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        gap={1}
        width="100%"
      >
        <Stack direction="row" alignItems="center" gap={1} minWidth={0}>
          <Box
            sx={{
              width: 30,
              height: 30,
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
              borderRadius: 1,
              color,
              bgcolor: alpha(color, 0.14),
            }}
          >
            {icon ?? (
              <Box
                sx={{ width: 10, height: 10, borderRadius: 5, bgcolor: color }}
              />
            )}
          </Box>
          <Typography sx={{ fontSize: 13, fontWeight: 600 }} noWrap>
            {label}
          </Typography>
          {hint && (
            <Tooltip title={hint} placement="top">
              <InfoOutlined
                tabIndex={0}
                aria-label={hint}
                sx={{ fontSize: 15, color: 'text.secondary' }}
              />
            </Tooltip>
          )}
        </Stack>
        {action && (
          <Box
            component="span"
            sx={{
              fontSize: 11,
              px: 1,
              py: 0.5,
              borderRadius: 1,
              color: 'primary.main',
              bgcolor: alpha(theme.palette.primary.main, 0.1),
              whiteSpace: 'nowrap',
            }}
          >
            {action}
          </Box>
        )}
      </Stack>
      <Typography
        sx={{
          ...figureSx,
          mt: 2,
          fontSize: { xs: 28, xl: 34 },
          color: valueColor ?? 'text.primary',
          overflowWrap: 'anywhere',
        }}
      >
        {value}
      </Typography>
      <Typography sx={{ mt: 0.75, fontSize: 12, color: 'text.secondary' }}>
        {caption}
      </Typography>
    </>
  );
  const sx = { ...yearBoardSx(theme), p: { xs: 2, xl: 2.5 } };
  if (!onClick) return <Box sx={sx}>{content}</Box>;
  return (
    <ButtonBase
      onClick={onClick}
      sx={{
        ...sx,
        display: 'block',
        textAlign: 'left',
        width: '100%',
        transition: 'border-color 180ms',
        '&:hover, &.Mui-focusVisible': { borderColor: 'primary.main' },
      }}
    >
      {content}
    </ButtonBase>
  );
};

type ProgressBarProps = {
  planned: number;
  actual: number;
  label: string;
};

const ProgressBar = ({ planned, actual, label }: ProgressBarProps) => {
  const theme = useTheme();
  const status = getSpendStatus(planned, actual);
  const barMax = Math.max(planned, actual, 0.01);
  return (
    <Box
      role="img"
      aria-label={label}
      sx={{
        position: 'relative',
        height: 10,
        borderRadius: 5,
        backgroundColor: alpha(theme.palette.text.primary, 0.13),
      }}
    >
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          width: `${(actual / barMax) * 100}%`,
          borderRadius: 5,
          backgroundColor: statusColor(theme, status),
        }}
      />
      {planned > 0 && actual > planned && (
        <Box
          sx={{
            position: 'absolute',
            top: -4,
            bottom: -4,
            left: `calc(${(planned / barMax) * 100}% - 1px)`,
            width: 2,
            borderRadius: 1,
            backgroundColor: theme.palette.text.primary,
          }}
        />
      )}
    </Box>
  );
};

const useMonthTooltip = () => {
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  return (month: BudgetYearSummaryMonth): TooltipContent => ({
    title: getMonthsFullName(month.month),
    rows: [
      ...(month.has_budget
        ? [
            {
              label: t('budgetYear.tooltip.budget'),
              value: formatNumberAsCurrency.invoke(month.planned),
            },
          ]
        : []),
      {
        label: t('budgetYear.tooltip.spent'),
        value: formatNumberAsCurrency.invoke(month.actual),
      },
    ],
    note: month.has_budget ? undefined : t('budgetYear.tooltip.noBudgetNote'),
  });
};

type MonthsProps = {
  months: BudgetYearSummaryMonth[];
  lastMonthToDate: number;
};

/** Twelve thin cells, one per month, colored by how that month went. */
const MonthStrip = ({ months, lastMonthToDate }: MonthsProps) => {
  const theme = useTheme();
  const monthTooltip = useMonthTooltip();

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
        gap: 0.5,
      }}
    >
      {months.map((month) => {
        const isFuture = month.month > lastMonthToDate;
        let background = alpha(theme.palette.text.primary, 0.1);
        let border = 'transparent';
        if (!month.has_budget) {
          border = theme.palette.divider;
          background = 'transparent';
        } else if (!isFuture) {
          const status = getSpendStatus(month.planned, month.actual);
          background =
            status === 'none'
              ? alpha(theme.palette.text.primary, 0.16)
              : statusColor(theme, status);
        }
        const tooltip = monthTooltip(month);
        return (
          <Tooltip
            key={month.month}
            title={<TooltipLines content={tooltip} />}
            slotProps={structuredTooltipSlotProps}
            placement="top"
          >
            <Box
              aria-label={tooltipText(tooltip)}
              sx={{
                height: 8,
                boxSizing: 'border-box',
                borderRadius: '4px',
                border: '1px dashed',
                borderColor: border,
                backgroundColor: background,
              }}
            />
          </Tooltip>
        );
      })}
    </Box>
  );
};

/** Larger chart: per month, the plan as an outline and the spending as a filled bar. */
const MonthBars = ({ months, lastMonthToDate }: MonthsProps) => {
  const theme = useTheme();
  const monthTooltip = useMonthTooltip();
  const chartHeight = 96;
  const maxValue = Math.max(
    ...months.map((month) => Math.max(month.planned, month.actual)),
    0.01,
  );

  return (
    <Stack direction="row" gap={0.75} alignItems="flex-end">
      {months.map((month) => {
        const isFuture = month.month > lastMonthToDate;
        const status = getSpendStatus(month.planned, month.actual);
        const plannedHeight = (month.planned / maxValue) * chartHeight;
        const actualHeight = (month.actual / maxValue) * chartHeight;
        const tooltip = monthTooltip(month);
        return (
          <Tooltip
            key={month.month}
            title={<TooltipLines content={tooltip} />}
            slotProps={structuredTooltipSlotProps}
            placement="top"
          >
            <Stack
              aria-label={tooltipText(tooltip)}
              alignItems="center"
              gap={0.5}
              sx={{ flex: 1, minWidth: 0 }}
            >
              <Box
                sx={{
                  position: 'relative',
                  width: '100%',
                  maxWidth: 28,
                  height: chartHeight,
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                }}
              >
                {month.has_budget && month.planned > 0 && (
                  <Box
                    sx={{
                      position: 'absolute',
                      bottom: 0,
                      left: 0,
                      right: 0,
                      height: plannedHeight,
                      border: '1px dashed',
                      borderColor: alpha(theme.palette.text.primary, 0.45),
                      borderRadius: '3px 3px 0 0',
                    }}
                  />
                )}
                {month.actual > 0 && (
                  <Box
                    sx={{
                      position: 'absolute',
                      bottom: 0,
                      left: '20%',
                      right: '20%',
                      height: Math.max(actualHeight, 2),
                      borderRadius: '3px 3px 0 0',
                      backgroundColor: month.has_budget
                        ? statusColor(theme, status)
                        : theme.palette.text.disabled,
                      opacity: isFuture ? 0.4 : 1,
                    }}
                  />
                )}
              </Box>
              <Typography
                sx={{
                  fontSize: 11,
                  lineHeight: 1,
                  color:
                    month.month === lastMonthToDate
                      ? 'text.primary'
                      : 'text.secondary',
                  fontWeight: month.month === lastMonthToDate ? 700 : 400,
                }}
              >
                {getMonthsShortName(month.month).charAt(0)}
              </Typography>
            </Stack>
          </Tooltip>
        );
      })}
    </Stack>
  );
};

type FavoriteButtonProps = {
  isFavorite: boolean;
  onToggle: () => void;
  /** Rows show the star only on hover; cards always show it. */
  revealOnHover?: boolean;
};

const FavoriteButton = ({
  isFavorite,
  onToggle,
  revealOnHover,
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
        sx={{
          color: isFavorite ? 'warning.main' : 'text.secondary',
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

type CategoryProps = {
  category: BudgetYearSummaryCategory;
  lastMonthToDate: number;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  plan?: AnnualPlanCategory;
  currentMonth: number;
  categoryNames: Map<string, string>;
};

/** Tint of the category tile: the pace with a yearly margin, otherwise how spending compares with the plan. */
const useTileColor = () => {
  const theme = useTheme();
  return (category: BudgetYearSummaryCategory, plan?: AnnualPlanCategory) => {
    if (plan) return paceColor(theme, plan.pace);
    return statusColor(
      theme,
      getSpendStatus(category.planned_ytd, category.actual_ytd),
    );
  };
};

const SpendDetails = ({
  category,
  lastMonthToDate,
}: Pick<CategoryProps, 'category' | 'lastMonthToDate'>) => {
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const currentMonth = category.months.find(
    (month) => month.month === lastMonthToDate,
  );

  return (
    <Stack gap={2}>
      <Stack
        direction="row"
        alignItems="flex-end"
        justifyContent="space-between"
        flexWrap="wrap"
        gap={1}
      >
        <Box minWidth={0}>
          <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
            {t('budgetYear.spentThisYear')}
          </Typography>
          <Typography sx={{ ...figureSx, fontSize: { xs: 28, xl: 32 } }}>
            {formatNumberAsCurrency.invoke(category.actual_ytd)}
          </Typography>
        </Box>
        <Typography
          sx={{
            fontSize: 12,
            color: 'text.secondary',
            textAlign: 'right',
            pb: 0.5,
          }}
        >
          {t('budgetYear.ofPlannedSoFar', {
            planned: formatNumberAsCurrency.invoke(category.planned_ytd),
          })}
        </Typography>
      </Stack>
      <ProgressBar
        planned={category.planned_ytd}
        actual={category.actual_ytd}
        label={t('budgetYear.barLabel', {
          spent: formatNumberAsCurrency.invoke(category.actual_ytd),
          planned: formatNumberAsCurrency.invoke(category.planned_ytd),
        })}
      />
      {(currentMonth?.has_budget || category.unbudgeted_actual_ytd > 0) && (
        <Box>
          {currentMonth?.has_budget && (
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
              {t('budgetYear.thisMonth', {
                month: getMonthsFullName(currentMonth.month),
                spent: formatNumberAsCurrency.invoke(currentMonth.actual),
                planned: formatNumberAsCurrency.invoke(currentMonth.planned),
              })}
            </Typography>
          )}
          {category.unbudgeted_actual_ytd > 0 && (
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
              {t('budgetYear.unbudgetedShort', {
                amount: formatNumberAsCurrency.invoke(
                  category.unbudgeted_actual_ytd,
                ),
              })}
            </Typography>
          )}
        </Box>
      )}
      <MonthBars months={category.months} lastMonthToDate={lastMonthToDate} />
    </Stack>
  );
};

const FavoriteCategoryCard = ({
  category,
  lastMonthToDate,
  isFavorite,
  onToggleFavorite,
  plan,
  currentMonth,
  categoryNames,
}: CategoryProps) => {
  const theme = useTheme();
  const tileColor = useTileColor();
  return (
    <Box sx={{ ...yearCardSx(theme), p: 2, overflow: 'hidden' }}>
      <Stack direction="row" alignItems="center" gap={1.5} mb={2}>
        <CategoryTile
          iconKey={category.icon_key}
          colorGradient={category.color_gradient}
          color={tileColor(category, plan)}
        />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            noWrap
            title={category.name}
            sx={{ fontSize: 14, fontWeight: 600 }}
          >
            {category.name}
          </Typography>
          <Box mt={0.5}>
            {plan ? (
              <PaceChip plan={plan} />
            ) : (
              <SpendPill
                planned={category.planned_ytd}
                actual={category.actual_ytd}
              />
            )}
          </Box>
        </Box>
        <FavoriteButton isFavorite={isFavorite} onToggle={onToggleFavorite} />
      </Stack>
      {plan ? (
        <PlanDetails
          plan={plan}
          currentMonth={currentMonth}
          categoryNames={categoryNames}
          padding={2}
        />
      ) : (
        <SpendDetails category={category} lastMonthToDate={lastMonthToDate} />
      )}
    </Box>
  );
};

/** Shell of a list row: a card that expands to the same details as a favorite card. */
const CategoryRowCard = ({
  category,
  plan,
  isFavorite,
  onToggleFavorite,
  lastMonthToDate,
  currentMonth,
  categoryNames,
  gridSx,
  children,
}: CategoryProps & { gridSx: object; children: ReactNode }) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const detailsId = `category-details-${category.category_id.toString()}`;
  const toggleLabel = expanded
    ? t('budgetYear.hideDetails')
    : t('budgetYear.showDetails');

  return (
    <Box
      sx={{
        ...yearCardSx(theme),
        overflow: 'hidden',
        borderColor: expanded
          ? 'primary.main'
          : alpha(theme.palette.text.primary, 0.08),
        transition: 'border-color 180ms',
        '&:hover .favorite-toggle': { opacity: 1 },
      }}
    >
      <Box
        onClick={() => setExpanded((value) => !value)}
        sx={{
          display: 'grid',
          alignItems: 'center',
          columnGap: 2,
          rowGap: 1.5,
          px: 2,
          py: 1.5,
          cursor: 'pointer',
          ...gridSx,
        }}
      >
        {children}
        <Box sx={{ gridArea: 'fav' }}>
          <FavoriteButton
            isFavorite={isFavorite}
            onToggle={onToggleFavorite}
            revealOnHover
          />
        </Box>
        <Box sx={{ gridArea: 'exp' }}>
          <Tooltip title={toggleLabel}>
            <IconButton
              size="small"
              aria-label={`${category.name}: ${toggleLabel}`}
              aria-expanded={expanded}
              aria-controls={detailsId}
              onClick={(event) => {
                event.stopPropagation();
                setExpanded((value) => !value);
              }}
              sx={{ color: 'text.secondary' }}
            >
              <ExpandMore
                sx={{
                  transform: expanded ? 'rotate(180deg)' : 'none',
                  transition: 'transform 180ms',
                }}
              />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>
      <Collapse in={expanded} unmountOnExit>
        <Box id={detailsId} sx={{ px: 2, pt: 0.5, pb: 2 }}>
          {plan ? (
            <PlanDetails
              plan={plan}
              currentMonth={currentMonth}
              categoryNames={categoryNames}
              padding={2}
            />
          ) : (
            <SpendDetails
              category={category}
              lastMonthToDate={lastMonthToDate}
            />
          )}
        </Box>
      </Collapse>
    </Box>
  );
};

const RowName = ({
  category,
  plan,
  pill,
  note,
}: {
  category: BudgetYearSummaryCategory;
  plan?: AnnualPlanCategory;
  pill?: ReactNode;
  note?: string;
}) => {
  const tileColor = useTileColor();
  return (
    <Stack
      direction="row"
      alignItems="center"
      gap={1.5}
      sx={{ gridArea: 'name', minWidth: 0 }}
    >
      <CategoryTile
        iconKey={category.icon_key}
        colorGradient={category.color_gradient}
        color={tileColor(category, plan)}
      />
      <Box minWidth={0}>
        <Typography
          noWrap
          title={category.name}
          sx={{ fontSize: 14, fontWeight: 600 }}
        >
          {category.name}
        </Typography>
        {pill && <Box mt={0.5}>{pill}</Box>}
        {note && (
          <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.25 }}>
            {note}
          </Typography>
        )}
      </Box>
    </Stack>
  );
};

const RowFigure = ({
  label,
  children,
  area,
}: {
  label: string;
  children: ReactNode;
  area: string;
}) => (
  <Box
    sx={{
      gridArea: area,
      minWidth: 0,
      borderLeft: { md: '1px solid' },
      borderColor: { md: 'divider' },
      pl: { md: 2 },
    }}
  >
    <Typography sx={{ fontSize: 11, color: 'text.secondary', mb: 0.5 }}>
      {label}
    </Typography>
    {children}
  </Box>
);

/** List row of a category with a yearly margin: pace and what is left until December. */
const PlannedCategoryRow = (
  props: CategoryProps & { plan: AnnualPlanCategory },
) => {
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const remainingText = useRemainingText();
  const { plan, currentMonth, category } = props;
  const { remaining, monthsLeft } = remainingText(plan, currentMonth);

  return (
    <CategoryRowCard
      {...props}
      gridSx={{
        gridTemplateColumns: 'minmax(0, 1fr) auto auto auto',
        gridTemplateAreas: '"name amount fav exp"',
      }}
    >
      <RowName
        category={category}
        plan={plan}
        pill={<PaceChip plan={plan} />}
      />
      <RowFigure
        area="amount"
        label={
          monthsLeft > 0
            ? t('budgetYear.plan.untilDecember')
            : t('budgetYear.plan.yearEnd')
        }
      >
        <Typography
          sx={{
            fontSize: 14,
            fontWeight: 700,
            whiteSpace: 'nowrap',
            fontVariantNumeric: 'tabular-nums',
            color: remaining < 0 ? 'error.main' : 'text.primary',
          }}
        >
          {formatNumberAsCurrency.invoke(remaining)}
        </Typography>
      </RowFigure>
    </CategoryRowCard>
  );
};

/** List row of a category without a yearly margin: spent against planned, month by month. */
const SpendCategoryRow = (props: CategoryProps) => {
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const { category, lastMonthToDate } = props;
  const isExcluded = Number(category.exclude_from_budgets) === 1;

  return (
    <Box sx={{ opacity: isExcluded ? 0.6 : 1 }}>
      <CategoryRowCard
        {...props}
        gridSx={{
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr) auto auto auto',
            md: 'minmax(180px, 1.1fr) 150px minmax(160px, 1.4fr) 96px auto auto',
          },
          gridTemplateAreas: {
            xs: '"name pill fav exp" "amount amount amount amount" "strip strip strip strip"',
            md: '"name amount strip pill fav exp"',
          },
        }}
      >
        <RowName
          category={category}
          note={isExcluded ? t('budgetYear.excludedFromTotals') : undefined}
        />
        <RowFigure area="amount" label={t('budgetYear.row.spentOfPlanned')}>
          <Typography
            sx={{
              fontSize: 13,
              whiteSpace: 'nowrap',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <b>{formatNumberAsCurrency.invoke(category.actual_ytd)}</b>
            <Box component="span" color="text.secondary">
              {' / '}
              {formatNumberAsCurrency.invoke(category.planned_ytd)}
            </Box>
          </Typography>
        </RowFigure>
        <Box sx={{ gridArea: 'strip', minWidth: 0 }}>
          <Typography sx={{ fontSize: 11, color: 'text.secondary', mb: 0.75 }}>
            {t('budgetYear.row.byMonth')}
          </Typography>
          <MonthStrip
            months={category.months}
            lastMonthToDate={lastMonthToDate}
          />
        </Box>
        <Box sx={{ gridArea: 'pill', textAlign: 'right' }}>
          <SpendPill
            planned={category.planned_ytd}
            actual={category.actual_ytd}
          />
        </Box>
      </CategoryRowCard>
    </Box>
  );
};

const Legend = () => {
  const theme = useTheme();
  const { t } = useTranslation();
  const items: Array<{ status: SpendStatus; label: string }> = [
    { status: 'under', label: t('budgetYear.legendUnder') },
    { status: 'onPlan', label: t('budgetYear.legendOnPlan') },
    { status: 'over', label: t('budgetYear.legendOver') },
    {
      status: 'wayOver',
      label: t('budgetYear.legendWayOver', {
        percentage: Math.round((WAY_OVER_RATIO - 1) * 100),
      }),
    },
  ];
  return (
    <Stack gap={0.5} sx={{ py: 0.5 }}>
      {items.map((item) => (
        <Stack key={item.status} direction="row" alignItems="center" gap={1}>
          <Box
            sx={{
              width: 10,
              height: 10,
              borderRadius: 0.5,
              backgroundColor: statusColor(theme, item.status),
            }}
          />
          <Typography variant="caption">{item.label}</Typography>
        </Stack>
      ))}
      <Stack direction="row" alignItems="center" gap={1}>
        <Box
          sx={{
            width: 10,
            height: 10,
            borderRadius: 0.5,
            border: '1px dashed',
            borderColor: 'text.secondary',
          }}
        />
        <Typography variant="caption">
          {t('budgetYear.legendNoBudget')}
        </Typography>
      </Stack>
    </Stack>
  );
};

const SectionTitle = ({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) => (
  <Stack
    direction="row"
    alignItems="center"
    justifyContent="space-between"
    gap={1}
    sx={{ minHeight: 36, px: 0.25 }}
  >
    <Typography component="h2" sx={sectionTitleSx}>
      {children}
    </Typography>
    {action}
  </Stack>
);

const BudgetYearSummary = () => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const [searchParams] = useSearchParams();
  const [year, setYear] = useState(() => {
    const requested = Number(searchParams.get('year'));
    return Number.isInteger(requested) && requested > 1900
      ? requested
      : getCurrentYear();
  });
  const [query, setQuery] = useState('');
  const { favoriteIds, toggleFavorite } = useFavoriteCategories();
  const summaryRequest = useGetBudgetYearSummary(year);
  const summary = summaryRequest.data;
  const overviewRequest = useGetAnnualPlanOverview(year);
  const overview = overviewRequest.data?.enabled
    ? overviewRequest.data
    : undefined;
  const [isMarginsDialogOpen, setMarginsDialogOpen] = useState(false);
  const [isRoutesDialogOpen, setRoutesDialogOpen] = useState(false);
  const [isAboutOpen, setAboutOpen] = useState(false);
  const [view, setView] = useState<'cards' | 'table'>('cards');

  const planById = useMemo(
    () =>
      new Map(
        (overview?.categories ?? []).map((plan) => [
          plan.category_id.toString(),
          plan,
        ]),
      ),
    [overview],
  );

  const categoryNames = useMemo(
    () =>
      new Map([
        ...[
          ...(summary?.categories ?? []),
          ...(overview?.categories ?? []),
        ].map(
          (category) =>
            [category.category_id.toString(), category.name] as const,
        ),
      ]),
    [summary, overview],
  );

  const yearBudgets = useMemo(
    () =>
      new Map(
        (summary?.categories ?? []).map((category) => [
          category.category_id.toString(),
          category.planned_year,
        ]),
      ),
    [summary],
  );

  const { favorites, plannedOthers, others } = useMemo(() => {
    const normalizedQuery = normalizeText(query.trim());
    const summaryCategories = summary?.categories ?? [];
    const listedIds = new Set(
      summaryCategories.map((category) => category.category_id.toString()),
    );
    // Categories with a yearly margin but nothing planned or spent yet still get a row.
    const planOnlyCategories: BudgetYearSummaryCategory[] = [
      ...planById.values(),
    ]
      .filter((plan) => !listedIds.has(plan.category_id.toString()))
      .map((plan) => ({
        category_id: plan.category_id,
        name: plan.name,
        type: plan.type,
        color_gradient: plan.color_gradient,
        icon_key: plan.icon_key,
        exclude_from_budgets: plan.exclude_from_budgets,
        months: plan.months.map((month) => ({
          month: month.month,
          has_budget: month.has_budget,
          planned: month.has_budget ? month.planned : 0,
          actual: month.actual,
        })),
        planned_ytd: 0,
        actual_ytd: 0,
        unbudgeted_actual_ytd: 0,
        planned_year: 0,
      }));
    const visible = sortCategories([
      ...summaryCategories,
      ...planOnlyCategories,
    ])
      .filter(
        (category) =>
          !normalizedQuery ||
          normalizeText(category.name).includes(normalizedQuery),
      )
      .sort(
        (left, right) =>
          paceRank(planById.get(left.category_id.toString())?.pace) -
          paceRank(planById.get(right.category_id.toString())?.pace),
      );
    const others = visible.filter(
      (category) => !favoriteIds.includes(category.category_id.toString()),
    );
    return {
      favorites: visible.filter((category) =>
        favoriteIds.includes(category.category_id.toString()),
      ),
      plannedOthers: others.filter((category) =>
        planById.has(category.category_id.toString()),
      ),
      others: others.filter(
        (category) => !planById.has(category.category_id.toString()),
      ),
    };
  }, [summary, query, favoriteIds, planById]);

  const totals = summary?.totals;
  const lastMonthToDate = summary?.last_month_to_date ?? 0;
  const totalsStatus = totals
    ? getSpendStatus(totals.planned_ytd, totals.actual_ytd)
    : 'none';
  const difference = totals
    ? roundCents(totals.planned_ytd - totals.actual_ytd)
    : 0;
  const plannedRestOfYear = totals
    ? roundCents(totals.planned_year - totals.planned_ytd)
    : 0;
  const hasCategories =
    (summary?.categories.length ?? 0) > 0 || planById.size > 0;
  const hasMatches =
    favorites.length + plannedOthers.length + others.length > 0;
  const showTable = Boolean(overview) && view === 'table';
  const tablePlans = [...favorites, ...plannedOthers]
    .map((category) => planById.get(category.category_id.toString()))
    .filter((plan) => plan !== undefined);
  // In the table view, favorites without a yearly margin join the list below it.
  const listedOthers = showTable
    ? [
        ...favorites.filter(
          (category) => !planById.has(category.category_id.toString()),
        ),
        ...others,
      ]
    : others;
  const plans = overview?.categories ?? [];
  const onPaceCount = plans.filter((plan) => plan.pace === 'green').length;
  const attentionCount = plans.filter(
    (plan) => plan.pace === 'amber' || plan.pace === 'red',
  ).length;
  const withoutMarginCount = (summary?.categories ?? []).filter(
    (category) =>
      !planById.has(category.category_id.toString()) &&
      Number(category.exclude_from_budgets) !== 1,
  ).length;
  const hasLeftBudget = Boolean(overview && overview.left_budget.months.length);
  const showLeftBudget = hasLeftBudget && !query;
  const showPlanned = !showTable && plannedOthers.length > 0;
  const showFavoritesHint =
    !showTable && hasCategories && favoriteIds.length === 0 && !query;

  const scrollToLeftBudget = () => {
    setQuery('');
    requestAnimationFrame(() =>
      document
        .getElementById(LEFT_BUDGET_ANCHOR)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  };

  const categoryProps = (category: BudgetYearSummaryCategory) => ({
    category,
    lastMonthToDate,
    isFavorite: favoriteIds.includes(category.category_id.toString()),
    onToggleFavorite: () => toggleFavorite(category.category_id),
    plan: planById.get(category.category_id.toString()),
    categoryNames,
    currentMonth: overview?.current_month ?? 0,
  });

  const favoritesHint = (
    <Typography sx={{ fontSize: 12, color: 'text.secondary', px: 0.25 }}>
      {t('budgetYear.favoritesHint')}
    </Typography>
  );

  return (
    <Paper
      elevation={0}
      sx={{ p: { xs: 1.5, sm: 2.5 }, m: { xs: 1, sm: 1.5 } }}
    >
      <Stack gap={2.5}>
        <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1.5}>
          <Typography
            component="h1"
            variant="h6"
            fontWeight="bold"
            sx={{ flex: '1 1 200px' }}
          >
            {t('budgetYear.title')}
          </Typography>
          <Stack
            direction="row"
            alignItems="center"
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 1,
              p: 0.25,
            }}
          >
            <IconButton
              size="small"
              aria-label={t('budgetYear.previousYear')}
              onClick={() => setYear((current) => current - 1)}
            >
              <ChevronLeft />
            </IconButton>
            <Typography
              sx={{
                minWidth: 52,
                textAlign: 'center',
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {year}
            </Typography>
            <IconButton
              size="small"
              aria-label={t('budgetYear.nextYear')}
              onClick={() => setYear((current) => current + 1)}
            >
              <ChevronRight />
            </IconButton>
          </Stack>
          {overview && overview.categories.length > 0 && (
            <ToggleButtonGroup
              size="small"
              exclusive
              value={view}
              onChange={(_, value) => value && setView(value)}
              aria-label={t('budgetYear.plan.table.viewLabel')}
            >
              <ToggleButton value="cards">
                {t('budgetYear.plan.table.cardsView')}
              </ToggleButton>
              <ToggleButton value="table">
                {t('budgetYear.plan.table.tableView')}
              </ToggleButton>
            </ToggleButtonGroup>
          )}
          {overview && (
            <>
              <Button
                variant="outlined"
                startIcon={<Tune />}
                onClick={() => setMarginsDialogOpen(true)}
              >
                {t('budgetYear.margins.open')}
              </Button>
              <Button
                variant="outlined"
                startIcon={<CallSplit />}
                onClick={() => setRoutesDialogOpen(true)}
              >
                {t('budgetYear.routes.open')}
              </Button>
            </>
          )}
          <Tooltip title={t('budgetYear.about')}>
            <IconButton
              aria-label={t('budgetYear.about')}
              onClick={() => setAboutOpen(true)}
              sx={{ color: 'text.secondary' }}
            >
              <InfoOutlined />
            </IconButton>
          </Tooltip>
        </Stack>

        {summaryRequest.isError && (
          <Alert
            severity="error"
            action={
              <Button color="inherit" onClick={() => summaryRequest.refetch()}>
                {t('budgetMatrix.retry')}
              </Button>
            }
          >
            {t('budgetYear.loadFailed')}
          </Alert>
        )}

        {!summary && summaryRequest.isLoading && (
          <Stack gap={1.5}>
            <Skeleton variant="rounded" height={140} />
            <Skeleton variant="rounded" height={72} />
            <Skeleton variant="rounded" height={72} />
          </Stack>
        )}

        {summary && totals && (
          <>
            {lastMonthToDate === 0 && (
              <Alert severity="info">{t('budgetYear.nothingToDate')}</Alert>
            )}
            {overview && overview.categories.length === 0 && (
              <Alert
                severity="info"
                action={
                  <Button
                    color="inherit"
                    onClick={() => setMarginsDialogOpen(true)}
                  >
                    {t('budgetYear.margins.open')}
                  </Button>
                }
              >
                {t('budgetYear.plan.noPlannedCategories')}
              </Alert>
            )}

            {overview ? (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: 'minmax(0, 1fr)',
                    sm: 'repeat(2, minmax(0, 1fr))',
                    lg: '1.3fr 1fr 1fr 1fr',
                  },
                  gap: 1.5,
                }}
              >
                <BoardCard
                  label={t('budgetYear.board.leftBudget')}
                  value={formatNumberAsCurrency.invoke(
                    overview.left_budget.total,
                  )}
                  valueColor={
                    overview.left_budget.total < 0 ? 'error.main' : undefined
                  }
                  caption={t('budgetYear.board.leftBudgetCaption')}
                  color={
                    overview.left_budget.total < 0
                      ? theme.palette.error.main
                      : theme.palette.success.main
                  }
                  icon={<TrendingDown sx={{ fontSize: 20 }} />}
                  action={
                    hasLeftBudget
                      ? t('budgetYear.board.monthByMonth')
                      : undefined
                  }
                  onClick={hasLeftBudget ? scrollToLeftBudget : undefined}
                />
                <BoardCard
                  label={t('budgetYear.board.onPace')}
                  value={String(onPaceCount)}
                  caption={t('budgetYear.board.onPaceCaption')}
                  color={theme.palette.success.main}
                />
                <BoardCard
                  label={t('budgetYear.board.attention')}
                  value={String(attentionCount)}
                  caption={t('budgetYear.board.attentionCaption')}
                  color={
                    attentionCount > 0
                      ? theme.palette.error.main
                      : theme.palette.text.secondary
                  }
                />
                <BoardCard
                  label={t('budgetYear.board.withoutMargin')}
                  value={String(withoutMarginCount)}
                  caption={t('budgetYear.board.withoutMarginCaption')}
                  color={theme.palette.text.secondary}
                />
              </Box>
            ) : (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: 1.5,
                }}
              >
                <BoardCard
                  label={t('budgetYear.plannedToDate')}
                  value={formatNumberAsCurrency.invoke(totals.planned_ytd)}
                  caption={t('budgetYear.board.sinceJanuary')}
                  hint={t('budgetYear.plannedToDateHint')}
                  color={theme.palette.info.main}
                />
                <BoardCard
                  label={t('budgetYear.spentToDate')}
                  value={formatNumberAsCurrency.invoke(totals.actual_ytd)}
                  caption={t('budgetYear.board.sinceJanuary')}
                  color={statusColor(theme, totalsStatus)}
                />
                <BoardCard
                  label={
                    difference < 0
                      ? t('budgetYear.overPlanTotal')
                      : t('budgetYear.underPlanTotal')
                  }
                  value={formatNumberAsCurrency.invoke(Math.abs(difference))}
                  valueColor={statusColor(theme, totalsStatus)}
                  caption={t('budgetYear.board.sinceJanuary')}
                  color={statusColor(theme, totalsStatus)}
                />
                {lastMonthToDate < 12 && (
                  <BoardCard
                    label={t('budgetYear.plannedRestOfYear')}
                    value={formatNumberAsCurrency.invoke(plannedRestOfYear)}
                    caption={t('budgetYear.board.untilDecember')}
                    hint={t('budgetYear.plannedRestOfYearHint')}
                    color={theme.palette.text.secondary}
                  />
                )}
                {totals.unbudgeted_actual_ytd > 0 && (
                  <BoardCard
                    label={t('budgetYear.unbudgetedSpend')}
                    value={formatNumberAsCurrency.invoke(
                      totals.unbudgeted_actual_ytd,
                    )}
                    caption={t('budgetYear.board.sinceJanuary')}
                    hint={t('budgetYear.unbudgetedSpendHint')}
                    color={theme.palette.warning.main}
                  />
                )}
              </Box>
            )}

            {hasCategories && (
              <TextField
                size="small"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('budgetYear.searchCategories')}
                aria-label={t('budgetYear.searchCategories')}
                sx={{ width: { xs: '100%', sm: 360 } }}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <Search fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                }}
              />
            )}

            {!hasCategories && (
              <Typography color="text.secondary">
                {t('budgetYear.noData', { year: summary.year })}
              </Typography>
            )}
            {hasCategories && !hasMatches && (
              <Typography color="text.secondary">
                {t('budgetYear.noMatches')}
              </Typography>
            )}

            {showTable && tablePlans.length > 0 && (
              <YearTable
                plans={tablePlans}
                currentMonth={overview?.current_month ?? 0}
                categoryNames={categoryNames}
              />
            )}

            {!showTable && favorites.length > 0 && (
              <Stack gap={1}>
                <SectionTitle>{t('budgetYear.favoritesTitle')}</SectionTitle>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: {
                      xs: 'minmax(0, 1fr)',
                      md: 'repeat(2, minmax(0, 1fr))',
                    },
                    gap: 1.5,
                    alignItems: 'start',
                  }}
                >
                  {favorites.map((category) => (
                    <FavoriteCategoryCard
                      key={category.category_id.toString()}
                      {...categoryProps(category)}
                    />
                  ))}
                </Box>
              </Stack>
            )}

            {(showPlanned || showLeftBudget) && (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: 'minmax(0, 1fr)',
                    lg:
                      showPlanned && showLeftBudget
                        ? 'repeat(2, minmax(0, 1fr))'
                        : 'minmax(0, 1fr)',
                  },
                  gap: 1.5,
                  alignItems: 'start',
                }}
              >
                {showPlanned && (
                  <Stack gap={1}>
                    <SectionTitle>
                      {t('budgetYear.plan.otherPlannedTitle')}
                    </SectionTitle>
                    {plannedOthers.map((category) => {
                      const props = categoryProps(category);
                      return props.plan ? (
                        <PlannedCategoryRow
                          key={category.category_id.toString()}
                          {...props}
                          plan={props.plan}
                        />
                      ) : null;
                    })}
                    {showFavoritesHint && favoritesHint}
                  </Stack>
                )}
                {showLeftBudget && overview && (
                  <Stack
                    gap={1}
                    id={LEFT_BUDGET_ANCHOR}
                    sx={{ scrollMarginTop: 80 }}
                  >
                    <SectionTitle>
                      {t('budgetYear.leftBudget.title')}
                    </SectionTitle>
                    <LeftBudgetSection
                      total={overview.left_budget.total}
                      months={overview.left_budget.months}
                      categoryNames={categoryNames}
                    />
                  </Stack>
                )}
              </Box>
            )}

            {listedOthers.length > 0 && (
              <Stack gap={1}>
                <SectionTitle
                  action={
                    <Tooltip title={<Legend />} placement="left">
                      <IconButton
                        size="small"
                        aria-label={t('budgetYear.legendLabel')}
                        sx={{ color: 'text.secondary' }}
                      >
                        <InfoOutlined fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  }
                >
                  {overview
                    ? t('budgetYear.plan.unplannedTitle')
                    : t('budgetYear.categoriesTitle')}
                </SectionTitle>
                {showFavoritesHint && !showPlanned && favoritesHint}
                {listedOthers.map((category) => (
                  <SpendCategoryRow
                    key={category.category_id.toString()}
                    {...categoryProps(category)}
                  />
                ))}
              </Stack>
            )}
          </>
        )}
      </Stack>
      {overview && (
        <AnnualMarginsDialog
          year={year}
          open={isMarginsDialogOpen}
          onClose={() => setMarginsDialogOpen(false)}
          yearBudgets={yearBudgets}
        />
      )}
      {overview && (
        <SurplusRoutesDialog
          year={year}
          open={isRoutesDialogOpen}
          onClose={() => setRoutesDialogOpen(false)}
        />
      )}
      <Dialog
        open={isAboutOpen}
        onClose={() => setAboutOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>{t('budgetYear.title')}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            {overview
              ? t('budgetYear.plan.pageDescription')
              : t('budgetYear.description')}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAboutOpen(false)}>
            {t('common.close')}
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
};

export default BudgetYearSummary;
