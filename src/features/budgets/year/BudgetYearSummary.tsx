import {
  CallSplit,
  ChevronLeft,
  ChevronRight,
  ExpandMore,
  InfoOutlined,
  Search,
  Star,
  StarBorder,
  Tune,
} from '@mui/icons-material';
import {
  Alert,
  alpha,
  Box,
  Button,
  Collapse,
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
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader.tsx';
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
import CategoryIconBadge from '../../../services/category/CategoryIconBadge.tsx';
import {
  getCurrentYear,
  getMonthsFullName,
  getMonthsShortName,
} from '../../../utils/dateUtils.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import AnnualMarginsDialog from './AnnualMarginsDialog.tsx';
import {
  LeftBudgetSection,
  PaceChip,
  PlanDetails,
  PlanSummary,
  paceColor,
  paceRank,
  structuredTooltipSlotProps,
  type TooltipContent,
  TooltipLines,
  tooltipText,
  YearTable,
} from './AnnualPlanBlocks.tsx';
import SurplusRoutesDialog from './SurplusRoutesDialog.tsx';

/** Spending within this share of the plan (or 1 currency unit) counts as "on plan". */
const ON_PLAN_TOLERANCE = 0.02;
/** Spending above this share of the plan counts as "way over". */
const WAY_OVER_RATIO = 1.25;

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

type StatProps = {
  label: string;
  value: string;
  color?: string;
  hint?: string;
};

const Stat = ({ label, value, color, hint }: StatProps) => (
  <Box
    sx={{
      flex: '1 1 160px',
      minWidth: 0,
      px: 2,
      py: 1.5,
      border: '1px solid',
      borderColor: 'divider',
      borderRadius: 1,
    }}
  >
    <Stack direction="row" alignItems="center" gap={0.5}>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      {hint && (
        <Tooltip title={hint} placement="top">
          <InfoOutlined sx={{ fontSize: 14, color: 'text.secondary' }} />
        </Tooltip>
      )}
    </Stack>
    <Typography
      variant="h6"
      fontWeight="bold"
      sx={{ color: color ?? 'text.primary' }}
      noWrap
    >
      {value}
    </Typography>
  </Box>
);

type ProgressBarProps = {
  planned: number;
  actual: number;
  height: number;
  label: string;
};

const ProgressBar = ({ planned, actual, height, label }: ProgressBarProps) => {
  const theme = useTheme();
  const status = getSpendStatus(planned, actual);
  const barMax = Math.max(planned, actual, 0.01);
  return (
    <Box
      role="img"
      aria-label={label}
      sx={{
        position: 'relative',
        height,
        borderRadius: height / 2,
        backgroundColor: alpha(theme.palette.text.primary, 0.08),
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          width: `${(actual / barMax) * 100}%`,
          borderRadius: height / 2,
          backgroundColor: statusColor(theme, status),
        }}
      />
      {planned > 0 && actual > planned && (
        <Box
          sx={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: `calc(${(planned / barMax) * 100}% - 1px)`,
            width: 2,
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

/** Compact strip: one square per month, colored by how that month went. */
const MonthStrip = ({ months, lastMonthToDate }: MonthsProps) => {
  const theme = useTheme();
  const monthTooltip = useMonthTooltip();

  return (
    <Stack direction="row" gap={0.5} sx={{ width: '100%' }}>
      {months.map((month) => {
        const isFuture = month.month > lastMonthToDate;
        let background = alpha(theme.palette.text.primary, 0.06);
        let border = 'transparent';
        if (!month.has_budget) {
          border = theme.palette.divider;
          background = 'transparent';
        } else if (!isFuture) {
          const status = getSpendStatus(month.planned, month.actual);
          background =
            status === 'none'
              ? alpha(theme.palette.text.primary, 0.12)
              : alpha(statusColor(theme, status), 0.65);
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
                flex: 1,
                minWidth: 0,
                height: 18,
                borderRadius: 0.5,
                border: '1px dashed',
                borderColor: border,
                backgroundColor: background,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Typography
                component="span"
                sx={{
                  fontSize: 10,
                  lineHeight: 1,
                  color: 'text.secondary',
                  display: { xs: 'none', sm: 'inline' },
                }}
              >
                {getMonthsShortName(month.month).charAt(0)}
              </Typography>
            </Box>
          </Tooltip>
        );
      })}
    </Stack>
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
};

const FavoriteButton = ({ isFavorite, onToggle }: FavoriteButtonProps) => {
  const { t } = useTranslation();
  const label = isFavorite
    ? t('budgetYear.removeFavorite')
    : t('budgetYear.addFavorite');
  return (
    <Tooltip title={label} placement="top">
      <IconButton
        size="small"
        aria-label={label}
        aria-pressed={isFavorite}
        onClick={onToggle}
        sx={{ color: isFavorite ? 'warning.main' : 'text.secondary' }}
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

const FavoriteCategoryCard = ({
  category,
  lastMonthToDate,
  isFavorite,
  onToggleFavorite,
  plan,
  currentMonth: planCurrentMonth,
  categoryNames,
}: CategoryProps) => {
  const theme = useTheme();
  const status = getSpendStatus(category.planned_ytd, category.actual_ytd);

  return (
    <Box
      sx={{
        p: 2,
        border: '1px solid',
        borderColor: 'divider',
        borderLeft: '4px solid',
        borderLeftColor: plan
          ? paceColor(theme, plan.pace)
          : statusColor(theme, status),
        borderRadius: 1,
        minWidth: 0,
      }}
    >
      <Stack direction="row" alignItems="center" gap={1} mb={1.5}>
        <CategoryIconBadge
          iconKey={category.icon_key}
          colorGradient={category.color_gradient}
        />
        <Typography
          variant="subtitle1"
          fontWeight={700}
          noWrap
          title={category.name}
          sx={{ flex: 1, minWidth: 0 }}
        >
          {category.name}
        </Typography>
        {plan && <PaceChip pace={plan.pace} />}
        <FavoriteButton isFavorite={isFavorite} onToggle={onToggleFavorite} />
      </Stack>

      {plan ? (
        <PlanDetails
          plan={plan}
          currentMonth={planCurrentMonth}
          categoryNames={categoryNames}
        />
      ) : (
        <FavoriteSpendDetails
          category={category}
          lastMonthToDate={lastMonthToDate}
        />
      )}
    </Box>
  );
};

const FavoriteSpendDetails = ({
  category,
  lastMonthToDate,
}: Pick<CategoryProps, 'category' | 'lastMonthToDate'>) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const statusText = useStatusText();
  const status = getSpendStatus(category.planned_ytd, category.actual_ytd);
  const currentMonth = category.months.find(
    (month) => month.month === lastMonthToDate,
  );

  return (
    <>
      <Typography
        variant="h6"
        fontWeight={700}
        sx={{ color: statusColor(theme, status), lineHeight: 1.3 }}
      >
        {statusText(category.planned_ytd, category.actual_ytd)}
      </Typography>
      <Typography variant="body2" color="text.secondary" mb={1}>
        {t('budgetYear.spentOfPlanned', {
          spent: formatNumberAsCurrency.invoke(category.actual_ytd),
          planned: formatNumberAsCurrency.invoke(category.planned_ytd),
        })}
      </Typography>
      <ProgressBar
        planned={category.planned_ytd}
        actual={category.actual_ytd}
        height={14}
        label={t('budgetYear.barLabel', {
          spent: formatNumberAsCurrency.invoke(category.actual_ytd),
          planned: formatNumberAsCurrency.invoke(category.planned_ytd),
        })}
      />

      {currentMonth?.has_budget && (
        <Typography variant="body2" mt={1.5}>
          {t('budgetYear.thisMonth', {
            month: getMonthsFullName(currentMonth.month),
            spent: formatNumberAsCurrency.invoke(currentMonth.actual),
            planned: formatNumberAsCurrency.invoke(currentMonth.planned),
          })}
        </Typography>
      )}
      {category.unbudgeted_actual_ytd > 0 && (
        <Typography variant="caption" color="text.secondary" display="block">
          {t('budgetYear.unbudgetedShort', {
            amount: formatNumberAsCurrency.invoke(
              category.unbudgeted_actual_ytd,
            ),
          })}
        </Typography>
      )}

      <Box mt={2}>
        <MonthBars months={category.months} lastMonthToDate={lastMonthToDate} />
      </Box>
    </>
  );
};

/** Compact row; expanding it shows the same details as a favorite card. */
const CategoryRow = (props: CategoryProps) => {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const { category, plan, currentMonth, lastMonthToDate, categoryNames } =
    props;
  const detailsId = `category-details-${category.category_id.toString()}`;

  return (
    <Box sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
      <Stack direction="row" alignItems="center" gap={0.5}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <CategoryRowContent {...props} />
        </Box>
        <Tooltip
          title={
            expanded ? t('budgetYear.hideDetails') : t('budgetYear.showDetails')
          }
        >
          <IconButton
            size="small"
            aria-label={`${category.name}: ${
              expanded
                ? t('budgetYear.hideDetails')
                : t('budgetYear.showDetails')
            }`}
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => setExpanded((value) => !value)}
          >
            <ExpandMore
              sx={{
                transform: expanded ? 'rotate(180deg)' : 'none',
                transition: 'transform 180ms',
              }}
            />
          </IconButton>
        </Tooltip>
      </Stack>
      <Collapse in={expanded} unmountOnExit>
        <Box id={detailsId} sx={{ pb: 2, pt: 0.5, pl: { xs: 0, sm: 5 } }}>
          {plan ? (
            <PlanDetails
              plan={plan}
              currentMonth={currentMonth}
              categoryNames={categoryNames}
            />
          ) : (
            <FavoriteSpendDetails
              category={category}
              lastMonthToDate={lastMonthToDate}
            />
          )}
        </Box>
      </Collapse>
    </Box>
  );
};

const CategoryRowContent = ({
  category,
  lastMonthToDate,
  isFavorite,
  onToggleFavorite,
  plan,
  currentMonth,
}: CategoryProps) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const statusText = useStatusText();
  const isExcluded = Number(category.exclude_from_budgets) === 1;
  const status = getSpendStatus(category.planned_ytd, category.actual_ytd);

  if (plan) {
    return (
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        alignItems={{ xs: 'stretch', md: 'center' }}
        gap={1}
        sx={{ py: 1.25 }}
      >
        <Stack
          direction="row"
          alignItems="center"
          gap={1}
          sx={{ flex: 1, minWidth: 0 }}
        >
          <FavoriteButton isFavorite={isFavorite} onToggle={onToggleFavorite} />
          <CategoryIconBadge
            iconKey={category.icon_key}
            colorGradient={category.color_gradient}
            size="compact"
          />
          <Typography fontWeight={600} noWrap title={category.name}>
            {category.name}
          </Typography>
        </Stack>
        <PlanSummary plan={plan} currentMonth={currentMonth} />
      </Stack>
    );
  }

  return (
    <Box
      sx={{
        py: 1.25,
        opacity: isExcluded ? 0.55 : 1,
      }}
    >
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        gap={{ xs: 1, md: 2 }}
        alignItems={{ xs: 'stretch', md: 'center' }}
      >
        <Stack
          direction="row"
          alignItems="center"
          gap={1}
          sx={{ width: { md: 240 }, flexShrink: 0, minWidth: 0 }}
        >
          <FavoriteButton isFavorite={isFavorite} onToggle={onToggleFavorite} />
          <CategoryIconBadge
            iconKey={category.icon_key}
            colorGradient={category.color_gradient}
            size="compact"
          />
          <Box minWidth={0}>
            <Typography fontWeight={600} noWrap title={category.name}>
              {category.name}
            </Typography>
            {isExcluded && (
              <Typography variant="caption" color="text.secondary">
                {t('budgetYear.excludedFromTotals')}
              </Typography>
            )}
          </Box>
        </Stack>

        <Stack gap={0.75} sx={{ flex: 1, minWidth: 0 }}>
          <ProgressBar
            planned={category.planned_ytd}
            actual={category.actual_ytd}
            height={10}
            label={t('budgetYear.barLabel', {
              spent: formatNumberAsCurrency.invoke(category.actual_ytd),
              planned: formatNumberAsCurrency.invoke(category.planned_ytd),
            })}
          />
          <MonthStrip
            months={category.months}
            lastMonthToDate={lastMonthToDate}
          />
        </Stack>

        <Stack
          direction={{ xs: 'row', md: 'column' }}
          justifyContent="space-between"
          alignItems={{ xs: 'baseline', md: 'flex-end' }}
          flexWrap="wrap"
          columnGap={1}
          sx={{ width: { md: 210 }, flexShrink: 0 }}
        >
          <Typography variant="body2">
            <strong>
              {formatNumberAsCurrency.invoke(category.actual_ytd)}
            </strong>
            {' / '}
            {formatNumberAsCurrency.invoke(category.planned_ytd)}
          </Typography>
          <Typography
            variant="caption"
            fontWeight={600}
            sx={{ color: statusColor(theme, status) }}
          >
            {statusText(category.planned_ytd, category.actual_ytd)}
          </Typography>
          {category.unbudgeted_actual_ytd > 0 && (
            <Typography variant="caption" color="text.secondary">
              {t('budgetYear.unbudgetedShort', {
                amount: formatNumberAsCurrency.invoke(
                  category.unbudgeted_actual_ytd,
                ),
              })}
            </Typography>
          )}
        </Stack>
      </Stack>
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
    <Stack direction="row" flexWrap="wrap" columnGap={2} rowGap={0.5}>
      {items.map((item) => (
        <Stack key={item.status} direction="row" alignItems="center" gap={0.5}>
          <Box
            sx={{
              width: 10,
              height: 10,
              borderRadius: 0.5,
              backgroundColor: statusColor(theme, item.status),
            }}
          />
          <Typography variant="caption" color="text.secondary">
            {item.label}
          </Typography>
        </Stack>
      ))}
      <Stack direction="row" alignItems="center" gap={0.5}>
        <Box
          sx={{
            width: 10,
            height: 10,
            borderRadius: 0.5,
            border: '1px dashed',
            borderColor: 'divider',
          }}
        />
        <Typography variant="caption" color="text.secondary">
          {t('budgetYear.legendNoBudget')}
        </Typography>
      </Stack>
    </Stack>
  );
};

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
  const categoriesToWatch = (overview?.categories ?? []).filter(
    (plan) => plan.pace === 'amber' || plan.pace === 'red',
  );

  const categoryProps = (category: BudgetYearSummaryCategory) => {
    const props = {
      category,
      lastMonthToDate,
      isFavorite: favoriteIds.includes(category.category_id.toString()),
      onToggleFavorite: () => toggleFavorite(category.category_id),
      plan: planById.get(category.category_id.toString()),
      categoryNames,
      currentMonth: overview?.current_month ?? 0,
    };
    return props;
  };

  return (
    <Paper elevation={0} sx={{ p: { xs: 1.5, sm: 2 }, m: { xs: 1, sm: 1.5 } }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        gap={1.5}
        mb={1}
      >
        <PageHeader
          compact
          title={t('budgetYear.title')}
          subtitle={t('budgetYear.strapLine')}
        />
        <Stack direction="row" alignItems="center" flexWrap="wrap" gap={0.5}>
          {overview && (
            <>
              <Button
                size="small"
                variant="outlined"
                startIcon={<Tune />}
                onClick={() => setMarginsDialogOpen(true)}
              >
                {t('budgetYear.margins.open')}
              </Button>
              <Button
                size="small"
                variant="outlined"
                startIcon={<CallSplit />}
                onClick={() => setRoutesDialogOpen(true)}
                sx={{ mr: 1 }}
              >
                {t('budgetYear.routes.open')}
              </Button>
            </>
          )}
          <IconButton
            size="small"
            aria-label={t('budgetYear.previousYear')}
            onClick={() => setYear((current) => current - 1)}
          >
            <ChevronLeft />
          </IconButton>
          <Typography
            variant="h6"
            fontWeight="bold"
            sx={{ minWidth: 56, textAlign: 'center' }}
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
      </Stack>
      <Typography
        variant="body2"
        color="text.secondary"
        mb={2}
        sx={{ maxWidth: 760 }}
      >
        {overview
          ? t('budgetYear.plan.pageDescription')
          : t('budgetYear.description')}
      </Typography>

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
        <Stack gap={1}>
          <Skeleton variant="rounded" height={72} />
          <Skeleton variant="rounded" height={56} />
          <Skeleton variant="rounded" height={56} />
        </Stack>
      )}

      {summary && totals && (
        <>
          {lastMonthToDate === 0 && (
            <Alert severity="info" sx={{ mb: 2 }}>
              {t('budgetYear.nothingToDate')}
            </Alert>
          )}
          {overview && overview.categories.length === 0 && (
            <Alert
              severity="info"
              sx={{ mb: 2 }}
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
          {categoriesToWatch.length > 0 && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              <strong>
                {t('budgetYear.plan.attentionTitle', {
                  count: categoriesToWatch.length,
                })}
              </strong>{' '}
              {categoriesToWatch.map((plan) => plan.name).join(', ')}
            </Alert>
          )}
          {!overview && (
            <Stack direction="row" flexWrap="wrap" gap={1.5} mb={2}>
              <Stat
                label={t('budgetYear.plannedToDate')}
                value={formatNumberAsCurrency.invoke(totals.planned_ytd)}
                hint={t('budgetYear.plannedToDateHint')}
              />
              <Stat
                label={t('budgetYear.spentToDate')}
                value={formatNumberAsCurrency.invoke(totals.actual_ytd)}
              />
              <Stat
                label={
                  difference < 0
                    ? t('budgetYear.overPlanTotal')
                    : t('budgetYear.underPlanTotal')
                }
                value={formatNumberAsCurrency.invoke(Math.abs(difference))}
                color={statusColor(theme, totalsStatus)}
              />
              {lastMonthToDate < 12 && (
                <Stat
                  label={t('budgetYear.plannedRestOfYear')}
                  value={formatNumberAsCurrency.invoke(plannedRestOfYear)}
                  hint={t('budgetYear.plannedRestOfYearHint')}
                />
              )}
              {totals.unbudgeted_actual_ytd > 0 && (
                <Stat
                  label={t('budgetYear.unbudgetedSpend')}
                  value={formatNumberAsCurrency.invoke(
                    totals.unbudgeted_actual_ytd,
                  )}
                  hint={t('budgetYear.unbudgetedSpendHint')}
                />
              )}
            </Stack>
          )}

          {hasCategories && (
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ xs: 'stretch', sm: 'center' }}
              gap={1.5}
              mb={1.5}
            >
              <TextField
                size="small"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('budgetYear.searchCategories')}
                aria-label={t('budgetYear.searchCategories')}
                sx={{ width: { xs: '100%', sm: 280 } }}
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
              {!overview && <Legend />}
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
            </Stack>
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
            <Box mb={3}>
              <YearTable
                plans={tablePlans}
                currentMonth={overview?.current_month ?? 0}
                categoryNames={categoryNames}
              />
            </Box>
          )}

          {!showTable && favorites.length > 0 && (
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: '1fr',
                  md: 'repeat(2, minmax(0, 1fr))',
                },
                gap: 1.5,
                mb: 2,
              }}
            >
              {favorites.map((category) => (
                <FavoriteCategoryCard
                  key={category.category_id.toString()}
                  {...categoryProps(category)}
                />
              ))}
            </Box>
          )}
          {!showTable &&
            hasCategories &&
            favoriteIds.length === 0 &&
            !query && (
              <Typography variant="body2" color="text.secondary" mb={1}>
                {t('budgetYear.favoritesHint')}
              </Typography>
            )}

          {!showTable && plannedOthers.length > 0 && (
            <Box mb={2}>
              {favorites.length > 0 && (
                <Typography variant="subtitle1" fontWeight={700}>
                  {t('budgetYear.plan.otherPlannedTitle')}
                </Typography>
              )}
              {plannedOthers.map((category) => (
                <CategoryRow
                  key={category.category_id.toString()}
                  {...categoryProps(category)}
                />
              ))}
            </Box>
          )}

          {overview && overview.left_budget.months.length > 0 && !query && (
            <Box mb={2}>
              <LeftBudgetSection
                total={overview.left_budget.total}
                months={overview.left_budget.months}
                categoryNames={categoryNames}
                year={year}
              />
            </Box>
          )}

          {listedOthers.length > 0 && (
            <Box>
              {overview && (
                <Stack gap={0.5} mb={0.5}>
                  <Typography variant="subtitle1" fontWeight={700}>
                    {t('budgetYear.plan.unplannedTitle')}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {t('budgetYear.plan.unplannedDescription')}
                  </Typography>
                  <Legend />
                </Stack>
              )}
              {listedOthers.map((category) => (
                <CategoryRow
                  key={category.category_id.toString()}
                  {...categoryProps(category)}
                />
              ))}
            </Box>
          )}
        </>
      )}
      {overview && (
        <AnnualMarginsDialog
          year={year}
          open={isMarginsDialogOpen}
          onClose={() => setMarginsDialogOpen(false)}
        />
      )}
      {overview && (
        <SurplusRoutesDialog
          year={year}
          open={isRoutesDialogOpen}
          onClose={() => setRoutesDialogOpen(false)}
        />
      )}
    </Paper>
  );
};

export default BudgetYearSummary;
