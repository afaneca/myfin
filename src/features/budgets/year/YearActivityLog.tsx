import { ExpandLess, ExpandMore } from '@mui/icons-material';
import {
  alpha,
  Autocomplete,
  Box,
  ButtonBase,
  Collapse,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
  useTheme,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGetAnnualPlanConfig } from '../../../services/budget/budgetHooks.ts';
import type { AnnualPlanOverviewResponse } from '../../../services/budget/budgetServices.ts';
import { getMonthsFullName } from '../../../utils/dateUtils.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';
import { sectionTitleSx, yearBoardSx } from './AnnualPlanBlocks.tsx';

type EnabledOverview = Extract<AnnualPlanOverviewResponse, { enabled: true }>;

export type ActivityType = 'rule' | 'leftBudget' | 'move';

export type ActivityEntry = {
  key: string;
  month: number;
  type: ActivityType;
  /** The categories the entry is about, for the category filter. */
  categoryIds: string[];
  sourceId: string;
  /** Null when the money left the budget. */
  destinationId: string | null;
  amount: number;
  /** Share of the surplus a rule sends, when the rule is known. */
  percent?: number;
  /** Seconds since the epoch, for moves made by hand. */
  timestamp?: number;
};

const ROWS_PER_PAGE_OPTIONS = [10, 25, 50];

/**
 * What happened to the year's money, from the yearly plan: surplus sent on by the rules, surplus
 * that left the budget and amounts moved by hand. Newest first.
 */
export const buildActivity = (
  overview: EnabledOverview,
  routes: Array<{
    source_category_id: bigint;
    destination_category_id: bigint;
    percent: number;
  }> = [],
): ActivityEntry[] => {
  const percentOf = new Map(
    routes.map((route) => [
      `${route.source_category_id}-${route.destination_category_id}`,
      route.percent,
    ]),
  );
  const entries: ActivityEntry[] = [];
  for (const category of overview.categories) {
    const destinationId = category.category_id.toString();
    for (const month of category.months) {
      for (const from of month.received_from) {
        if (from.amount === 0) continue;
        const sourceId = from.category_id.toString();
        entries.push({
          key: `rule-${month.month}-${sourceId}-${destinationId}`,
          month: month.month,
          type: 'rule',
          categoryIds: [sourceId, destinationId],
          sourceId,
          destinationId,
          amount: from.amount,
          percent: percentOf.get(`${sourceId}-${destinationId}`),
        });
      }
    }
    // A move shows on both of its categories: the outgoing side is enough.
    for (const move of category.account.moves) {
      if (move.amount >= 0) continue;
      const otherId = move.category_id?.toString() ?? null;
      entries.push({
        key: `move-${move.move_id}`,
        month:
          move.moved_timestamp > 0
            ? new Date(move.moved_timestamp * 1000).getMonth() + 1
            : 0,
        type: 'move',
        categoryIds: otherId ? [destinationId, otherId] : [destinationId],
        sourceId: destinationId,
        destinationId: otherId,
        amount: -move.amount,
        timestamp: move.moved_timestamp,
      });
    }
  }
  for (const month of overview.left_budget.months) {
    for (const category of month.categories) {
      if (category.amount === 0) continue;
      const sourceId = category.category_id.toString();
      entries.push({
        key: `left-${month.month}-${sourceId}`,
        month: month.month,
        type: 'leftBudget',
        categoryIds: [sourceId],
        sourceId,
        destinationId: null,
        amount: category.amount,
      });
    }
  }
  return entries.sort(
    (a, b) =>
      b.month - a.month ||
      (b.timestamp ?? 0) - (a.timestamp ?? 0) ||
      a.key.localeCompare(b.key),
  );
};

/**
 * The year's activity, collapsed under its title by default: a table that can be filtered by
 * type, category and month, a page at a time.
 */
