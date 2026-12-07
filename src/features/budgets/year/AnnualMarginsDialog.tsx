import {
  Add,
  Close,
  History,
  InfoOutlined,
  Search,
  Tune,
} from '@mui/icons-material';
import {
  Alert,
  alpha,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { AxiosError } from 'axios';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useUserData } from '../../../providers/UserProvider.tsx';
import {
  useGetAnnualPlanConfig,
  useSaveAnnualPlanConfig,
} from '../../../services/budget/budgetHooks.ts';
import { useGetCategories } from '../../../services/category/CategoryHooks.tsx';
import CategoryIconBadge from '../../../services/category/CategoryIconBadge.tsx';
import { CategoryStatus } from '../../../services/category/categoryServices.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import {
  AccentStat,
  CategoryTile,
  categoryAccentSx,
  categoryGradient,
  DialogHero,
  yearCardSx,
} from './AnnualPlanBlocks.tsx';

type Props = {
  year: number;
  open: boolean;
  onClose: () => void;
  /** What the monthly budgets plan for the whole year, per category id, shown next to each margin. */
  yearBudgets?: Map<string, number>;
};

type DraftEntry = { enabled: boolean; margin: string };

const MONEY_PATTERN = /^\d+(?:[.,]\d{1,2})?$/;

const normalizeText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

const parseMargin = (value: string) =>
  Number((value.trim() || '0').replace(',', '.'));

const useCurrencySymbol = () => {
  const { userSessionData } = useUserData();
  const currency = userSessionData?.currency ?? 'EUR';
  return (
    Intl.NumberFormat('en', { style: 'currency', currency })
      .formatToParts(0)
      .find((part) => part.type === 'currency')?.value ?? currency
  );
};

