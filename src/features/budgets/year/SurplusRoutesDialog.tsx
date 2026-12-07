import { Add, DeleteOutline } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { AxiosError } from 'axios';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useGetAnnualPlanConfig,
  useSaveAnnualPlanConfig,
} from '../../../services/budget/budgetHooks.ts';
import { useGetCategories } from '../../../services/category/CategoryHooks.tsx';
import CategoryIconBadge from '../../../services/category/CategoryIconBadge.tsx';

type Props = {
  year: number;
  open: boolean;
  onClose: () => void;
};

/** Destination select value used for "Savings" (a route with no destination category). */
const SAVINGS = 'savings';

type DraftRoute = { key: number; destination: string; percent: string };

const PERCENT_PATTERN = /^\d{1,3}$/;

let nextKey = 0;
const newKey = () => {
  nextKey += 1;
  return nextKey;
};

const SurplusRoutesDialog = ({ year, open, onClose }: Props) => {
  const { t } = useTranslation();
  const configRequest = useGetAnnualPlanConfig(year, open);
  const categoriesRequest = useGetCategories();
  const saveRequest = useSaveAnnualPlanConfig();
  const [draft, setDraft] = useState<Record<string, DraftRoute[]>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const config = configRequest.data;

  useEffect(() => {
    if (!open || !config) return;
    const next: Record<string, DraftRoute[]> = {};
    for (const route of config.routes) {
      const source = route.source_category_id.toString();
      next[source] = [
        ...(next[source] ?? []),
        {
          key: newKey(),
          destination:
            route.destination_category_id === null
              ? SAVINGS
              : route.destination_category_id.toString(),
          percent: String(route.percent),
        },
      ];
    }
    setDraft(next);
    setSaveError(null);
  }, [open, config]);

  const plannedCategories = useMemo(() => {
    const byId = new Map(
      (categoriesRequest.data ?? []).map((category) => [
        category.category_id.toString(),
        category,
      ]),
    );
    return (config?.plans ?? [])
      .map((plan) => byId.get(plan.category_id.toString()))
      .filter((category) => category !== undefined)
      .sort((left, right) => left.name.localeCompare(right.name));
  }, [categoriesRequest.data, config]);

  const sourceErrors = (sourceId: string) => {
    const routes = draft[sourceId] ?? [];
    const errors: string[] = [];
    if (
      routes.some(
        (route) =>
          !PERCENT_PATTERN.test(route.percent.trim()) ||
          Number(route.percent) < 1 ||
          Number(route.percent) > 100,
      )
    ) {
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

  const totalPercent = (sourceId: string) =>
    (draft[sourceId] ?? []).reduce(
      (sum, route) => sum + (Number(route.percent) || 0),
      0,
    );

  const hasErrors = plannedCategories.some(
    (category) => sourceErrors(category.category_id.toString()).length > 0,
  );

  const updateRoutes = (
    sourceId: string,
    change: (routes: DraftRoute[]) => DraftRoute[],
  ) => {
    setDraft((current) => ({
      ...current,
      [sourceId]: change(current[sourceId] ?? []),
    }));
  };

  const onSave = () => {
    if (!config || hasErrors) return;
    const plannedIds = new Set(
      config.plans.map((plan) => plan.category_id.toString()),
    );
    const routes = Object.entries(draft)
      .filter(([sourceId]) => plannedIds.has(sourceId))
      .flatMap(([sourceId, sourceRoutes]) =>
        sourceRoutes.map((route) => ({
          source_category_id: BigInt(sourceId),
          destination_category_id:
            route.destination === SAVINGS ? null : BigInt(route.destination),
          percent: Number(route.percent),
        })),
      );
    setSaveError(null);
    saveRequest.mutate(
      { year, version: config.version, plans: config.plans, routes },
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

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{t('budgetYear.routes.title', { year })}</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" mb={1}>
          {t('budgetYear.routes.description')}
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={2}>
          {t('budgetYear.routes.rules')}
        </Typography>
        {config?.inherited && config.inherited_from_year && (
          <Alert severity="info" sx={{ mb: 1.5 }}>
            {t('budgetYear.routes.inherited', {
              fromYear: config.inherited_from_year,
              year,
            })}
          </Alert>
        )}
        {saveError && (
          <Alert severity="error" sx={{ mb: 1.5 }}>
            {saveError}
          </Alert>
        )}
        {isLoading && (
          <Box display="flex" justifyContent="center" py={3}>
            <CircularProgress size={28} />
          </Box>
        )}
        {!isLoading && plannedCategories.length === 0 && (
          <Alert severity="info">{t('budgetYear.routes.noPlans')}</Alert>
        )}
        {!isLoading &&
          plannedCategories.map((category) => {
            const sourceId = category.category_id.toString();
            const routes = draft[sourceId] ?? [];
            const errors = sourceErrors(sourceId);
            const keeps = Math.max(0, 100 - totalPercent(sourceId));
            const destinations = plannedCategories.filter(
              (other) => other.category_id.toString() !== sourceId,
            );
            return (
              <Box
                key={sourceId}
                sx={{
                  py: 1.5,
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Stack direction="row" alignItems="center" gap={1} mb={1}>
                  <CategoryIconBadge
                    iconKey={category.icon_key}
                    colorGradient={category.color_gradient}
                    size="compact"
                  />
                  <Typography fontWeight={600} sx={{ flex: 1, minWidth: 0 }}>
                    {category.name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {routes.length === 0
                      ? t('budgetYear.routes.keepsAll')
                      : t('budgetYear.routes.keeps', { percent: keeps })}
                  </Typography>
                </Stack>
                <Stack gap={1} pl={{ xs: 0, sm: 5 }}>
                  {routes.map((route, index) => (
                    <Stack
                      key={route.key}
                      direction="row"
                      alignItems="center"
                      gap={1}
                    >
                      <TextField
                        select
                        size="small"
                        value={route.destination}
                        onChange={(event) =>
                          updateRoutes(sourceId, (current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, destination: event.target.value }
                                : item,
                            ),
                          )
                        }
                        label={t('budgetYear.routes.destination')}
                        sx={{ flex: 1, minWidth: 0 }}
                      >
                        <MenuItem value={SAVINGS}>
                          {t('budgetYear.routes.savings')}
                        </MenuItem>
                        {destinations.map((destination) => (
                          <MenuItem
                            key={destination.category_id.toString()}
                            value={destination.category_id.toString()}
                          >
                            {destination.name}
                          </MenuItem>
                        ))}
                      </TextField>
                      <TextField
                        size="small"
                        value={route.percent}
                        onChange={(event) =>
                          updateRoutes(sourceId, (current) =>
                            current.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, percent: event.target.value }
                                : item,
                            ),
                          )
                        }
                        sx={{ width: 110 }}
                        slotProps={{
                          htmlInput: {
                            inputMode: 'numeric',
                            'aria-label': t('budgetYear.routes.percentFor', {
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
                      <IconButton
                        aria-label={t('budgetYear.routes.remove')}
                        onClick={() =>
                          updateRoutes(sourceId, (current) =>
                            current.filter(
                              (_, itemIndex) => itemIndex !== index,
                            ),
                          )
                        }
                      >
                        <DeleteOutline />
                      </IconButton>
                    </Stack>
                  ))}
                  <Box>
                    <Button
                      size="small"
                      startIcon={<Add />}
                      disabled={totalPercent(sourceId) >= 100}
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
                    >
                      {t('budgetYear.routes.add')}
                    </Button>
                  </Box>
                  {errors.map((error) => (
                    <Typography key={error} variant="caption" color="error">
                      {error}
                    </Typography>
                  ))}
                </Stack>
              </Box>
            );
          })}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button
          variant="contained"
          onClick={onSave}
          disabled={!config || hasErrors || saveRequest.isPending}
        >
          {t('budgetYear.margins.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default SurplusRoutesDialog;