const YearActivityLog = ({
  year,
  overview,
  categoryNames,
}: {
  year: number;
  overview: EnabledOverview;
  categoryNames: Map<string, string>;
}) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const [isOpen, setOpen] = useState(false);
  const [type, setType] = useState<ActivityType | ''>('');
  const [categoryId, setCategoryId] = useState('');
  const [month, setMonth] = useState<number | ''>('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(ROWS_PER_PAGE_OPTIONS[0]);
  // The rules' percentages only add detail, so the log does not wait for them.
  const configRequest = useGetAnnualPlanConfig(year, isOpen);

  const entries = useMemo(
    () => buildActivity(overview, configRequest.data?.routes),
    [overview, configRequest.data],
  );
  const filtered = entries.filter(
    (entry) =>
      (type === '' || entry.type === type) &&
      (categoryId === '' || entry.categoryIds.includes(categoryId)) &&
      (month === '' || entry.month === month),
  );
  const shownPage = Math.min(
    page,
    Math.max(0, Math.ceil(filtered.length / rowsPerPage) - 1),
  );
  const rows = filtered.slice(
    shownPage * rowsPerPage,
    shownPage * rowsPerPage + rowsPerPage,
  );
  const categoryOptions = useMemo(() => {
    const ids = new Set(entries.flatMap((entry) => entry.categoryIds));
    return [...ids]
      .map((id) => ({ id, name: categoryNames.get(id) ?? id }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [entries, categoryNames]);
  const months = [...new Set(entries.map((entry) => entry.month))]
    .filter((value) => value > 0)
    .sort((a, b) => a - b);

  const name = (id: string | null) =>
    id === null ? '' : (categoryNames.get(id) ?? id);
  const describe = (entry: ActivityEntry) => {
    switch (entry.type) {
      case 'rule':
        return entry.percent !== undefined
          ? t('budgetYear.activity.description.ruleWithPercent', {
              percent: entry.percent,
              source: name(entry.sourceId),
              destination: name(entry.destinationId),
            })
          : t('budgetYear.activity.description.rule', {
              source: name(entry.sourceId),
              destination: name(entry.destinationId),
            });
      case 'leftBudget':
        return t('budgetYear.activity.description.leftBudget', {
          category: name(entry.sourceId),
        });
      case 'move':
        return entry.destinationId === null
          ? t('budgetYear.activity.description.moveOut', {
              source: name(entry.sourceId),
            })
          : t('budgetYear.activity.description.move', {
              source: name(entry.sourceId),
              destination: name(entry.destinationId),
            });
    }
  };
  const typeColor: Record<ActivityType, string> = {
    rule: theme.palette.primary.main,
    leftBudget: theme.palette.warning.main,
    move: theme.palette.success.main,
  };
  const resetPage = () => setPage(0);

  return (
    <Box sx={{ ...yearBoardSx(theme), overflow: 'hidden' }}>
      <ButtonBase
        onClick={() => setOpen((open) => !open)}
        aria-expanded={isOpen}
        sx={{
          width: '100%',
          justifyContent: 'space-between',
          gap: 1,
          px: 2,
          py: 1.5,
          textAlign: 'left',
        }}
      >
        <Stack direction="row" alignItems="baseline" gap={1}>
          <Typography component="h2" sx={sectionTitleSx}>
            {t('budgetYear.activity.title')}
          </Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            {t('budgetYear.activity.count', { count: entries.length })}
          </Typography>
        </Stack>
        {isOpen ? (
          <ExpandLess sx={{ color: 'text.secondary' }} />
        ) : (
          <ExpandMore sx={{ color: 'text.secondary' }} />
        )}
      </ButtonBase>
      <Collapse in={isOpen} unmountOnExit>
        <Box sx={{ px: 2, pb: 1 }}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            gap={1.5}
            sx={{ mb: 1.5 }}
          >
            <TextField
              select
              size="small"
              label={t('budgetYear.activity.filter.type')}
              value={type}
              onChange={(event) => {
                setType(event.target.value as ActivityType | '');
                resetPage();
              }}
              sx={{ minWidth: 200 }}
            >
              <MenuItem value="">
                {t('budgetYear.activity.filter.all')}
              </MenuItem>
              <MenuItem value="rule">
                {t('budgetYear.activity.type.rule')}
              </MenuItem>
              <MenuItem value="leftBudget">
                {t('budgetYear.activity.type.leftBudget')}
              </MenuItem>
              <MenuItem value="move">
                {t('budgetYear.activity.type.move')}
              </MenuItem>
            </TextField>
            <Autocomplete
              size="small"
              autoHighlight
              options={categoryOptions}
              value={
                categoryOptions.find((option) => option.id === categoryId) ??
                null
              }
              onChange={(_event, option) => {
                setCategoryId(option?.id ?? '');
                resetPage();
              }}
              getOptionLabel={(option) => option.name}
              isOptionEqualToValue={(option, other) => option.id === other.id}
              noOptionsText={t('budgetYear.noMatches')}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label={t('budgetYear.activity.filter.category')}
                />
              )}
              sx={{ flex: 1, minWidth: 200 }}
            />
            <TextField
              select
              size="small"
              label={t('budgetYear.activity.filter.month')}
              value={month}
              onChange={(event) => {
                const value = event.target.value as number | '';
                setMonth(value === '' ? '' : Number(value));
                resetPage();
              }}
              sx={{ minWidth: 160 }}
            >
              <MenuItem value="">
                {t('budgetYear.activity.filter.all')}
              </MenuItem>
              {months.map((value) => (
                <MenuItem key={value} value={value}>
                  {getMonthsFullName(value)}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
          {filtered.length === 0 ? (
            <Typography sx={{ fontSize: 13, color: 'text.secondary', py: 2 }}>
              {entries.length === 0
                ? t('budgetYear.activity.empty')
                : t('budgetYear.activity.noMatches')}
            </Typography>
          ) : (
            <>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>
                        {t('budgetYear.activity.column.month')}
                      </TableCell>
                      <TableCell>
                        {t('budgetYear.activity.column.type')}
                      </TableCell>
                      <TableCell>
                        {t('budgetYear.activity.column.description')}
                      </TableCell>
                      <TableCell align="right">
                        {t('budgetYear.activity.column.amount')}
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((entry) => (
                      <TableRow key={entry.key}>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          {entry.month > 0
                            ? getMonthsFullName(entry.month)
                            : ''}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Box
                            component="span"
                            sx={{
                              display: 'inline-block',
                              px: 1,
                              py: 0.25,
                              borderRadius: 999,
                              fontSize: 12,
                              fontWeight: 600,
                              color: typeColor[entry.type],
                              bgcolor: alpha(typeColor[entry.type], 0.12),
                            }}
                          >
                            {t(`budgetYear.activity.type.${entry.type}`)}
                          </Box>
                        </TableCell>
                        <TableCell>{describe(entry)}</TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            whiteSpace: 'nowrap',
                            fontVariantNumeric: 'tabular-nums',
                            fontWeight: 600,
                          }}
                        >
                          {formatNumberAsCurrency.invoke(entry.amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
              <TablePagination
                component="div"
                count={filtered.length}
                page={shownPage}
                onPageChange={(_event, next) => setPage(next)}
                rowsPerPage={rowsPerPage}
                rowsPerPageOptions={ROWS_PER_PAGE_OPTIONS}
                onRowsPerPageChange={(event) => {
                  setRowsPerPage(Number(event.target.value));
                  resetPage();
                }}
                labelRowsPerPage={t('budgetYear.activity.rowsPerPage')}
                labelDisplayedRows={({ from, to, count }) =>
                  t('budgetYear.activity.displayedRows', { from, to, count })
                }
              />
            </>
          )}
        </Box>
      </Collapse>
    </Box>
  );
};

export default YearActivityLog;
