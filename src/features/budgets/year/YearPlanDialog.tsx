import {
  Add,
  ArrowBack,
  Close,
  Edit,
  History,
  InfoOutlined,
  Logout,
  Search,
  SubdirectoryArrowRight,
  SwapHoriz,
} from '@mui/icons-material';
import {
  Alert,
  Autocomplete,
  alpha,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  Divider,
  IconButton,
  InputAdornment,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
import type { AxiosError } from 'axios';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useUserData } from '../../../providers/UserProvider.tsx';
import {
  useGetAnnualPlanConfig,
  useSaveAnnualPlanConfig,
} from '../../../services/budget/budgetHooks.ts';
import type {
  AnnualPlanCategory,
  AnnualPlanConfig,
  AnnualPlanMove,
} from '../../../services/budget/budgetServices.ts';
import { useGetCategories } from '../../../services/category/CategoryHooks.tsx';
import CategoryIconBadge from '../../../services/category/CategoryIconBadge.tsx';
import {
  type Category,
  CategoryStatus,
} from '../../../services/category/categoryServices.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import {
  AccentStat,
  CategoryTile,
  categoryGradient,
  DialogHeader,
  yearCardSx,
} from './AnnualPlanBlocks.tsx';

type Props = {
  year: number;
  open: boolean;
  onClose: () => void;
  /** The year's overview as saved, for the account of each planned category. */
  plans?: AnnualPlanCategory[];
  /** Available money of all planned categories, as saved. */
  availableTotal?: number;
  /** What the monthly budgets plan for the whole year, per category id. */
  yearBudgets?: Map<string, number>;
};

type DraftRoute = { key: number; destination: string; percent: string };
type DraftPlan = {
  /** Has a yearly account (a margin, maybe 0). Without one, the surplus that is not sent leaves the budget. */
  inPlan: boolean;
  margin: string;
  keep: boolean;
  routes: DraftRoute[];
};
type DraftMove = AnnualPlanMove & { key: number };
type SurplusMode = 'keep' | 'leave' | 'split';

const MONEY_PATTERN = /^\d+(?:[.,]\d{1,2})?$/;
const PERCENT_PATTERN = /^\d{1,3}$/;
const HELP_KEYS = ['margin', 'closedMonths', 'refill', 'moves'];

let nextKey = 0;
const newKey = () => {
  nextKey += 1;
  return nextKey;
};

const normalizeText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

const parseMoney = (value: string) =>
  Number((value.trim() || '0').replace(',', '.'));

const isMoneyValid = (value: string) => MONEY_PATTERN.test(value.trim() || '0');

const isPercentInvalid = (route: DraftRoute) =>
  !PERCENT_PATTERN.test(route.percent.trim()) ||
  Number(route.percent) < 1 ||
  Number(route.percent) > 100;

const emptyPlan = (): DraftPlan => ({
  inPlan: false,
  margin: '0',
  keep: true,
  routes: [],
});

const surplusMode = (plan: DraftPlan): SurplusMode =>
  plan.routes.length > 0
    ? 'split'
    : plan.inPlan && plan.keep
      ? 'keep'
      : 'leave';

const segmentColors = (theme: Theme) => [
  theme.palette.primary.main,
  theme.palette.secondary.main,
  theme.palette.info.main,
  theme.palette.warning.main,
];

const useCurrencySymbol = () => {
  const { userSessionData } = useUserData();
  const currency = userSessionData?.currency ?? 'EUR';
  return (
    Intl.NumberFormat('en', { style: 'currency', currency })
      .formatToParts(0)
      .find((part) => part.type === 'currency')?.value ?? currency
  );
};

/** Draft state as it was saved, to tell what changed. */
const serializePlan = (plan: DraftPlan | undefined) => {
  if (!plan || (!plan.inPlan && plan.routes.length === 0)) return '';
  const routes = plan.routes
    .map((route) => `${route.destination}:${Number(route.percent)}`)
    .join(',');
  return `${plan.inPlan}|${plan.inPlan ? parseMoney(plan.margin) : 0}|${plan.inPlan && plan.keep}|${routes}`;
};

const draftFromConfig = (config: AnnualPlanConfig) => {
  const plans: Record<string, DraftPlan> = {};
  for (const plan of config.plans) {
    plans[plan.category_id.toString()] = {
      inPlan: true,
      margin: String(plan.margin),
      keep: plan.keep_surplus !== false,
      routes: [],
    };
  }
  for (const route of config.routes) {
    const source = route.source_category_id.toString();
    const plan = plans[source] ?? { ...emptyPlan(), keep: false };
    plan.routes = [
      ...plan.routes,
      {
        key: newKey(),
        destination: route.destination_category_id.toString(),
        percent: String(route.percent),
      },
    ];
    plans[source] = plan;
  }
  const moves: DraftMove[] = (config.moves ?? []).map((move) => ({
    ...move,
    key: newKey(),
  }));
  return { plans, moves };
};

/** Signed amount of a move for one category: negative when it left, positive when it arrived. */
const moveAmountFor = (move: AnnualPlanMove, categoryId: string) => {
  if (move.source_category_id.toString() === categoryId) return -move.amount;
  if (move.destination_category_id?.toString() === categoryId) {
    return move.amount;
  }
  return 0;
};

