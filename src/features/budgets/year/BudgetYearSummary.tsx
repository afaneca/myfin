import {
  Add,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Close,
  InfoOutlined,
  Output,
  Savings,
  Search,
  Speed,
  Tune,
} from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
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
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import PageHeader from '../../../components/PageHeader.tsx';
import localStore from '../../../data/localStore.ts';
import {
  ROUTE_BUDGET_DETAILS,
  ROUTE_BUDGET_NEW,
} from '../../../providers/RoutesProvider.tsx';
import { useUserData } from '../../../providers/UserProvider.tsx';
import {
  useGetAnnualPlanOverview,
  useGetBudgetListSummary,
  useGetBudgetYearSummary,
} from '../../../services/budget/budgetHooks.ts';
import type { BudgetYearSummaryCategory } from '../../../services/budget/budgetServices.ts';
import {
  getCurrentMonth,
  getCurrentYear,
  getMonthsShortName,
} from '../../../utils/dateUtils.ts';
import {
  paceRank,
  sectionTitleSx,
  useFormatWholeCurrency,
  yearBoardSx,
} from './AnnualPlanBlocks.tsx';
import YearActivityLog from './YearActivityLog.tsx';
import {
  CountBadge,
  LeftBudgetMonths,
  MarginTile,
  PlainCategoryRow,
  PlainRowList,
  YearStatCard,
} from './YearCategoryCards.tsx';
import YearCategoryDialog from './YearCategoryDialog.tsx';
import {
  buildCategoryView,
  getSpendStatus,
  hasPace,
  roundCents,
  summaryCategoryFromPlan,
  type YearCategoryView,
  type YearPosition,
} from './yearCategoryView.ts';
import YearPlanDialog from './YearPlanDialog.tsx';
import YearPulse from './YearPulse.tsx';

const normalizeText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

const sortBySpending = (left: YearCategoryView, right: YearCategoryView) => {
  const excludedOrder =
    Number(left.category.exclude_from_budgets) -
    Number(right.category.exclude_from_budgets);
  if (excludedOrder !== 0) return excludedOrder;
  const spentOrder = right.category.actual_ytd - left.category.actual_ytd;
  if (spentOrder !== 0) return spentOrder;
  return left.category.name.localeCompare(right.category.name);
};

const useFavoriteCategories = () => {
  const { userSessionData } = useUserData();
  const userId = userSessionData?.user_id?.toString() ?? 'anonymous';
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    localStore.getFavoriteCategoryIds(userId),
  );

  const toggleFavorite = (categoryId: string) => {
    setFavoriteIds((current) => {
      const next = current.includes(categoryId)
        ? current.filter((item) => item !== categoryId)
        : [...current, categoryId];
      localStore.setFavoriteCategoryIds(userId, next);
      return next;
    });
  };

  return { favoriteIds, toggleFavorite };
};

const tileGridSx = {
  display: 'grid',
  gridTemplateColumns: {
    xs: 'minmax(0, 1fr)',
    sm: 'repeat(2, minmax(0, 1fr))',
    lg: 'repeat(3, minmax(0, 1fr))',
  },
  gap: 2,
} as const;

const SectionTitle = ({
  title,
  count,
  action,
}: {
  title: string;
  count: number;
  action?: ReactNode;
}) => (
  <Stack
    direction={{ xs: 'column', sm: 'row' }}
    alignItems={{ xs: 'stretch', sm: 'center' }}
    justifyContent="space-between"
    gap={1.5}
    sx={{ minHeight: 40 }}
  >
    <Typography component="h2" sx={{ ...sectionTitleSx, fontSize: 18 }}>
      {title}
      <CountBadge count={count} />
    </Typography>
    {action}
  </Stack>
);

