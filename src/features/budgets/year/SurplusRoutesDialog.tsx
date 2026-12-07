import {
  Add,
  CallSplit,
  Close,
  DeleteOutline,
  ExpandMore,
  History,
  InfoOutlined,
  SubdirectoryArrowRight,
} from '@mui/icons-material';
import {
  Alert,
  alpha,
  Autocomplete,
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
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
import type { AxiosError } from 'axios';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useGetAnnualPlanConfig,
  useSaveAnnualPlanConfig,
} from '../../../services/budget/budgetHooks.ts';
import { useGetCategories } from '../../../services/category/CategoryHooks.tsx';
import CategoryIconBadge from '../../../services/category/CategoryIconBadge.tsx';
import { CategoryStatus } from '../../../services/category/categoryServices.ts';
import {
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
};

type DraftRoute = { key: number; destination: string; percent: string };

const PERCENT_PATTERN = /^\d{1,3}$/;
const RULE_KEYS = ['closedMonths', 'withMargin', 'withoutMargin', 'receivers'];

let nextKey = 0;
const newKey = () => {
  nextKey += 1;
  return nextKey;
};

const segmentColors = (theme: Theme) => [
  theme.palette.primary.main,
  theme.palette.secondary.main,
  theme.palette.info.main,
  theme.palette.warning.main,
  theme.palette.success.main,
];