const YearPlanDialog = ({
  year,
  open,
  onClose,
  plans: savedPlans,
  availableTotal,
  yearBudgets,
}: Props) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTwoPane = useMediaQuery(theme.breakpoints.up('md'), {
    noSsr: true,
  });
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const money = (value: number) =>
    value < 0
      ? `−${formatNumberAsCurrency.invoke(Math.abs(value))}`
      : formatNumberAsCurrency.invoke(value);
  const configRequest = useGetAnnualPlanConfig(year, open);
  const categoriesRequest = useGetCategories();
  const saveRequest = useSaveAnnualPlanConfig();
  const config = configRequest.data;

  const [draft, setDraft] = useState<Record<string, DraftPlan>>({});
  const [moves, setMoves] = useState<DraftMove[]>([]);
  const [pinned, setPinned] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showDetailOnMobile, setShowDetailOnMobile] = useState(false);
  const [query, setQuery] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !config) return;
    const next = draftFromConfig(config);
    setDraft(next.plans);
    setMoves(next.moves);
    setPinned([]);
    setSelectedId(null);
    setShowDetailOnMobile(false);
    setQuery('');
    setSaveError(null);
  }, [open, config]);

  const eligibleCategories = useMemo(
    () =>
      (categoriesRequest.data ?? [])
        .filter(
          (category) =>
            category.status === CategoryStatus.Active &&
            Number(category.exclude_from_budgets) !== 1,
        )
        .sort((left, right) => left.name.localeCompare(right.name)),
    [categoriesRequest.data],
  );
  const categoryById = useMemo(
    () =>
      new Map(
        eligibleCategories.map((category) => [
          category.category_id.toString(),
          category,
        ]),
      ),
    [eligibleCategories],
  );
  const accountById = useMemo(
    () =>
      new Map(
        (savedPlans ?? []).map((plan) => [plan.category_id.toString(), plan]),
      ),
    [savedPlans],
  );
  const savedDraft = useMemo(
    () => (config ? draftFromConfig(config) : undefined),
    [config],
  );

  const planOf = (id: string) => draft[id] ?? emptyPlan();
  const isListed = (id: string) => {
    const plan = draft[id];
    return Boolean(
      pinned.includes(id) || plan?.inPlan || (plan?.routes.length ?? 0) > 0,
    );
  };
  const listedCategories = eligibleCategories.filter((category) =>
    isListed(category.category_id.toString()),
  );
  const outOfPlan = useMemo(() => {
    const normalizedQuery = normalizeText(query.trim());
    return eligibleCategories.filter((category) => {
      const id = category.category_id.toString();
      const plan = draft[id];
      const listed =
        pinned.includes(id) || plan?.inPlan || (plan?.routes.length ?? 0) > 0;
      return (
        !listed &&
        (!normalizedQuery ||
          normalizeText(category.name).includes(normalizedQuery))
      );
    });
  }, [eligibleCategories, draft, pinned, query]);

  const activeId =
    selectedId && isListed(selectedId)
      ? selectedId
      : (listedCategories[0]?.category_id.toString() ?? null);

  const incomingSources = (id: string) =>
    Object.entries(draft)
      .filter(([, plan]) =>
        plan.routes.some((route) => route.destination === id),
      )
      .map(([sourceId]) => sourceId);

  /** What the category can still spend this year, with the edits not saved yet. */
  const availableFor = (id: string) => {
    const plan = planOf(id);
    const account = accountById.get(id);
    const movesNow = moves.reduce(
      (sum, move) => sum + moveAmountFor(move, id),
      0,
    );
    const margin = isMoneyValid(plan.margin) ? parseMoney(plan.margin) : 0;
    if (!account) return margin + movesNow;
    const savedMoves = account.account.moves.reduce(
      (sum, move) => sum + move.amount,
      0,
    );
    return account.free_now - account.margin + margin - savedMoves + movesNow;
  };

  const updatePlan = (id: string, change: (plan: DraftPlan) => DraftPlan) => {
    setDraft((current) => ({
      ...current,
      [id]: change(current[id] ?? emptyPlan()),
    }));
  };

  /** A category that receives money needs a yearly account to hold it. */
  const joinPlan = (id: string) => {
    setDraft((current) => {
      const plan = current[id] ?? emptyPlan();
      if (plan.inPlan) return current;
      return {
        ...current,
        [id]: { ...plan, inPlan: true, margin: '0', keep: true },
      };
    });
  };

  const selectCategory = (id: string) => {
    // Keep it listed while it is open, even if its settings stop qualifying it
    setPinned((current) => (current.includes(id) ? current : [...current, id]));
    setSelectedId(id);
    setShowDetailOnMobile(true);
  };

  const addToPlan = (id: string) => {
    updatePlan(id, (plan) => ({ ...plan, inPlan: true, keep: true }));
    setPinned((current) => [...current, id]);
    selectCategory(id);
  };

  const removeFromPlan = (id: string) => {
    setDraft((current) => {
      const next: Record<string, DraftPlan> = {};
      for (const [otherId, plan] of Object.entries(current)) {
        next[otherId] =
          otherId === id
            ? emptyPlan()
            : {
                ...plan,
                routes: plan.routes.filter((route) => route.destination !== id),
              };
      }
      return next;
    });
    setMoves((current) =>
      current.filter((move) => moveAmountFor(move, id) === 0),
    );
    setPinned((current) => current.filter((item) => item !== id));
    setSelectedId(null);
    setShowDetailOnMobile(false);
  };

  const routeErrors = (id: string) => {
    const routes = planOf(id).routes;
    const errors: string[] = [];
    if (routes.some(isPercentInvalid)) {
      errors.push(t('budgetYear.planner.errors.percent'));
    }
    if (routes.some((route) => route.destination === '')) {
      errors.push(t('budgetYear.planner.errors.destination'));
    }
    const destinations = routes
      .map((route) => route.destination)
      .filter((destination) => destination !== '');
    if (new Set(destinations).size !== destinations.length) {
      errors.push(t('budgetYear.planner.errors.duplicate'));
    }
    const total = routes.reduce(
      (sum, route) => sum + (Number(route.percent) || 0),
      0,
    );
    if (total > 100) errors.push(t('budgetYear.planner.errors.total'));
    if (planOf(id).inPlan && !isMoneyValid(planOf(id).margin)) {
      errors.push(t('budgetYear.planner.errors.margin'));
    }
    return errors;
  };
  const categoriesWithErrors = listedCategories.filter(
    (category) => routeErrors(category.category_id.toString()).length > 0,
  ).length;

  const pendingChanges = useMemo(() => {
    if (!savedDraft) return 0;
    const ids = new Set([
      ...Object.keys(savedDraft.plans),
      ...Object.keys(draft),
    ]);
    let count = 0;
    for (const id of ids) {
      if (serializePlan(savedDraft.plans[id]) !== serializePlan(draft[id])) {
        count += 1;
      }
    }
    const savedMoveKeys = new Set(
      savedDraft.moves.map((move) => move.move_id?.toString()),
    );
    const currentMoveKeys = new Set(
      moves.map((move) => move.move_id?.toString()),
    );
    count += moves.filter((move) => move.move_id === undefined).length;
    count += [...savedMoveKeys].filter(
      (key) => !currentMoveKeys.has(key),
    ).length;
    return count;
  }, [savedDraft, draft, moves]);

  const onSave = () => {
    if (!config || categoriesWithErrors > 0) return;
    const planEntries = Object.entries(draft).filter(
      ([id, plan]) => plan.inPlan && categoryById.has(id),
    );
    const plannedIds = new Set(planEntries.map(([id]) => id));
    const plans = planEntries.map(([id, plan]) => ({
      category_id: BigInt(id),
      margin: parseMoney(plan.margin),
      keep_surplus: plan.keep,
    }));
    const routes = Object.entries(draft)
      .filter(([id]) => categoryById.has(id))
      .flatMap(([id, plan]) =>
        plan.routes
          .filter((route) => plannedIds.has(route.destination))
          .map((route) => ({
            source_category_id: BigInt(id),
            destination_category_id: BigInt(route.destination),
            percent: Number(route.percent),
          })),
      );
    const savedMoves = moves
      .filter(
        (move) =>
          plannedIds.has(move.source_category_id.toString()) &&
          (move.destination_category_id === null ||
            plannedIds.has(move.destination_category_id.toString())),
      )
      .map(({ key: _key, ...move }) => move);
    setSaveError(null);
    saveRequest.mutate(
      {
        year,
        version: config.version,
        plans,
        routes,
        moves: savedMoves,
      },
      {
        onSuccess: onClose,
        onError: (error) => {
          const status = (error as AxiosError)?.response?.status;
          setSaveError(
            status === 409
              ? t('budgetYear.planner.conflict')
              : t('common.somethingWentWrongTryAgain'),
          );
          if (status === 409) void configRequest.refetch();
        },
      },
    );
  };

  const isLoading = configRequest.isLoading || categoriesRequest.isLoading;
  const accent = theme.palette.primary.main;
  const plannedEntries = listedCategories.filter(
    (category) => planOf(category.category_id.toString()).inPlan,
  );
  const marginShares = plannedEntries
    .map((category) => {
      const plan = planOf(category.category_id.toString());
      return {
        category,
        value: isMoneyValid(plan.margin) ? parseMoney(plan.margin) : 0,
      };
    })
    .filter((item) => item.value > 0);
  const totalMargin = marginShares.reduce((sum, item) => sum + item.value, 0);
  const sendingCount = listedCategories.filter(
    (category) => planOf(category.category_id.toString()).routes.length > 0,
  ).length;
  const leavingCount = listedCategories.filter(
    (category) =>
      surplusMode(planOf(category.category_id.toString())) === 'leave',
  ).length;

  const listSubtitle = (id: string) => {
    const plan = planOf(id);
    const mode = surplusMode(plan);
    const incoming = incomingSources(id);
    const parts: ReactNode[] = [];
    if (plan.inPlan) {
      parts.push(
        accountById.has(id) ? (
          availableFor(id) < 0 ? (
            <Box
              component="span"
              key="available"
              sx={{ color: 'error.main', fontWeight: 600 }}
            >
              {t('budgetYear.planner.item.over')}{' '}
              {money(Math.abs(availableFor(id)))}
            </Box>
          ) : (
            <span key="available">
              {t('budgetYear.planner.item.available')}{' '}
              <Box
                component="b"
                sx={{ color: 'text.primary', fontWeight: 600 }}
              >
                {money(availableFor(id))}
              </Box>
            </span>
          )
        ) : (
          t('budgetYear.planner.item.margin', {
            amount: money(
              isMoneyValid(plan.margin) ? parseMoney(plan.margin) : 0,
            ),
          })
        ),
      );
    } else {
      parts.push(t('budgetYear.planner.item.noMargin'));
    }
    if (mode === 'keep' && incoming.length > 0) {
      parts.push(
        incoming.length === 1
          ? t('budgetYear.planner.item.receivesFrom', {
              category: categoryById.get(incoming[0])?.name ?? '',
            })
          : t('budgetYear.planner.item.receivesFromMany', {
              count: incoming.length,
            }),
      );
    } else if (mode === 'split') {
      const first = plan.routes[0];
      parts.push(
        plan.routes.length === 1 && first.destination
          ? t('budgetYear.planner.item.sends', {
              percent: Number(first.percent) || 0,
              category: categoryById.get(first.destination)?.name ?? '',
            })
          : t('budgetYear.planner.item.sendsMany', {
              count: plan.routes.length,
            }),
      );
    } else {
      parts.push(
        mode === 'keep'
          ? t('budgetYear.planner.item.keeps')
          : t('budgetYear.planner.item.leaves'),
      );
    }
    return parts.flatMap((part, index) =>
      index === 0 ? [part] : [<span key={`sep-${index}`}>, </span>, part],
    );
  };

  const listPane = (
    <Stack gap={1} sx={{ p: 2, minWidth: 0 }}>
      <Stack
        direction="row"
        justifyContent="space-between"
        sx={{ px: 0.5, ...overlineSx }}
      >
        <span>{t('budgetYear.planner.list.inPlan')}</span>
        <span>{listedCategories.length}</span>
      </Stack>
      {listedCategories.length === 0 && (
        <Typography sx={{ fontSize: 13, color: 'text.secondary', px: 0.5 }}>
          {t('budgetYear.planner.list.empty')}
        </Typography>
      )}
      {listedCategories.map((category) => {
        const id = category.category_id.toString();
        const isActive = isTwoPane && id === activeId;
        const hasErrors = routeErrors(id).length > 0;
        return (
          <ButtonBase
            key={id}
            onClick={() => selectCategory(id)}
            aria-current={isActive ? 'true' : undefined}
            sx={{
              display: 'flex',
              justifyContent: 'flex-start',
              alignItems: 'center',
              gap: 1.5,
              p: 1,
              borderRadius: 2,
              textAlign: 'left',
              border: '1px solid',
              borderColor: hasErrors
                ? alpha(theme.palette.error.main, 0.5)
                : isActive
                  ? alpha(accent, 0.5)
                  : 'transparent',
              bgcolor: isActive ? alpha(accent, 0.08) : 'transparent',
              '&:hover, &.Mui-focusVisible': {
                bgcolor: isActive
                  ? alpha(accent, 0.12)
                  : alpha(theme.palette.text.primary, 0.04),
              },
            }}
          >
            <CategoryTile
              iconKey={category.icon_key}
              colorGradient={category.color_gradient}
              color={accent}
            />
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>
                {category.name}
              </Typography>
              <Typography
                noWrap
                sx={{
                  fontSize: 12,
                  color: 'text.secondary',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {listSubtitle(id)}
              </Typography>
            </Box>
          </ButtonBase>
        );
      })}

      <Stack
        direction="row"
        justifyContent="space-between"
        sx={{ px: 0.5, mt: 1.5, ...overlineSx }}
      >
        <span>{t('budgetYear.planner.list.outOfPlan')}</span>
        <span>{eligibleCategories.length - listedCategories.length}</span>
      </Stack>
      <TextField
        size="small"
        fullWidth
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('budgetYear.searchCategories')}
        aria-label={t('budgetYear.searchCategories')}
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
      <Stack direction="row" flexWrap="wrap" gap={1}>
        {outOfPlan.map((category) => {
          const id = category.category_id.toString();
          return (
            <ButtonBase
              key={id}
              aria-label={t('budgetYear.planner.list.add', {
                category: category.name,
              })}
              onClick={() => addToPlan(id)}
              sx={{
                height: 36,
                pl: 0.25,
                pr: 1.25,
                gap: 0.75,
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 18,
                fontSize: 13,
                color: 'text.primary',
                transition: 'border-color 150ms, background-color 150ms',
                '&:hover, &.Mui-focusVisible': {
                  borderColor: accent,
                  bgcolor: alpha(accent, 0.08),
                },
              }}
            >
              <CategoryIconBadge
                iconKey={category.icon_key}
                colorGradient={category.color_gradient}
                size="small"
              />
              {category.name}
              <Add sx={{ fontSize: 16, color: 'primary.main' }} />
            </ButtonBase>
          );
        })}
        {outOfPlan.length === 0 && (
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            {t('budgetYear.noMatches')}
          </Typography>
        )}
      </Stack>
    </Stack>
  );

  const activeCategory = activeId ? categoryById.get(activeId) : undefined;
  const detailPane = activeCategory && activeId && (
    <CategoryPlanEditor
      key={activeId}
      category={activeCategory}
      plan={planOf(activeId)}
      account={accountById.get(activeId)}
      available={availableFor(activeId)}
      moves={moves.filter((move) => moveAmountFor(move, activeId) !== 0)}
      yearBudget={yearBudgets?.get(activeId)}
      year={year}
      categories={eligibleCategories}
      categoryById={categoryById}
      errors={routeErrors(activeId)}
      showBack={!isTwoPane}
      onBack={() => setShowDetailOnMobile(false)}
      onChange={(change) => updatePlan(activeId, change)}
      onJoinPlan={joinPlan}
      onRemove={() => removeFromPlan(activeId)}
      onMove={(move) => {
        if (move.destination_category_id !== null) {
          joinPlan(move.destination_category_id.toString());
        }
        setMoves((current) => [...current, { ...move, key: newKey() }]);
      }}
      onUndoMove={(key) =>
        setMoves((current) => current.filter((move) => move.key !== key))
      }
    />
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="lg"
      fullScreen={!isTwoPane}
      aria-labelledby="year-plan-title"
      slotProps={{
        paper: {
          sx: {
            ...planPaperSx(theme),
            ...(isTwoPane ? { height: 'calc(100% - 64px)' } : {}),
          },
        },
      }}
    >
      <DialogHeader
        id="year-plan-title"
        title={t('budgetYear.planner.title', { year })}
        subtitle={t('budgetYear.planner.subtitle')}
        actions={
          <>
            <Tooltip title={t('budgetYear.planner.help')}>
              <IconButton
                aria-label={t('budgetYear.planner.help')}
                aria-expanded={showHelp}
                onClick={() => setShowHelp((value) => !value)}
                sx={{ color: showHelp ? accent : 'text.secondary' }}
              >
                <InfoOutlined />
              </IconButton>
            </Tooltip>
            <IconButton
              aria-label={t('common.close')}
              onClick={onClose}
              sx={{ color: 'text.secondary' }}
            >
              <Close />
            </IconButton>
          </>
        }
      />

      <Stack gap={1.5} sx={{ px: 3, pb: 2 }}>
        <Collapse in={showHelp}>
          <Box
            component="ol"
            sx={{
              m: 0,
              p: 1.75,
              listStyle: 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: 1,
              fontSize: 13,
              lineHeight: 1.5,
              color: 'text.secondary',
              bgcolor: alpha(theme.palette.info.main, 0.06),
              border: '1px solid',
              borderColor: alpha(theme.palette.info.main, 0.24),
              borderRadius: 2,
            }}
          >
            {HELP_KEYS.map((key, index) => (
              <Stack component="li" key={key} direction="row" gap={1.25}>
                <Box
                  aria-hidden="true"
                  sx={{
                    width: 20,
                    height: 20,
                    flexShrink: 0,
                    display: 'grid',
                    placeItems: 'center',
                    borderRadius: '50%',
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'info.main',
                    bgcolor: alpha(theme.palette.info.main, 0.16),
                  }}
                >
                  {index + 1}
                </Box>
                <span>{t(`budgetYear.planner.helpSteps.${key}`)}</span>
              </Stack>
            ))}
          </Box>
        </Collapse>
        {config?.inherited && config.inherited_from_year && (
          <Alert severity="info" icon={<History fontSize="small" />}>
            {t('budgetYear.planner.inherited', {
              fromYear: config.inherited_from_year,
              year,
            })}
          </Alert>
        )}
        {saveError && <Alert severity="error">{saveError}</Alert>}
        {!isLoading && (isTwoPane || !showDetailOnMobile) && (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                sm: 'repeat(3, minmax(0, 1fr))',
              },
              gap: 1.5,
            }}
          >
            <AccentStat
              label={t('budgetYear.planner.stats.totalMargin')}
              value={money(totalMargin)}
              color={theme.palette.success.main}
            >
              {totalMargin > 0 && (
                <Stack
                  direction="row"
                  sx={{
                    mt: 1.25,
                    height: 6,
                    gap: '2px',
                    borderRadius: 3,
                    overflow: 'hidden',
                  }}
                >
                  {marginShares.map(({ category, value }) => (
                    <Tooltip
                      key={category.category_id.toString()}
                      title={`${category.name}: ${money(value)}`}
                    >
                      <Box
                        sx={{
                          width: `${(value / totalMargin) * 100}%`,
                          minWidth: 4,
                          background:
                            categoryGradient(category.color_gradient) ??
                            theme.palette.success.main,
                        }}
                      />
                    </Tooltip>
                  ))}
                </Stack>
              )}
            </AccentStat>
            <AccentStat
              label={t('budgetYear.planner.stats.inPlan')}
              value={t('budgetYear.planner.stats.categories', {
                count: plannedEntries.length,
              })}
              color={accent}
            >
              {availableTotal !== undefined && (
                <Typography
                  sx={{
                    fontSize: 12,
                    mt: 0.5,
                    color: availableTotal < 0 ? 'error.main' : 'text.secondary',
                    fontWeight: availableTotal < 0 ? 600 : undefined,
                  }}
                >
                  {availableTotal < 0
                    ? t('budgetYear.planner.stats.overTotal', {
                        amount: money(Math.abs(availableTotal)),
                      })
                    : t('budgetYear.planner.stats.availableTotal', {
                        amount: money(availableTotal),
                      })}
                </Typography>
              )}
            </AccentStat>
            <AccentStat
              label={t('budgetYear.planner.stats.surplusRules')}
              value={t('budgetYear.planner.stats.categories', {
                count: sendingCount + leavingCount,
              })}
              color={accent}
            >
              <Typography
                sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5 }}
              >
                {t('budgetYear.planner.stats.surplusRulesCaption', {
                  send: sendingCount,
                  leave: leavingCount,
                })}
              </Typography>
            </AccentStat>
          </Box>
        )}
      </Stack>

      <DialogContent
        dividers
        sx={{ p: 0, display: 'flex', minHeight: 0, overflow: 'hidden' }}
      >
        {isLoading ? (
          <Box display="flex" justifyContent="center" py={4} flex={1}>
            <CircularProgress size={28} />
          </Box>
        ) : isTwoPane ? (
          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              display: 'grid',
              gridTemplateColumns: '340px minmax(0, 1fr)',
            }}
          >
            <Box
              sx={{
                overflowY: 'auto',
                borderRight: '1px solid',
                borderColor: 'divider',
              }}
            >
              {listPane}
            </Box>
            <Box sx={{ overflowY: 'auto' }}>
              {detailPane ?? (
                <Typography
                  sx={{ p: 3, fontSize: 13, color: 'text.secondary' }}
                >
                  {t('budgetYear.planner.detail.empty')}
                </Typography>
              )}
            </Box>
          </Box>
        ) : (
          <Box sx={{ flex: 1, overflowY: 'auto' }}>
            {showDetailOnMobile && detailPane ? detailPane : listPane}
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Typography
          sx={{
            flex: 1,
            fontSize: 12,
            color: categoriesWithErrors > 0 ? 'error.main' : 'text.secondary',
          }}
        >
          {categoriesWithErrors > 0
            ? t('budgetYear.planner.fixBeforeSaving', {
                count: categoriesWithErrors,
              })
            : pendingChanges > 0
              ? t('budgetYear.planner.pending', { count: pendingChanges })
              : ''}
        </Typography>
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button
          variant="contained"
          onClick={onSave}
          disabled={
            !config || categoriesWithErrors > 0 || saveRequest.isPending
          }
        >
          {t('budgetYear.planner.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const overlineSx = {
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: 'text.secondary',
} as const;

const StepTitle = ({
  step,
  children,
}: {
  step: number;
  children: ReactNode;
}) => (
  <Stack direction="row" alignItems="center" gap={1.25}>
    <Box
      aria-hidden="true"
      sx={(theme) => ({
        width: 22,
        height: 22,
        flexShrink: 0,
        display: 'grid',
        placeItems: 'center',
        borderRadius: '50%',
        fontSize: 12,
        fontWeight: 700,
        color: 'primary.main',
        bgcolor: alpha(theme.palette.primary.main, 0.14),
      })}
    >
      {step}
    </Box>
    <Typography component="h3" sx={{ fontSize: 14, fontWeight: 600 }}>
      {children}
    </Typography>
  </Stack>
);

const AccountRow = ({
  label,
  value,
  color,
  strong,
}: {
  label: ReactNode;
  value: ReactNode;
  color?: string;
  strong?: boolean;
}) => (
  <>
    <Box
      sx={{
        fontSize: 13,
        color: strong ? 'text.primary' : 'text.secondary',
        fontWeight: strong ? 600 : 400,
        minWidth: 0,
        display: 'flex',
        alignItems: 'center',
        gap: 0.75,
      }}
    >
      {label}
    </Box>
    <Box
      sx={{
        fontSize: strong ? 18 : 13,
        fontWeight: strong ? 700 : 600,
        textAlign: 'right',
        color: color ?? 'text.primary',
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: 'nowrap',
      }}
    >
      {value}
    </Box>
  </>
);

type EditorProps = {
  category: Category;
  plan: DraftPlan;
  account?: AnnualPlanCategory;
  available: number;
  moves: DraftMove[];
  yearBudget?: number;
  year: number;
  categories: Category[];
  categoryById: Map<string, Category>;
  errors: string[];
  showBack: boolean;
  onBack: () => void;
  onChange: (change: (plan: DraftPlan) => DraftPlan) => void;
  onJoinPlan: (id: string) => void;
  onRemove: () => void;
  onMove: (move: AnnualPlanMove) => void;
  onUndoMove: (key: number) => void;
};

const CategoryPlanEditor = ({
  category,
  plan,
  account,
  available,
  moves,
  yearBudget,
  year,
  categories,
  categoryById,
  errors,
  showBack,
  onBack,
  onChange,
  onJoinPlan,
  onRemove,
  onMove,
  onUndoMove,
}: EditorProps) => {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const money = (value: number) =>
    value < 0
      ? `−${formatNumberAsCurrency.invoke(Math.abs(value))}`
      : formatNumberAsCurrency.invoke(value);
  const signed = (value: number) =>
    `${value > 0 ? '+' : '−'} ${money(Math.abs(value))}`;
  const currencySymbol = useCurrencySymbol();
  const id = category.category_id.toString();
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [isEditingMargin, setEditingMargin] = useState(false);
  // The menu's focus trap pulls focus back from an input that mounts while
  // it is still open, which blurs and closes the input again. Open the input
  // only once the menu has finished closing.
  const editMarginAfterMenu = useRef(false);
  const [isMoveOpen, setMoveOpen] = useState(false);
  const mode = surplusMode(plan);
  const marginValid = isMoneyValid(plan.margin);
  const margin = marginValid ? parseMoney(plan.margin) : 0;
  const total = plan.routes.reduce(
    (sum, route) => sum + (Number(route.percent) || 0),
    0,
  );
  const rest = Math.max(0, 100 - total);
  const colors = segmentColors(theme);
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    day: 'numeric',
    month: 'short',
  });
  const nameOf = (categoryId: bigint | null) =>
    categoryId === null
      ? undefined
      : categoryById.get(categoryId.toString())?.name;

  const setMode = (next: SurplusMode) => {
    if (next === 'split') {
      onChange((current) => ({
        ...current,
        routes:
          current.routes.length > 0
            ? current.routes
            : [{ key: newKey(), destination: '', percent: '50' }],
      }));
      return;
    }
    onChange((current) => ({
      ...current,
      routes: [],
      keep: next === 'keep',
      ...(next === 'keep' && !current.inPlan
        ? { inPlan: true, margin: '0' }
        : {}),
    }));
  };

  const setRest = (keep: boolean) =>
    onChange((current) => ({
      ...current,
      keep,
      ...(keep && !current.inPlan ? { inPlan: true, margin: '0' } : {}),
    }));

  const updateRoute = (index: number, change: Partial<DraftRoute>) =>
    onChange((current) => ({
      ...current,
      routes: current.routes.map((route, routeIndex) =>
        routeIndex === index ? { ...route, ...change } : route,
      ),
    }));

  const segments = [
    ...plan.routes.map((route, index) => ({
      key: String(route.key),
      label: route.destination
        ? (categoryById.get(route.destination)?.name ?? '')
        : t('budgetYear.planner.surplus.pickDestination'),
      percent: Number(route.percent) || 0,
      color:
        total > 100
          ? theme.palette.error.main
          : ((route.destination &&
              categoryGradient(
                categoryById.get(route.destination)?.color_gradient,
              )) ??
            colors[index % colors.length]),
    })),
    ...(rest > 0
      ? [
          {
            key: 'rest',
            label: t('budgetYear.planner.surplus.restLabel'),
            percent: rest,
            color: alpha(theme.palette.text.primary, 0.28),
          },
        ]
      : []),
  ];
  const scale = Math.max(total, 100);
  const destinations = categories.filter(
    (other) => other.category_id.toString() !== id,
  );

  const marginField = (
    <TextField
      size="small"
      autoFocus
      value={plan.margin}
      error={!marginValid}
      // Selected on open, so typing replaces the current amount.
      onFocus={(event) => event.target.select()}
      onChange={(event) =>
        onChange((current) => ({ ...current, margin: event.target.value }))
      }
      onBlur={() => marginValid && setEditingMargin(false)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && marginValid) setEditingMargin(false);
      }}
      sx={{ width: 150 }}
      slotProps={{
        htmlInput: {
          inputMode: 'decimal',
          style: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
          'aria-label': t('budgetYear.planner.account.marginFor', {
            category: category.name,
          }),
        },
        input: {
          endAdornment: (
            <InputAdornment position="end">{currencySymbol}</InputAdornment>
          ),
        },
      }}
    />
  );

  return (
    <Stack gap={2.5} sx={{ p: 3, minWidth: 0 }}>
      <Stack direction="row" alignItems="center" gap={1.5}>
        {showBack && (
          <IconButton
            aria-label={t('budgetYear.planner.detail.back')}
            onClick={onBack}
            sx={{ ml: -1 }}
          >
            <ArrowBack />
          </IconButton>
        )}
        <CategoryTile
          iconKey={category.icon_key}
          colorGradient={category.color_gradient}
          color={theme.palette.primary.main}
        />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap sx={{ fontSize: 16, fontWeight: 700 }}>
            {category.name}
          </Typography>
          {yearBudget !== undefined && yearBudget > 0 && (
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
              {t('budgetYear.planner.detail.yearBudget', { year })}{' '}
              <Box
                component="b"
                sx={{ color: 'text.primary', fontWeight: 600 }}
              >
                {money(yearBudget)}
              </Box>
            </Typography>
          )}
        </Box>
        <Button
          onClick={onRemove}
          sx={{ color: 'text.secondary', textTransform: 'none' }}
        >
          {t('budgetYear.planner.detail.remove')}
        </Button>
      </Stack>

      <Stack gap={1}>
        <StepTitle step={1}>{t('budgetYear.planner.account.title')}</StepTitle>
        <Box
          sx={{
            ...yearCardSx(theme),
            px: 2,
            py: 1.5,
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) auto',
            alignItems: 'center',
            rowGap: 1,
            columnGap: 2,
          }}
        >
          {plan.inPlan ? (
            <>
              <Box sx={{ fontSize: 13 }}>
                {t('budgetYear.planner.account.margin')}
              </Box>
              {isEditingMargin || !marginValid ? (
                <Box sx={{ justifySelf: 'end' }}>{marginField}</Box>
              ) : (
                <Stack
                  direction="row"
                  alignItems="center"
                  justifyContent="flex-end"
                  gap={0.5}
                >
                  <Tooltip title={t('budgetYear.planner.account.edit')}>
                    <IconButton
                      size="small"
                      aria-label={t('budgetYear.planner.account.editFor', {
                        category: category.name,
                      })}
                      aria-haspopup="menu"
                      onClick={(event) => setMenuAnchor(event.currentTarget)}
                      sx={{ color: 'text.secondary' }}
                    >
                      <Edit sx={{ fontSize: 18 }} />
                    </IconButton>
                  </Tooltip>
                  <Typography
                    sx={{
                      fontSize: 14,
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {money(margin)}
                  </Typography>
                </Stack>
              )}
              {account && account.account.kept_surplus !== 0 && (
                <AccountRow
                  label={t('budgetYear.planner.account.kept')}
                  value={signed(account.account.kept_surplus)}
                  color={theme.palette.success.main}
                />
              )}
              {account && account.account.overspent !== 0 && (
                <AccountRow
                  label={t('budgetYear.planner.account.overspent')}
                  value={signed(-account.account.overspent)}
                  color={theme.palette.error.main}
                />
              )}
              {account && account.account.received !== 0 && (
                <AccountRow
                  label={t('budgetYear.planner.account.received')}
                  value={signed(account.account.received)}
                  color={theme.palette.success.main}
                />
              )}
              {account && account.account.this_month_remaining !== 0 && (
                <AccountRow
                  label={t('budgetYear.planner.account.thisMonth')}
                  value={signed(account.account.this_month_remaining)}
                />
              )}
              {moves.map((move) => {
                const amount = moveAmountFor(move, id);
                const other =
                  amount < 0
                    ? move.destination_category_id
                    : move.source_category_id;
                const otherCategory =
                  other === null
                    ? undefined
                    : categoryById.get(other.toString());
                return (
                  <AccountRow
                    key={move.key}
                    label={
                      <>
                        {amount < 0
                          ? other === null
                            ? t('budgetYear.planner.account.movedOut')
                            : t('budgetYear.planner.account.movedTo')
                          : t('budgetYear.planner.account.movedFrom')}
                        {otherCategory && (
                          <>
                            <CategoryIconBadge
                              iconKey={otherCategory.icon_key}
                              colorGradient={otherCategory.color_gradient}
                              size="small"
                            />
                            {nameOf(other)}
                          </>
                        )}
                        {move.move_id === undefined ? (
                          <Box
                            component="span"
                            sx={{
                              fontSize: 11,
                              fontWeight: 600,
                              px: 0.75,
                              borderRadius: 1,
                              color: 'primary.main',
                              bgcolor: alpha(theme.palette.primary.main, 0.14),
                            }}
                          >
                            {t('budgetYear.planner.account.notSaved')}
                          </Box>
                        ) : (
                          move.moved_timestamp !== undefined &&
                          move.moved_timestamp > 0 &&
                          t('budgetYear.planner.account.movedOn', {
                            date: dateFormat.format(
                              new Date(move.moved_timestamp * 1000),
                            ),
                          })
                        )}
                        {amount < 0 && (
                          <Tooltip
                            title={t('budgetYear.planner.account.undoMove')}
                          >
                            <IconButton
                              size="small"
                              aria-label={t(
                                'budgetYear.planner.account.undoMove',
                              )}
                              onClick={() => onUndoMove(move.key)}
                              sx={{ color: 'text.secondary', p: 0.25 }}
                            >
                              <Close sx={{ fontSize: 16 }} />
                            </IconButton>
                          </Tooltip>
                        )}
                      </>
                    }
                    value={signed(amount)}
                  />
                );
              })}
              <Divider sx={{ gridColumn: '1 / -1' }} />
              <AccountRow
                label={t('budgetYear.planner.account.available')}
                value={money(available)}
                color={available < 0 ? theme.palette.error.main : undefined}
                strong
              />
              {available < 0 && (
                <Typography
                  sx={{
                    gridColumn: '1 / -1',
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'error.main',
                  }}
                >
                  {t('budgetYear.planner.account.over', {
                    amount: money(Math.abs(available)),
                  })}
                </Typography>
              )}
              {!account && (
                <Typography
                  sx={{
                    gridColumn: '1 / -1',
                    fontSize: 12,
                    color: 'text.secondary',
                  }}
                >
                  {t('budgetYear.planner.account.afterSave')}
                </Typography>
              )}
            </>
          ) : (
            <>
              <Typography
                sx={{ fontSize: 13, color: 'text.secondary', minWidth: 0 }}
              >
                {t('budgetYear.planner.account.noMargin')}
              </Typography>
              <Button
                variant="outlined"
                size="small"
                onClick={() => {
                  onChange((current) => ({
                    ...current,
                    inPlan: true,
                    margin: '0',
                  }));
                  setEditingMargin(true);
                }}
              >
                {t('budgetYear.planner.account.setMargin')}
              </Button>
            </>
          )}
        </Box>
        <Menu
          anchorEl={menuAnchor}
          open={Boolean(menuAnchor)}
          onClose={() => setMenuAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{
            paper: { sx: { maxWidth: 320 } },
            transition: {
              onExited: () => {
                if (editMarginAfterMenu.current) {
                  editMarginAfterMenu.current = false;
                  setEditingMargin(true);
                }
              },
            },
          }}
        >
          <MenuItem
            onClick={() => {
              editMarginAfterMenu.current = true;
              setMenuAnchor(null);
            }}
            sx={{ alignItems: 'flex-start', whiteSpace: 'normal' }}
          >
            <ListItemIcon sx={{ mt: 0.5 }}>
              <Edit fontSize="small" />
            </ListItemIcon>
            <ListItemText
              primary={t('budgetYear.planner.account.changeValue')}
              secondary={t('budgetYear.planner.account.changeValueHelp')}
            />
          </MenuItem>
          <MenuItem
            disabled={available <= 0}
            onClick={() => {
              setMenuAnchor(null);
              setMoveOpen(true);
            }}
            sx={{ alignItems: 'flex-start', whiteSpace: 'normal' }}
          >
            <ListItemIcon sx={{ mt: 0.5 }}>
              <SwapHoriz fontSize="small" />
            </ListItemIcon>
            <ListItemText
              primary={t('budgetYear.planner.account.move')}
              secondary={t('budgetYear.planner.account.moveHelp')}
            />
          </MenuItem>
        </Menu>
        <MoveDialog
          open={isMoveOpen}
          category={category}
          available={available}
          destinations={destinations}
          onClose={() => setMoveOpen(false)}
          onMove={(destination, amount) => {
            onMove({
              source_category_id: category.category_id,
              destination_category_id:
                destination === null ? null : BigInt(destination),
              amount,
            });
            setMoveOpen(false);
          }}
        />
      </Stack>

      <Stack gap={1.25}>
        <StepTitle step={2}>{t('budgetYear.planner.surplus.title')}</StepTitle>
        <ToggleButtonGroup
          exclusive
          size="small"
          color="primary"
          value={mode}
          onChange={(_, value: SurplusMode | null) => value && setMode(value)}
          sx={{
            flexWrap: 'wrap',
            '& .MuiToggleButton-root': { textTransform: 'none', px: 1.75 },
          }}
        >
          <ToggleButton value="keep">
            {t('budgetYear.planner.surplus.keep')}
          </ToggleButton>
          <ToggleButton value="leave">
            {t('budgetYear.planner.surplus.leave')}
          </ToggleButton>
          <ToggleButton value="split">
            {t('budgetYear.planner.surplus.split')}
          </ToggleButton>
        </ToggleButtonGroup>

        {mode === 'split' && (
          <Stack gap={1.5} sx={{ ...yearCardSx(theme), px: 2, py: 1.75 }}>
            <Box>
              <Stack
                direction="row"
                aria-hidden="true"
                sx={{
                  height: 10,
                  gap: '2px',
                  borderRadius: 5,
                  overflow: 'hidden',
                  bgcolor: alpha(theme.palette.text.primary, 0.1),
                }}
              >
                {segments.map((segment) => (
                  <Box
                    key={segment.key}
                    sx={{
                      width: `${(segment.percent / scale) * 100}%`,
                      background: segment.color,
                    }}
                  />
                ))}
              </Stack>
              <Stack
                direction="row"
                flexWrap="wrap"
                columnGap={1.75}
                rowGap={0.5}
                mt={1}
              >
                {segments.map((segment) => (
                  <Stack
                    key={segment.key}
                    direction="row"
                    alignItems="center"
                    gap={0.75}
                    sx={{ fontSize: 12, color: 'text.secondary' }}
                  >
                    <Box
                      sx={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        background: segment.color,
                      }}
                    />
                    {segment.label}
                    <Box
                      component="b"
                      sx={{
                        color: 'text.primary',
                        fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {segment.percent}%
                    </Box>
                  </Stack>
                ))}
              </Stack>
            </Box>

            {plan.routes.map((route, index) => (
              <Box
                key={route.key}
                sx={{
                  display: 'grid',
                  gridTemplateColumns: '20px minmax(0, 1fr) 104px auto',
                  alignItems: 'center',
                  gap: 1,
                }}
              >
                <SubdirectoryArrowRight
                  sx={{ fontSize: 20, color: 'primary.main' }}
                />
                <CategoryAutocomplete
                  size="small"
                  value={route.destination}
                  error={route.destination === ''}
                  options={destinations.map(categoryOption)}
                  placeholder={t('budgetYear.planner.surplus.pickDestination')}
                  ariaLabel={t('budgetYear.planner.surplus.destination')}
                  onChange={(value) => {
                    updateRoute(index, { destination: value });
                    onJoinPlan(value);
                  }}
                />
                <TextField
                  size="small"
                  value={route.percent}
                  error={isPercentInvalid(route) || total > 100}
                  onChange={(event) =>
                    updateRoute(index, { percent: event.target.value })
                  }
                  slotProps={{
                    htmlInput: {
                      inputMode: 'numeric',
                      style: {
                        textAlign: 'right',
                        fontVariantNumeric: 'tabular-nums',
                      },
                      'aria-label': t('budgetYear.planner.surplus.percentFor', {
                        category: category.name,
                      }),
                    },
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">%</InputAdornment>
                      ),
                    },
                  }}
                />
                <Tooltip title={t('budgetYear.planner.surplus.remove')}>
                  <IconButton
                    aria-label={t('budgetYear.planner.surplus.remove')}
                    onClick={() =>
                      onChange((current) => ({
                        ...current,
                        routes: current.routes.filter(
                          (_, routeIndex) => routeIndex !== index,
                        ),
                      }))
                    }
                    sx={{ color: 'text.secondary' }}
                  >
                    <Close fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            ))}
            <Box pl={2.5}>
              <Button
                size="small"
                startIcon={<Add />}
                disabled={total >= 100}
                onClick={() =>
                  onChange((current) => ({
                    ...current,
                    routes: [
                      ...current.routes,
                      {
                        key: newKey(),
                        destination: '',
                        percent: String(Math.max(1, rest)),
                      },
                    ],
                  }))
                }
                sx={{ textTransform: 'none' }}
              >
                {t('budgetYear.planner.surplus.add')}
              </Button>
            </Box>
            {rest > 0 && (
              <>
                <Divider />
                <Stack
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  flexWrap="wrap"
                  gap={1}
                >
                  <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                    {t('budgetYear.planner.surplus.rest', { percent: rest })}
                  </Typography>
                  <ToggleButtonGroup
                    exclusive
                    size="small"
                    color="primary"
                    value={plan.inPlan && plan.keep ? 'keep' : 'leave'}
                    onChange={(_, value: 'keep' | 'leave' | null) =>
                      value && setRest(value === 'keep')
                    }
                    sx={{
                      '& .MuiToggleButton-root': {
                        textTransform: 'none',
                        px: 1.75,
                      },
                    }}
                  >
                    <ToggleButton value="keep">
                      {t('budgetYear.planner.surplus.keep')}
                    </ToggleButton>
                    <ToggleButton value="leave">
                      {t('budgetYear.planner.surplus.leave')}
                    </ToggleButton>
                  </ToggleButtonGroup>
                </Stack>
              </>
            )}
          </Stack>
        )}
        {errors.map((error) => (
          <Typography key={error} sx={{ fontSize: 12, color: 'error.main' }}>
            {error}
          </Typography>
        ))}
        <Stack
          direction="row"
          gap={1}
          sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.5 }}
        >
          <InfoOutlined sx={{ fontSize: 16, mt: 0.125 }} />
          <span>{t('budgetYear.planner.surplus.note')}</span>
        </Stack>
      </Stack>
    </Stack>
  );
};