const BudgetYearSummary = () => {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const formatWhole = useFormatWholeCurrency();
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
  const budgetListRequest = useGetBudgetListSummary();
  const [isPlanDialogOpen, setPlanDialogOpen] = useState(false);
  const [isLeftBudgetOpen, setLeftBudgetOpen] = useState(false);
  const [isAboutOpen, setAboutOpen] = useState(false);
  const [openCategoryId, setOpenCategoryId] = useState<string | null>(null);

  const currentYear = getCurrentYear();
  const position: YearPosition = {
    year,
    currentMonth: year === currentYear ? getCurrentMonth() : 0,
    isPast: year < currentYear,
    isFuture: year > currentYear,
  };

  const budgetIds = useMemo(
    () =>
      new Map(
        (budgetListRequest.data ?? [])
          .filter((budget) => Number(budget.year) === year)
          .map((budget) => [Number(budget.month), budget.budget_id]),
      ),
    [budgetListRequest.data, year],
  );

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
      new Map(
        [...(summary?.categories ?? []), ...(overview?.categories ?? [])].map(
          (category) =>
            [category.category_id.toString(), category.name] as const,
        ),
      ),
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

  const views = useMemo(() => {
    const summaryCategories = summary?.categories ?? [];
    const listedIds = new Set(
      summaryCategories.map((category) => category.category_id.toString()),
    );
    // Categories with a yearly margin but nothing planned or spent yet still get a tile.
    const planOnly: BudgetYearSummaryCategory[] = [...planById.values()]
      .filter((plan) => !listedIds.has(plan.category_id.toString()))
      .map(summaryCategoryFromPlan);
    return [...summaryCategories, ...planOnly].map((category) =>
      buildCategoryView(
        category,
        planById.get(category.category_id.toString()),
        position,
      ),
    );
  }, [summary, planById, position.currentMonth, year]);

  const { favoriteViews, marginViews, plainViews } = useMemo(() => {
    const normalizedQuery = normalizeText(query.trim());
    const isFavorite = (view: YearCategoryView) =>
      favoriteIds.includes(view.id);
    const matches = views.filter(
      (view) =>
        !normalizedQuery ||
        normalizeText(view.category.name).includes(normalizedQuery),
    );
    const byPace = (left: YearCategoryView, right: YearCategoryView) =>
      paceRank(left.plan?.pace) - paceRank(right.plan?.pace) ||
      sortBySpending(left, right);
    const others = matches.filter((view) => !isFavorite(view));
    return {
      // Favourites come first as tiles, with or without a yearly margin.
      favoriteViews: matches.filter(isFavorite).sort(byPace),
      marginViews: others.filter((view) => view.plan).sort(byPace),
      plainViews: others.filter((view) => !view.plan).sort(sortBySpending),
    };
  }, [views, query, favoriteIds]);

  // Until the budget list loads, the year counts as having budgets so the chart doesn't flash away.
  const hasYearBudgets = budgetIds.size > 0 || budgetListRequest.isLoading;
  const openView = views.find((view) => view.id === openCategoryId);
  const hasCategories = views.length > 0;
  const plannedViews = views.filter((view) => view.plan);

  // Month names stay lowercase mid-sentence everywhere but in English.
  const shortMonth = (month: number) => {
    const name = getMonthsShortName(month).replace('.', '');
    return i18n.language.startsWith('en') ? name : name.toLocaleLowerCase();
  };

  const statCards: ReactNode[] = [];
  if (summary && overview && plannedViews.length > 0) {
    const total = roundCents(
      plannedViews.reduce(
        (sum, view) =>
          sum + (position.isFuture ? view.yearTotal : view.yearLeft),
        0,
      ),
    );
    statCards.push(
      <YearStatCard
        inline
        key="total"
        icon={<Savings />}
        color={theme.palette.info.main}
        label={
          position.isPast
            ? t('budgetYear.stats.leftAtYearEnd')
            : position.isFuture
              ? t('budgetYear.stats.toSpendInYear')
              : t('budgetYear.stats.freeUntilDecember')
        }
        value={total < 0 ? `−${formatWhole(-total)}` : formatWhole(total)}
        valueColor={total < 0 ? theme.palette.error.main : undefined}
        note={
          position.isFuture &&
          plannedViews.some((view) =>
            view.plan?.months.some((month) => month.is_estimate),
          )
            ? t('budgetYear.stats.inCategoriesEstimated', {
                count: plannedViews.length,
              })
            : t('budgetYear.stats.inCategories', {
                count: plannedViews.length,
              })
        }
      />,
    );
    if (hasPace(position)) {
      const above = plannedViews.filter(
        (view) => (view.paceDifference ?? 0) > 0,
      );
      const below = plannedViews.length - above.length;
      statCards.push(
        <YearStatCard
          inline
          key="below"
          icon={<CheckCircle />}
          color={theme.palette.success.main}
          label={t('budgetYear.stats.belowPlan')}
          value={String(below)}
          note={t('budgetYear.stats.categoriesWord', { count: below })}
        />,
        <YearStatCard
          inline
          key="above"
          icon={<Speed />}
          color={theme.palette.warning.main}
          label={t('budgetYear.stats.abovePlan')}
          value={String(above.length)}
          note={
            above.length === 1
              ? above[0].category.name
              : t('budgetYear.stats.categoriesWord', { count: above.length })
          }
        />,
      );
    }
  } else if (
    summary &&
    summary.totals.planned_ytd + summary.totals.actual_ytd > 0
  ) {
    // Without yearly margins these compare spending with the budgets so far, so they stay in December.
    // The year's spending is already in the chart's sentence.
    const statuses = views
      .filter((view) => Number(view.category.exclude_from_budgets) !== 1)
      .map((view) =>
        getSpendStatus(view.category.planned_ytd, view.category.actual_ytd),
      );
    const below = statuses.filter((status) => status === 'under').length;
    const above = statuses.filter(
      (status) => status === 'over' || status === 'wayOver',
    ).length;
    statCards.push(
      <YearStatCard
        inline
        key="below"
        icon={<CheckCircle />}
        color={theme.palette.success.main}
        label={t('budgetYear.stats.belowPlan')}
        value={String(below)}
        note={t('budgetYear.stats.categoriesWord', { count: below })}
      />,
      <YearStatCard
        inline
        key="above"
        icon={<Speed />}
        color={theme.palette.warning.main}
        label={t('budgetYear.stats.abovePlan')}
        value={String(above)}
        note={t('budgetYear.stats.categoriesWord', { count: above })}
      />,
    );
  }
  const leftMonths = overview?.left_budget.months ?? [];
  if (overview && leftMonths.length > 0) {
    const monthNumbers = leftMonths.map((month) => month.month);
    const from = Math.min(...monthNumbers);
    const to = Math.max(...monthNumbers);
    statCards.push(
      <YearStatCard
        inline
        key="leftBudget"
        icon={<Output />}
        color={theme.palette.secondary.main}
        label={t('budgetYear.pulse.stat.leftBudget')}
        value={formatWhole(overview.left_budget.total, true)}
        valueColor={
          overview.left_budget.total < 0 ? theme.palette.error.main : undefined
        }
        note={
          from === to
            ? t('budgetYear.stats.inMonth', { month: shortMonth(from) })
            : t('budgetYear.stats.period', {
                from: shortMonth(from),
                to: shortMonth(to),
              })
        }
        onClick={() => setLeftBudgetOpen(true)}
      />,
    );
  }

  const searchField = hasCategories ? (
    <TextField
      size="small"
      value={query}
      onChange={(event) => setQuery(event.target.value)}
      placeholder={t('budgetYear.searchCategories')}
      aria-label={t('budgetYear.searchCategories')}
      sx={{ width: { xs: '100%', sm: 320 }, flexShrink: 0 }}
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
  ) : undefined;
  const hasMatches =
    favoriteViews.length + marginViews.length + plainViews.length > 0;
  const hasFavorites = views.some((view) => favoriteIds.includes(view.id));
  const showFavoriteSection = hasFavorites && favoriteViews.length > 0;
  const showMarginSection =
    Boolean(overview) &&
    plannedViews.some((view) => !favoriteIds.includes(view.id)) &&
    (marginViews.length > 0 || !query);
  const showPlainSection =
    plainViews.length > 0 ||
    (hasCategories && !showFavoriteSection && !showMarginSection);
  // The search sits on the first section's title.
  const firstSection = showFavoriteSection
    ? 'favorites'
    : showMarginSection
      ? 'margin'
      : 'plain';
  const renderTile = (view: YearCategoryView) => (
    <MarginTile
      key={view.id}
      view={view}
      position={position}
      isFavorite={favoriteIds.includes(view.id)}
      onToggleFavorite={() => toggleFavorite(view.id)}
      onOpen={() => setOpenCategoryId(view.id)}
    />
  );

  return (
    <Paper
      elevation={0}
      sx={{
        p: { xs: 1.5, sm: 2.5 },
        m: { xs: 1, sm: 1.5 },
        bgcolor: 'transparent',
        backgroundImage: 'none',
      }}
    >
      <Stack gap={3}>
        <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1.5}>
          <Box sx={{ flex: '1 1 260px' }}>
            <PageHeader
              compact
              title={t('budgetYear.title')}
              subtitle={t('budgetYear.strapLine')}
              titleChipText={t('sidebar.betaBadge')}
              titleChipTooltip={t('goals.betaAlertTitle')}
            />
          </Box>
          <Stack
            direction="row"
            alignItems="center"
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 1,
              p: 0.25,
              bgcolor: 'background.paper',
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
          {overview && (
            <Button
              variant="outlined"
              startIcon={<Tune />}
              onClick={() => setPlanDialogOpen(true)}
            >
              {t('budgetYear.planner.open')}
            </Button>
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
            <Skeleton variant="rounded" height={96} />
            <Skeleton variant="rounded" height={260} />
            <Skeleton variant="rounded" height={72} />
          </Stack>
        )}

        {summary && (
          <>
            {overview && overview.categories.length === 0 && (
              <Alert
                severity="info"
                action={
                  <Button
                    color="inherit"
                    onClick={() => setPlanDialogOpen(true)}
                  >
                    {t('budgetYear.planner.open')}
                  </Button>
                }
              >
                {t('budgetYear.plan.noPlannedCategories')}
              </Alert>
            )}

            {position.isFuture && !hasYearBudgets ? (
              // A year ahead with no budget yet has nothing spent or planned to chart: only what the margins and the latest budget add up to.
              <Box
                sx={{
                  ...yearBoardSx(theme),
                  p: { xs: 2, sm: 2.5 },
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 3,
                }}
              >
                <Box sx={{ flex: '1 1 240px' }}>
                  <Typography sx={{ fontWeight: 600 }}>
                    {t('budgetYear.future.noBudgets', { year })}
                  </Typography>
                  <Button
                    size="small"
                    startIcon={<Add />}
                    onClick={() =>
                      navigate(`${ROUTE_BUDGET_NEW}?month=1&year=${year}`)
                    }
                    sx={{ mt: 0.5, ml: -0.75 }}
                  >
                    {t('budgetYear.future.create')}
                  </Button>
                </Box>
                {statCards}
              </Box>
            ) : (
              hasCategories && (
                <YearPulse
                  summary={summary}
                  overview={overview}
                  compact
                  // A year ahead with budgets shows its plan: income, expenses and margins.
                  figures={
                    !position.isFuture && statCards.length > 0
                      ? statCards
                      : undefined
                  }
                />
              )
            )}

            {!hasCategories && !position.isFuture && (
              <Typography color="text.secondary">
                {t('budgetYear.noData', { year: summary.year })}
              </Typography>
            )}

            {showFavoriteSection && (
              <Stack gap={2}>
                <SectionTitle
                  title={t('budgetYear.favoritesTitle')}
                  count={favoriteViews.length}
                  action={
                    firstSection === 'favorites' ? searchField : undefined
                  }
                />
                <Box sx={tileGridSx}>{favoriteViews.map(renderTile)}</Box>
              </Stack>
            )}

            {showMarginSection && (
              <Stack gap={2}>
                <SectionTitle
                  title={t('budgetYear.plan.otherPlannedTitle')}
                  count={marginViews.length}
                  action={firstSection === 'margin' ? searchField : undefined}
                />
                {marginViews.length > 0 && (
                  <PlainRowList>
                    {marginViews.map((view) => (
                      <PlainCategoryRow
                        key={view.id}
                        view={view}
                        position={position}
                        isFavorite={favoriteIds.includes(view.id)}
                        onToggleFavorite={() => toggleFavorite(view.id)}
                        onOpen={() => setOpenCategoryId(view.id)}
                      />
                    ))}
                  </PlainRowList>
                )}
              </Stack>
            )}

            {hasCategories && query && !hasMatches && (
              <Typography color="text.secondary">
                {t('budgetYear.noMatches')}
              </Typography>
            )}

            {showPlainSection && (
              <Stack gap={2}>
                <SectionTitle
                  title={
                    overview
                      ? t('budgetYear.plan.noMarginTitle')
                      : t('budgetYear.categoriesTitle')
                  }
                  count={plainViews.length}
                  action={firstSection === 'plain' ? searchField : undefined}
                />
                {plainViews.length > 0 && (
                  <PlainRowList>
                    {plainViews.map((view) => (
                      <PlainCategoryRow
                        key={view.id}
                        view={view}
                        position={position}
                        isFavorite={favoriteIds.includes(view.id)}
                        onToggleFavorite={() => toggleFavorite(view.id)}
                        onOpen={() => setOpenCategoryId(view.id)}
                      />
                    ))}
                  </PlainRowList>
                )}
              </Stack>
            )}

            {overview && (
              <YearActivityLog
                year={year}
                overview={overview}
                categoryNames={categoryNames}
              />
            )}
          </>
        )}
      </Stack>

      <YearCategoryDialog
        view={openView}
        position={position}
        isFavorite={openView ? favoriteIds.includes(openView.id) : false}
        onToggleFavorite={() => openView && toggleFavorite(openView.id)}
        onClose={() => setOpenCategoryId(null)}
        budgetIds={budgetIds}
        onOpenBudget={(budgetId) =>
          navigate(ROUTE_BUDGET_DETAILS.replace(':id', budgetId.toString()))
        }
        onCreateBudget={(month) =>
          navigate(`${ROUTE_BUDGET_NEW}?month=${month}&year=${year}`)
        }
        onOpenPlanner={overview ? () => setPlanDialogOpen(true) : undefined}
      />

      {overview && (
        <YearPlanDialog
          year={year}
          open={isPlanDialogOpen}
          onClose={() => setPlanDialogOpen(false)}
          plans={overview.categories}
          availableTotal={overview.totals.free_now}
          yearBudgets={yearBudgets}
        />
      )}

      {overview && (
        <Dialog
          open={isLeftBudgetOpen}
          onClose={() => setLeftBudgetOpen(false)}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle
            sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 1.5 }}
          >
            <Box sx={{ flex: 1 }}>{t('budgetYear.leftBudget.title')}</Box>
            <Typography
              sx={{
                fontWeight: 700,
                fontSize: 20,
                fontVariantNumeric: 'tabular-nums',
                color:
                  overview.left_budget.total < 0
                    ? 'error.main'
                    : 'text.primary',
              }}
            >
              {formatWhole(overview.left_budget.total, true)}
            </Typography>
            <IconButton
              aria-label={t('common.close')}
              onClick={() => setLeftBudgetOpen(false)}
            >
              <Close />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            <LeftBudgetMonths
              months={overview.left_budget.months}
              categoryNames={categoryNames}
            />
          </DialogContent>
        </Dialog>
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