const SurplusRoutesDialog = ({ year, open, onClose }: Props) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const configRequest = useGetAnnualPlanConfig(year, open);
  const categoriesRequest = useGetCategories();
  const saveRequest = useSaveAnnualPlanConfig();
  const [draft, setDraft] = useState<Record<string, DraftRoute[]>>({});
  const [addedSources, setAddedSources] = useState<string[]>([]);
  const [isPickingSource, setPickingSource] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const config = configRequest.data;
  const plannedIds = useMemo(
    () =>
      new Set((config?.plans ?? []).map((plan) => plan.category_id.toString())),
    [config],
  );

  useEffect(() => {
    if (!open || !config) return;
    const next: Record<string, DraftRoute[]> = {};
    for (const route of config.routes) {
      const source = route.source_category_id.toString();
      next[source] = [
        ...(next[source] ?? []),
        {
          key: newKey(),
          destination: route.destination_category_id.toString(),
          percent: String(route.percent),
        },
      ];
    }
    setDraft(next);
    setAddedSources([]);
    setPickingSource(false);
    setSaveError(null);
  }, [open, config]);

  // Any budget category can send its leftovers; a destination needs annual planning and gets a margin of 0 if it has none.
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

  /** Sources with at least one route, plus the ones added while editing, in the order they were added. */
  const sourceIds = useMemo(() => {
    const configured = eligibleCategories
      .map((category) => category.category_id.toString())
      .filter(
        (id) => (draft[id]?.length ?? 0) > 0 && !addedSources.includes(id),
      );
    return [...configured, ...addedSources];
  }, [eligibleCategories, draft, addedSources]);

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

  /** Destinations of the routes being edited: they need annual planning to hold what they receive. */
  const destinationIds = useMemo(() => {
    const ids = new Set<string>();
    for (const routes of Object.values(draft)) {
      for (const route of routes) {
        if (route.destination) ids.add(route.destination);
      }
    }
    return ids;
  }, [draft]);

  const totalPercent = (sourceId: string) =>
    (draft[sourceId] ?? []).reduce(
      (sum, route) => sum + (Number(route.percent) || 0),
      0,
    );

  const isPercentInvalid = (route: DraftRoute) =>
    !PERCENT_PATTERN.test(route.percent.trim()) ||
    Number(route.percent) < 1 ||
    Number(route.percent) > 100;

  const sourceErrors = (sourceId: string) => {
    const routes = draft[sourceId] ?? [];
    const errors: string[] = [];
    if (routes.some(isPercentInvalid)) {
      errors.push(t('budgetYear.routes.errors.percent'));
    }
    if (routes.some((route) => route.destination === '')) {
      errors.push(t('budgetYear.routes.errors.destination'));
    }
    const destinations = routes
      .map((route) => route.destination)
      .filter((destination) => destination !== '');
    if (new Set(destinations).size !== destinations.length) {
      errors.push(t('budgetYear.routes.errors.duplicate'));
    }
    if (totalPercent(sourceId) > 100) {
      errors.push(t('budgetYear.routes.errors.total'));
    }
    return errors;
  };

  const sourcesWithErrors = eligibleCategories.filter(
    (category) => sourceErrors(category.category_id.toString()).length > 0,
  ).length;

  const updateRoutes = (
    sourceId: string,
    change: (routes: DraftRoute[]) => DraftRoute[],
  ) => {
    setDraft((current) => ({
      ...current,
      [sourceId]: change(current[sourceId] ?? []),
    }));
  };

  const addSource = (sourceId: string) => {
    setAddedSources((current) => [...current, sourceId]);
    updateRoutes(sourceId, (current) =>
      current.length > 0
        ? current
        : [{ key: newKey(), destination: '', percent: '100' }],
    );
    setPickingSource(false);
  };

  const removeSource = (sourceId: string) => {
    updateRoutes(sourceId, () => []);
    setAddedSources((current) => current.filter((id) => id !== sourceId));
  };

  const onSave = () => {
    if (!config || sourcesWithErrors > 0) return;
    const eligibleIds = new Set(categoryById.keys());
    const plans = [
      ...config.plans,
      ...[...destinationIds]
        .filter((id) => !plannedIds.has(id))
        .map((id) => ({ category_id: BigInt(id), margin: 0 })),
    ];
    const routes = Object.entries(draft)
      .filter(([sourceId]) => eligibleIds.has(sourceId))
      .flatMap(([sourceId, sourceRoutes]) =>
        sourceRoutes.map((route) => ({
          source_category_id: BigInt(sourceId),
          destination_category_id: BigInt(route.destination),
          percent: Number(route.percent),
        })),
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
  const pickableSources = eligibleCategories.filter(
    (category) => !sourceIds.includes(category.category_id.toString()),
  );
  const colors = segmentColors(theme);
  const accent = theme.palette.secondary.main;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="surplus-routes-title"
    >
      <DialogHero
        id="surplus-routes-title"
        title={t('budgetYear.routes.title', { year })}
        subtitle={t('budgetYear.routes.subtitle')}
        icon={<CallSplit />}
        color={accent}
        actions={
          <IconButton
            aria-label={t('common.close')}
            onClick={onClose}
            sx={{ color: 'text.secondary', mr: -1 }}
          >
            <Close />
          </IconButton>
        }
      />

      <DialogContent sx={{ pt: 0 }}>
        <Stack gap={1.5}>
          <Box
            sx={{
              border: '1px solid',
              borderColor: alpha(theme.palette.info.main, 0.24),
              bgcolor: alpha(theme.palette.info.main, 0.06),
              borderRadius: 2,
              overflow: 'hidden',
            }}
          >
            <ButtonBase
              onClick={() => setShowRules((value) => !value)}
              aria-expanded={showRules}
              sx={{
                width: '100%',
                justifyContent: 'flex-start',
                gap: 1.25,
                px: 1.75,
                height: 44,
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              <InfoOutlined sx={{ fontSize: 18, color: 'info.main' }} />
              <Box component="span" sx={{ flex: 1, textAlign: 'left' }}>
                {t('budgetYear.routes.howItWorks')}
              </Box>
              <ExpandMore
                sx={{
                  fontSize: 20,
                  color: 'text.secondary',
                  transform: showRules ? 'rotate(180deg)' : 'none',
                  transition: 'transform 180ms',
                }}
              />
            </ButtonBase>
            <Collapse in={showRules}>
              <Box
                component="ol"
                sx={{
                  m: 0,
                  px: 1.75,
                  pb: 1.75,
                  listStyle: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1,
                  fontSize: 12,
                  lineHeight: 1.5,
                  color: 'text.secondary',
                }}
              >
                {RULE_KEYS.map((key, index) => (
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
                    <span>{t(`budgetYear.routes.rules.${key}`)}</span>
                  </Stack>
                ))}
              </Box>
            </Collapse>
          </Box>

          {config?.inherited && config.inherited_from_year && (
            <Alert severity="info" icon={<History fontSize="small" />}>
              {t('budgetYear.routes.inherited', {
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

          {!isLoading && sourceIds.length === 0 && (
            <Stack
              alignItems="center"
              gap={1.5}
              sx={{
                py: 3,
                px: 2,
                textAlign: 'center',
                borderRadius: 2,
                border: '1px dashed',
                borderColor: alpha(accent, 0.4),
                background: `radial-gradient(circle at 50% 0%, ${alpha(accent, 0.14)}, transparent 70%)`,
              }}
            >
              <Stack
                direction="row"
                alignItems="center"
                gap={1}
                aria-hidden="true"
              >
                <Box
                  sx={{
                    width: 40,
                    height: 40,
                    display: 'grid',
                    placeItems: 'center',
                    borderRadius: 1.5,
                    color: accent,
                    bgcolor: alpha(accent, 0.16),
                  }}
                >
                  <CallSplit sx={{ transform: 'rotate(90deg)' }} />
                </Box>
                <Stack gap={0.5}>
                  {[colors[0], colors[2]].map((color, index) => (
                    <Box
                      key={color}
                      sx={{
                        width: index === 0 ? 56 : 36,
                        height: 8,
                        borderRadius: 4,
                        bgcolor: color,
                      }}
                    />
                  ))}
                </Stack>
              </Stack>
              <Typography sx={{ fontSize: 14, fontWeight: 600 }}>
                {t('budgetYear.routes.empty')}
              </Typography>
              {pickableSources.length > 0 && !isPickingSource && (
                <Button
                  variant="contained"
                  color="secondary"
                  disableElevation
                  startIcon={<Add />}
                  onClick={() => setPickingSource(true)}
                >
                  {t('budgetYear.routes.addSource')}
                </Button>
              )}
            </Stack>
          )}

          {!isLoading &&
            sourceIds.map((sourceId) => {
              const category = categoryById.get(sourceId);
              if (!category) return null;
              const routes = draft[sourceId] ?? [];
              const errors = sourceErrors(sourceId);
              const total = totalPercent(sourceId);
              const keeps = Math.max(0, 100 - total);
              const isPlanned = plannedIds.has(sourceId);
              const joinsWithZeroMargin =
                destinationIds.has(sourceId) && !isPlanned;
              const keepsInCategory = isPlanned || joinsWithZeroMargin;
              const scale = Math.max(total, 100);
              const destinations = eligibleCategories.filter(
                (other) => other.category_id.toString() !== sourceId,
              );
              const segments = [
                ...routes.map((route, index) => ({
                  key: String(route.key),
                  label: route.destination
                    ? (categoryById.get(route.destination)?.name ?? '')
                    : t('budgetYear.routes.pickDestination'),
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
                ...(keeps > 0
                  ? [
                      {
                        key: 'rest',
                        label: keepsInCategory
                          ? t('budgetYear.routes.keepsLabel')
                          : t('budgetYear.routes.leavesLabel'),
                        percent: keeps,
                        color: alpha(theme.palette.text.primary, 0.28),
                      },
                    ]
                  : []),
              ];

              return (
                <Stack
                  key={sourceId}
                  gap={1.5}
                  sx={{
                    ...yearCardSx(theme),
                    ...categoryAccentSx(category.color_gradient),
                    pl: 2.5,
                    pr: 2,
                    py: 1.75,
                    ...(errors.length > 0
                      ? { borderColor: alpha(theme.palette.error.main, 0.5) }
                      : {}),
                  }}
                >
                  <Stack direction="row" alignItems="center" gap={1.5}>
                    <CategoryTile
                      iconKey={category.icon_key}
                      colorGradient={category.color_gradient}
                      color={accent}
                    />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>
                        {category.name}
                      </Typography>
                      <Typography
                        sx={{ fontSize: 12, color: 'text.secondary', mt: 0.25 }}
                      >
                        {joinsWithZeroMargin
                          ? t('budgetYear.routes.joinsWithZeroMargin')
                          : isPlanned
                            ? t('budgetYear.routes.kindPlanned')
                            : t('budgetYear.routes.kindUnplanned')}
                      </Typography>
                    </Box>
                    <Tooltip title={t('budgetYear.routes.removeSource')}>
                      <IconButton
                        aria-label={t('budgetYear.routes.removeSourceFor', {
                          category: category.name,
                        })}
                        onClick={() => removeSource(sourceId)}
                        sx={{ color: 'text.secondary' }}
                      >
                        <DeleteOutline />
                      </IconButton>
                    </Tooltip>
                  </Stack>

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

                  <Stack gap={1}>
                    {routes.map((route, index) => {
                      const percentInvalid = isPercentInvalid(route);
                      return (
                        <Box
                          key={route.key}
                          sx={{
                            display: 'grid',
                            gridTemplateColumns:
                              '20px minmax(0, 1fr) 104px auto',
                            alignItems: 'center',
                            gap: 1,
                          }}
                        >
                          <SubdirectoryArrowRight
                            sx={{ fontSize: 20, color: accent }}
                          />
                          <TextField
                            select
                            size="small"
                            value={route.destination}
                            error={route.destination === ''}
                            onChange={(event) =>
                              updateRoutes(sourceId, (current) =>
                                current.map((item, itemIndex) =>
                                  itemIndex === index
                                    ? {
                                        ...item,
                                        destination: event.target.value,
                                      }
                                    : item,
                                ),
                              )
                            }
                            slotProps={{
                              select: {
                                displayEmpty: true,
                                renderValue: (value) => {
                                  const selected = categoryById.get(
                                    value as string,
                                  );
                                  return selected ? (
                                    <Stack
                                      direction="row"
                                      alignItems="center"
                                      gap={0.75}
                                      minWidth={0}
                                    >
                                      <CategoryIconBadge
                                        iconKey={selected.icon_key}
                                        colorGradient={selected.color_gradient}
                                        size="small"
                                      />
                                      <Box
                                        component="span"
                                        sx={{
                                          overflow: 'hidden',
                                          textOverflow: 'ellipsis',
                                        }}
                                      >
                                        {selected.name}
                                      </Box>
                                    </Stack>
                                  ) : (
                                    <Box
                                      component="span"
                                      sx={{ color: 'text.secondary' }}
                                    >
                                      {t('budgetYear.routes.pickDestination')}
                                    </Box>
                                  );
                                },
                              },
                              htmlInput: {
                                'aria-label': t(
                                  'budgetYear.routes.destination',
                                ),
                              },
                            }}
                          >
                            {destinations.map((destination) => (
                              <MenuItem
                                key={destination.category_id.toString()}
                                value={destination.category_id.toString()}
                              >
                                <Stack
                                  direction="row"
                                  alignItems="center"
                                  gap={1}
                                >
                                  <CategoryIconBadge
                                    iconKey={destination.icon_key}
                                    colorGradient={destination.color_gradient}
                                    size="small"
                                  />
                                  {destination.name}
                                </Stack>
                              </MenuItem>
                            ))}
                          </TextField>
                          <TextField
                            size="small"
                            value={route.percent}
                            error={percentInvalid || total > 100}
                            onChange={(event) =>
                              updateRoutes(sourceId, (current) =>
                                current.map((item, itemIndex) =>
                                  itemIndex === index
                                    ? { ...item, percent: event.target.value }
                                    : item,
                                ),
                              )
                            }
                            slotProps={{
                              htmlInput: {
                                inputMode: 'numeric',
                                style: {
                                  textAlign: 'right',
                                  fontVariantNumeric: 'tabular-nums',
                                },
                                'aria-label': t(
                                  'budgetYear.routes.percentFor',
                                  { category: category.name },
                                ),
                              },
                              input: {
                                endAdornment: (
                                  <InputAdornment position="end">
                                    %
                                  </InputAdornment>
                                ),
                              },
                            }}
                          />
                          <Tooltip title={t('budgetYear.routes.remove')}>
                            <IconButton
                              aria-label={t('budgetYear.routes.remove')}
                              onClick={() =>
                                updateRoutes(sourceId, (current) =>
                                  current.filter(
                                    (_, itemIndex) => itemIndex !== index,
                                  ),
                                )
                              }
                              sx={{ color: 'text.secondary' }}
                            >
                              <Close fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </Box>
                      );
                    })}
                    {errors.map((error) => (
                      <Typography
                        key={error}
                        sx={{ fontSize: 12, color: 'error.main', pl: 3.5 }}
                      >
                        {error}
                      </Typography>
                    ))}
                    <Box pl={2.5}>
                      <Button
                        size="small"
                        startIcon={<Add />}
                        disabled={total >= 100}
                        onClick={() =>
                          updateRoutes(sourceId, (current) => [
                            ...current,
                            {
                              key: newKey(),
                              destination: '',
                              percent: String(Math.max(1, keeps)),
                            },
                          ])
                        }
                        color="secondary"
                        sx={{ textTransform: 'none' }}
                      >
                        {t('budgetYear.routes.add')}
                      </Button>
                    </Box>
                  </Stack>
                </Stack>
              );
            })}

          {!isLoading &&
            pickableSources.length > 0 &&
            (sourceIds.length > 0 || isPickingSource) &&
            (isPickingSource ? (
              <Autocomplete
                openOnFocus
                options={pickableSources}
                getOptionLabel={(option) => option.name}
                onChange={(_, value) => {
                  if (value) addSource(value.category_id.toString());
                }}
                onBlur={() => setPickingSource(false)}
                renderOption={(props, option) => {
                  const { key, ...optionProps } = props;
                  return (
                    <Box
                      component="li"
                      key={key}
                      {...optionProps}
                      sx={{ gap: 1 }}
                    >
                      <CategoryIconBadge
                        iconKey={option.icon_key}
                        colorGradient={option.color_gradient}
                        size="small"
                      />
                      {option.name}
                    </Box>
                  );
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    autoFocus
                    size="small"
                    placeholder={t('budgetYear.routes.pickSource')}
                  />
                )}
              />
            ) : (
              <ButtonBase
                onClick={() => setPickingSource(true)}
                sx={{
                  height: 48,
                  gap: 1,
                  border: '1px dashed',
                  borderColor: alpha(accent, 0.45),
                  borderRadius: 2,
                  color: accent,
                  bgcolor: alpha(accent, 0.05),
                  fontSize: 14,
                  fontWeight: 600,
                  transition: 'border-color 150ms, background-color 150ms',
                  '&:hover, &.Mui-focusVisible': {
                    borderColor: accent,
                    bgcolor: alpha(accent, 0.1),
                  },
                }}
              >
                <Add fontSize="small" />
                {t('budgetYear.routes.addSource')}
              </ButtonBase>
            ))}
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
        <Typography sx={{ flex: 1, fontSize: 12, color: 'error.main' }}>
          {sourcesWithErrors > 0
            ? t('budgetYear.routes.fixBeforeSaving', {
                count: sourcesWithErrors,
              })
            : ''}
        </Typography>
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button
          variant="contained"
          onClick={onSave}
          disabled={!config || sourcesWithErrors > 0 || saveRequest.isPending}
        >
          {t('budgetYear.margins.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default SurplusRoutesDialog;