/** The dialogs keep the theme's blue: a light lift instead of MUI's grey elevation overlay. */
const planPaperSx = (theme: Theme) =>
  theme.palette.mode === 'dark'
    ? {
        backgroundImage: `linear-gradient(${alpha('#ffffff', 0.07)}, ${alpha('#ffffff', 0.07)})`,
      }
    : {};

type CategoryOption = { id: string; name: string; category?: Category };

const categoryOption = (category: Category): CategoryOption => ({
  id: category.category_id.toString(),
  name: category.name,
  category,
});

const OptionIcon = ({ option }: { option: CategoryOption }) =>
  option.category ? (
    <CategoryIconBadge
      iconKey={option.category.icon_key}
      colorGradient={option.category.color_gradient}
      size="small"
    />
  ) : (
    <Logout sx={{ fontSize: 20, color: 'primary.main', mx: '2px' }} />
  );

/** A category picker you can type in, since there can be many categories. */
const CategoryAutocomplete = ({
  value,
  options,
  onChange,
  label,
  placeholder,
  ariaLabel,
  error,
  size,
}: {
  value: string;
  options: CategoryOption[];
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  ariaLabel?: string;
  error?: boolean;
  size?: 'small' | 'medium';
}) => {
  const { t } = useTranslation();
  const selected = options.find((option) => option.id === value) ?? null;
  return (
    <Autocomplete
      size={size}
      fullWidth
      autoHighlight
      options={options}
      value={selected}
      onChange={(_event, option) => onChange(option?.id ?? '')}
      getOptionLabel={(option) => option.name}
      isOptionEqualToValue={(option, other) => option.id === other.id}
      noOptionsText={t('budgetYear.noMatches')}
      renderOption={(props, option) => {
        const { key, ...rest } = props;
        return (
          <Box component="li" key={key} {...rest} sx={{ gap: 1 }}>
            <OptionIcon option={option} />
            {option.name}
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder={placeholder}
          error={error}
          slotProps={{
            input: {
              ...params.InputProps,
              startAdornment: selected ? (
                <InputAdornment position="start" sx={{ ml: 0.5, mr: 0 }}>
                  <OptionIcon option={selected} />
                </InputAdornment>
              ) : undefined,
            },
            htmlInput: { ...params.inputProps, 'aria-label': ariaLabel },
          }}
        />
      )}
    />
  );
};

const MoveDialog = ({
  open,
  category,
  available,
  destinations,
  onClose,
  onMove,
}: {
  open: boolean;
  category: Category;
  available: number;
  destinations: Category[];
  onClose: () => void;
  onMove: (destination: string | null, amount: number) => void;
}) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const currencySymbol = useCurrencySymbol();
  const [amount, setAmount] = useState('');
  const [destination, setDestination] = useState('');

  useEffect(() => {
    if (!open) return;
    setAmount('');
    setDestination('');
  }, [open]);

  const value = parseMoney(amount);
  const amountValid =
    amount.trim() !== '' &&
    isMoneyValid(amount) &&
    value > 0 &&
    value <= available + 0.0001;
  const canMove = amountValid && destination !== '';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="year-plan-move-title"
      slotProps={{ paper: { sx: planPaperSx(theme) } }}
    >
      <DialogHeader
        id="year-plan-move-title"
        title={t('budgetYear.planner.moveDialog.title', {
          category: category.name,
        })}
        subtitle={t('budgetYear.planner.moveDialog.available', {
          amount: formatNumberAsCurrency.invoke(available),
        })}
      />
      <DialogContent sx={{ pt: 0 }}>
        <Stack gap={2} sx={{ pt: 0.5 }}>
          <TextField
            autoFocus
            label={t('budgetYear.planner.moveDialog.amount')}
            value={amount}
            error={amount.trim() !== '' && !amountValid}
            helperText={
              amount.trim() !== '' && !amountValid
                ? t('budgetYear.planner.moveDialog.invalid')
                : ' '
            }
            onChange={(event) => setAmount(event.target.value)}
            slotProps={{
              htmlInput: {
                inputMode: 'decimal',
                style: { fontVariantNumeric: 'tabular-nums' },
              },
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    {currencySymbol}
                  </InputAdornment>
                ),
              },
            }}
          />
          <CategoryAutocomplete
            label={t('budgetYear.planner.moveDialog.destination')}
            value={destination}
            options={[
              {
                id: 'out',
                name: t('budgetYear.planner.moveDialog.outOfBudget'),
              },
              ...destinations.map(categoryOption),
            ]}
            onChange={setDestination}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button
          variant="contained"
          disabled={!canMove}
          onClick={() =>
            onMove(destination === 'out' ? null : destination, value)
          }
        >
          {t('budgetYear.planner.moveDialog.confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default YearPlanDialog;
