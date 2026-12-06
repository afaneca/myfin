import { Search } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { AxiosError } from 'axios';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useGetAnnualPlanConfig,
  useSaveAnnualPlanConfig,
} from '../../../services/budget/budgetHooks.ts';
import { useGetCategories } from '../../../services/category/CategoryHooks.tsx';
import CategoryIconBadge from '../../../services/category/CategoryIconBadge.tsx';
import { CategoryStatus } from '../../../services/category/categoryServices.ts';

type Props = {
  year: number;
  open: boolean;
  onClose: () => void;
};

type DraftEntry = { enabled: boolean; margin: string };

const MONEY_PATTERN = /^\d+(?:[.,]\d{1,2})?$/;

const normalizeText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

const AnnualMarginsDialog = ({ year, open, onClose }: Props) => {
  const { t } = useTranslation();
  const configRequest = useGetAnnualPlanConfig(year, open);
  const categoriesRequest = useGetCategories();
  const saveRequest = useSaveAnnualPlanConfig();
  const [draft, setDraft] = useState<Record<string, DraftEntry>>({});
  const [query, setQuery] = useState('');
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
  }, [open, config]);

  const categories = useMemo(() => {
    const normalizedQuery = normalizeText(query.trim());
    const plannedIds = new Set(
      (config?.plans ?? []).map((plan) => plan.category_id.toString()),
    );
    return (categoriesRequest.data ?? [])
      .filter(
        (category) =>
          category.status === CategoryStatus.Active &&
          Number(category.exclude_from_budgets) !== 1,
      )
      .filter(
        (category) =>
          !normalizedQuery ||
          normalizeText(category.name).includes(normalizedQuery),
      )
      .sort((left, right) => {
        const leftPlanned = plannedIds.has(left.category_id.toString());
        const rightPlanned = plannedIds.has(right.category_id.toString());
        if (leftPlanned !== rightPlanned) return leftPlanned ? -1 : 1;
        return left.name.localeCompare(right.name);
      });
  }, [categoriesRequest.data, config, query]);

  const invalidIds = Object.entries(draft)
    .filter(
      ([, entry]) =>
        entry.enabled && !MONEY_PATTERN.test(entry.margin.trim() || '0'),
    )
    .map(([id]) => id);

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
        margin: Number((entry.margin.trim() || '0').replace(',', '.')),
      }));
    const plannedIds = new Set(
      plans.map((plan) => plan.category_id.toString()),
    );
    // Surplus routes are edited elsewhere; keep the ones whose categories still have annual planning.
    const routes = config.routes.filter(
      (route) =>
        plannedIds.has(route.source_category_id.toString()) &&
        (route.destination_category_id === null ||
          plannedIds.has(route.destination_category_id.toString())),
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

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{t('budgetYear.margins.title', { year })}</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" mb={1.5}>
          {t('budgetYear.margins.description')}
        </Typography>
        {config?.inherited && config.inherited_from_year && (
          <Alert severity="info" sx={{ mb: 1.5 }}>
            {t('budgetYear.margins.inherited', {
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
        <TextField
          size="small"
          fullWidth
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('budgetYear.searchCategories')}
          aria-label={t('budgetYear.searchCategories')}
          sx={{ mb: 1 }}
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
        {isLoading && (
          <Box display="flex" justifyContent="center" py={3}>
            <CircularProgress size={28} />
          </Box>
        )}
        {!isLoading &&
          categories.map((category) => {
            const id = category.category_id.toString();
            const entry = draft[id];
            const enabled = entry?.enabled ?? false;
            const invalid = invalidIds.includes(id);
            return (
              <Stack
                key={id}
                direction="row"
                alignItems="center"
                gap={1}
                sx={{
                  py: 0.5,
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Checkbox
                  checked={enabled}
                  onChange={(_, checked) =>
                    updateEntry(id, {
                      enabled: checked,
                      margin: entry?.margin ?? '0',
                    })
                  }
                  slotProps={{
                    input: {
                      'aria-label': t('budgetYear.margins.enableFor', {
                        category: category.name,
                      }),
                    },
                  }}
                />
                <CategoryIconBadge
                  iconKey={category.icon_key}
                  colorGradient={category.color_gradient}
                  size="compact"
                />
                <Typography sx={{ flex: 1, minWidth: 0 }} noWrap>
                  {category.name}
                </Typography>
                <TextField
                  size="small"
                  disabled={!enabled}
                  value={enabled ? (entry?.margin ?? '0') : ''}
                  onChange={(event) =>
                    updateEntry(id, { margin: event.target.value })
                  }
                  error={invalid}
                  placeholder={t('budgetYear.margins.marginLabel')}
                  sx={{ width: 120 }}
                  slotProps={{
                    htmlInput: {
                      inputMode: 'decimal',
                      'aria-label': t('budgetYear.margins.marginFor', {
                        category: category.name,
                      }),
                    },
                  }}
                />
              </Stack>
            );
          })}
      </DialogContent>
      <DialogActions>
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