const AnnualMarginsDialog = ({ year, open, onClose, yearBudgets }: Props) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const currencySymbol = useCurrencySymbol();
  const configRequest = useGetAnnualPlanConfig(year, open);
  const categoriesRequest = useGetCategories();
  const saveRequest = useSaveAnnualPlanConfig();
  const [draft, setDraft] = useState<Record<string, DraftEntry>>({});
  const [query, setQuery] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const config = configRequest.data;

  useEffect(() => {
    if (!open || !config) return;
    const next: Record<string, DraftEntry> = {};
    for (const plan of config.plans) {
      next[plan.category_id.toString()] = {
        enabled: true,
        margin: String(plan.margin),
      };
    }
    setDraft(next);
    setSaveError(null);
    setQuery('');
  }, [open, config]);

  const budgetCategories = useMemo(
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

  const tracked = budgetCategories.filter(
    (category) => draft[category.category_id.toString()]?.enabled,
  );
  const untracked = useMemo(() => {
    const normalizedQuery = normalizeText(query.trim());
    return budgetCategories.filter(
      (category) =>
        !draft[category.category_id.toString()]?.enabled &&
        (!normalizedQuery ||
          normalizeText(category.name).includes(normalizedQuery)),
    );
  }, [budgetCategories, draft, query]);
  const untrackedCount = budgetCategories.length - tracked.length;

  const invalidIds = Object.entries(draft)
    .filter(
      ([, entry]) =>
        entry.enabled && !MONEY_PATTERN.test(entry.margin.trim() || '0'),
    )
    .map(([id]) => id);

  const totalMargin = tracked.reduce((sum, category) => {
    const entry = draft[category.category_id.toString()];
    const margin = entry ? parseMargin(entry.margin) : 0;
    return Number.isFinite(margin) ? sum + margin : sum;
  }, 0);

  const pendingChanges = useMemo(() => {
    if (!config) return 0;
    const saved = new Map(
      config.plans.map((plan) => [plan.category_id.toString(), plan.margin]),
    );
    const ids = new Set([...saved.keys(), ...Object.keys(draft)]);
    let count = 0;
    for (const id of ids) {
      const entry = draft[id];
      const isTracked = Boolean(entry?.enabled);
      if (isTracked !== saved.has(id)) {
        count += 1;
      } else if (
        isTracked &&
        entry &&
        parseMargin(entry.margin) !== Number(saved.get(id))
      ) {
        count += 1;
      }
    }
    return count;
  }, [config, draft]);

  const updateEntry = (categoryId: string, change: Partial<DraftEntry>) => {
    setDraft((current) => ({
      ...current,
      [categoryId]: {
        enabled: current[categoryId]?.enabled ?? false,
        margin: current[categoryId]?.margin ?? '0',
        ...change,
      },
    }));
  };

  const onSave = () => {
    if (!config || invalidIds.length > 0) return;
    const plans = Object.entries(draft)
      .filter(([, entry]) => entry.enabled)
      .map(([categoryId, entry]) => ({
        category_id: BigInt(categoryId),
        margin: parseMargin(entry.margin),
      }));
    const plannedIds = new Set(
      plans.map((plan) => plan.category_id.toString()),
    );
    // Surplus routes are edited elsewhere. Any budget category can send its leftovers, so keep
    // every route whose destination still has annual planning.
    const routes = config.routes.filter((route) =>
      plannedIds.has(route.destination_category_id.toString()),
    );
    setSaveError(null);
    saveRequest.mutate(
      { year, version: config.version, plans, routes },
      {
        onSuccess: onClose,
        onError: (error) => {
          const status = (error as AxiosError)?.response?.status;
          setSaveError(
            status === 409
              ? t('budgetYear.margins.conflict')
              : t('common.somethingWentWrongTryAgain'),
          );
          if (status === 409) void configRequest.refetch();
        },
      },
    );
  };

  const isLoading = configRequest.isLoading || categoriesRequest.isLoading;
  const accent = theme.palette.primary.main;
  const marginShares = tracked
    .map((category) => {
      const id = category.category_id.toString();
      const value = parseMargin(draft[id]?.margin ?? '0');
      return { category, value: Number.isFinite(value) ? value : 0 };
    })
    .filter((item) => item.value > 0);
  const sharesTotal = marginShares.reduce((sum, item) => sum + item.value, 0);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="annual-margins-title"
    >
      <DialogHero
        id="annual-margins-title"
        title={t('budgetYear.margins.title', { year })}
        subtitle={t('budgetYear.margins.subtitle')}
        icon={<Tune />}
        color={accent}
        actions={
          <>
            <Tooltip title={t('budgetYear.margins.help')}>
              <IconButton
                aria-label={t('budgetYear.margins.help')}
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
              sx={{ color: 'text.secondary', mr: -1 }}
            >
              <Close />
            </IconButton>
          </>
        }
      />

      <DialogContent sx={{ pt: 0 }}>
        <Stack gap={2}>
          <Collapse in={showHelp}>
            <Stack
              direction="row"
              gap={1.25}
              sx={{
                fontSize: 13,
                lineHeight: 1.5,
                color: 'text.secondary',
                bgcolor: alpha(theme.palette.info.main, 0.08),
                border: '1px solid',
                borderColor: alpha(theme.palette.info.main, 0.24),
                borderRadius: 2,
                p: 1.5,
              }}
            >
              <InfoOutlined
                sx={{ fontSize: 18, color: 'info.main', mt: 0.125 }}
              />
              <span>{t('budgetYear.margins.description')}</span>
            </Stack>
          </Collapse>
          {config?.inherited && config.inherited_from_year && (
            <Alert severity="info" icon={<History fontSize="small" />}>
              {t('budgetYear.margins.inherited', {
                fromYear: config.inherited_from_year,
                year,
              })}
            </Alert>
          )}
          {saveError && <Alert severity="error">{saveError}</Alert>}

          {isLoading && (
            <Box display="flex" justifyContent="center" py={3}>
              <CircularProgress size={28} />
            </Box>
          )}

          {!isLoading && (
            <>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 1.5,
                }}
              >
                <AccentStat
                  label={t('budgetYear.margins.trackedCount')}
                  value={tracked.length}
                  color={accent}
                />
                <AccentStat
                  label={t('budgetYear.margins.totalMargin')}
                  value={formatNumberAsCurrency.invoke(totalMargin)}
                  color={theme.palette.success.main}
                >
                  {sharesTotal > 0 && (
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
                          title={`${category.name} · ${formatNumberAsCurrency.invoke(value)}`}
                        >
                          <Box
                            sx={{
                              width: `${(value / sharesTotal) * 100}%`,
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
              </Box>

              <Stack gap={1}>
                <Stack direction="row" alignItems="center" gap={1}>
                  <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
                    {t('budgetYear.margins.trackedTitle')}
                  </Typography>
                  {tracked.length > 0 && (
                    <Box
                      component="span"
                      sx={{
                        px: 0.75,
                        borderRadius: 1,
                        fontSize: 11,
                        fontWeight: 700,
                        lineHeight: '18px',
                        color: accent,
                        bgcolor: alpha(accent, 0.14),
                      }}
                    >
                      {tracked.length}
                    </Box>
                  )}
                </Stack>
                {tracked.length === 0 && (
                  <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                    {t('budgetYear.margins.noneTracked')}
                  </Typography>
                )}
                {tracked.map((category) => {
                  const id = category.category_id.toString();
                  const entry = draft[id];
                  const invalid = invalidIds.includes(id);
                  const budget = yearBudgets?.get(id);
                  return (
                    <Box
                      key={id}
                      sx={{
                        ...yearCardSx(theme),
                        ...categoryAccentSx(category.color_gradient),
                        display: 'grid',
                        gridTemplateColumns: {
                          xs: 'minmax(0, 1fr) 112px auto',
                          sm: 'minmax(0, 1fr) 140px auto',
                        },
                        alignItems: 'center',
                        gap: 1.5,
                        pl: 2,
                        pr: 1,
                        py: 1.25,
                        ...(invalid ? { borderColor: 'error.main' } : {}),
                      }}
                    >
                      <Stack
                        direction="row"
                        alignItems="center"
                        gap={1.5}
                        minWidth={0}
                      >
                        <CategoryTile
                          iconKey={category.icon_key}
                          colorGradient={category.color_gradient}
                          color={theme.palette.primary.main}
                        />
                        <Box minWidth={0}>
                          <Typography
                            noWrap
                            sx={{ fontSize: 14, fontWeight: 600 }}
                          >
                            {category.name}
                          </Typography>
                          {budget !== undefined && budget > 0 && (
                            <Typography
                              noWrap
                              sx={{
                                fontSize: 12,
                                color: 'text.secondary',
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {t('budgetYear.margins.yearBudget', {
                                amount: formatNumberAsCurrency.invoke(budget),
                              })}
                            </Typography>
                          )}
                        </Box>
                      </Stack>
                      <TextField
                        size="small"
                        value={entry?.margin ?? '0'}
                        onChange={(event) =>
                          updateEntry(id, { margin: event.target.value })
                        }
                        error={invalid}
                        slotProps={{
                          htmlInput: {
                            inputMode: 'decimal',
                            style: {
                              textAlign: 'right',
                              fontVariantNumeric: 'tabular-nums',
                            },
                            'aria-label': t('budgetYear.margins.marginFor', {
                              category: category.name,
                            }),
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
                      <Tooltip title={t('budgetYear.margins.untrack')}>
                        <IconButton
                          aria-label={t('budgetYear.margins.untrackCategory', {
                            category: category.name,
                          })}
                          onClick={() => updateEntry(id, { enabled: false })}
                          sx={{ color: 'text.secondary' }}
                        >
                          <Close fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  );
                })}
                {invalidIds.length > 0 && (
                  <Typography sx={{ fontSize: 12, color: 'error.main' }}>
                    {t('budgetYear.margins.invalid')}
                  </Typography>
                )}
              </Stack>

              {untrackedCount > 0 && (
                <Stack gap={1}>
                  <Stack
                    direction="row"
                    alignItems="baseline"
                    justifyContent="space-between"
                    gap={1}
                  >
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
                      {t('budgetYear.margins.addTitle')}
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                      {t('budgetYear.margins.untrackedCount', {
                        count: untrackedCount,
                      })}
                    </Typography>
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
                    {untracked.map((category) => {
                      const id = category.category_id.toString();
                      return (
                        <ButtonBase
                          key={id}
                          aria-label={t('budgetYear.margins.enableFor', {
                            category: category.name,
                          })}
                          onClick={() =>
                            updateEntry(id, {
                              enabled: true,
                              margin: draft[id]?.margin ?? '0',
                            })
                          }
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
                            transition:
                              'border-color 150ms, background-color 150ms',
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
                    {untracked.length === 0 && (
                      <Typography
                        sx={{ fontSize: 13, color: 'text.secondary' }}
                      >
                        {t('budgetYear.noMatches')}
                      </Typography>
                    )}
                  </Stack>
                </Stack>
              )}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions
        sx={{
          px: 3,
          py: 1.5,
          borderTop: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Typography sx={{ flex: 1, fontSize: 12, color: 'text.secondary' }}>
          {pendingChanges > 0
            ? t('budgetYear.margins.pending', { count: pendingChanges })
            : ''}
        </Typography>
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button
          variant="contained"
          onClick={onSave}
          disabled={!config || invalidIds.length > 0 || saveRequest.isPending}
        >
          {t('budgetYear.margins.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AnnualMarginsDialog;
