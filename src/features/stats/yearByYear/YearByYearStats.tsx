import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Divider,
  Grid,
  LinearProgress,
  Typography,
} from '@mui/material';
import { getCurrentYear } from '../../../utils/dateUtils';
import {
  QUERY_KEY_GET_YEAR_BY_YEAR_DATA,
  useGetYearByYearData,
} from '../../../services/stats/statHooks';
import type {
  AllocationRow,
  YearAllocation,
} from '../../../services/stats/statServices';
import MyFinSankeyDiagram, {
  type SankeyDiagramData,
} from '../../../components/MyFinSankeyDiagram';
import YearByYearSearchableList from './YearByYearSearchableList';
import YearAllocationSummary, {
  useAllocationColors,
} from './YearAllocationSummary';

function useMoneyFlow(allocation?: YearAllocation) {
  const { t } = useTranslation();
  const colors = useAllocationColors();
  const chart: SankeyDiagramData = { nodes: [], links: [] };
  if (!allocation) return chart;
  const centerId = 'total';
  chart.nodes.push({
    id: centerId,
    caption: t(
      allocation.investments.net < 0 ||
        allocation.savings.net < 0 ||
        allocation.remaining < 0
        ? 'allocation.available'
        : 'allocation.income',
    ),
    shade: colors.income,
  });
  // A positive value flows out of the centre, a negative one into it.
  function addFlow(id: string, caption: string, value: number, shade: string) {
    if (!value) return;
    chart.nodes.push({ id, caption, shade });
    chart.links.push({
      source: value > 0 ? centerId : id,
      target: value > 0 ? id : centerId,
      value: Math.abs(value),
    });
  }
  function addCategoryFlows(items: AllocationRow[], isIncome: boolean) {
    const idPrefix = isIncome ? 'in' : 'out';
    const shades = isIncome
      ? ['#55b6cf', '#79a6e2', '#a39bce']
      : ['#ed838f', '#ed967d', '#e8af72', '#d892ae', '#b98ca8'];
    items
      .slice(0, 5)
      .forEach(({ name, net }, index) =>
        addFlow(
          idPrefix + index,
          name ?? t('allocation.uncategorized'),
          isIncome ? -net : net,
          shades[index % shades.length],
        ),
      );
    const otherTotal =
      items
        .slice(5)
        .reduce((sum, item) => sum + Math.round(item.net * 100), 0) / 100;
    addFlow(
      idPrefix + 'other',
      t(isIncome ? 'stats.otherIncome' : 'stats.otherExpenses'),
      isIncome ? -otherTotal : otherTotal,
      shades[2],
    );
  }
  addCategoryFlows(allocation.income.items, true);
  addCategoryFlows(allocation.spending.items, false);
  addFlow(
    'savings',
    t(
      allocation.savings.net < 0
        ? 'allocation.fromSavings'
        : 'allocation.savings',
    ),
    allocation.savings.net,
    colors.savings,
  );
  addFlow(
    'investments',
    t(
      allocation.investments.net < 0
        ? 'allocation.fromInvestments'
        : 'allocation.investments',
    ),
    allocation.investments.net,
    colors.investments,
  );
  addFlow(
    'cash',
    t(
      allocation.remaining < 0 ? 'allocation.fromCash' : 'allocation.remaining',
    ),
    allocation.remaining,
    colors.remaining,
  );
  return chart;
}

export default function YearByYearStats() {
  const { t } = useTranslation();
  const [year, setYear] = useState(getCurrentYear);
  const queryClient = useQueryClient();
  const { data, isError, isFetching } = useGetYearByYearData(year);
  const chart = useMoneyFlow(data?.allocation);
  if (isError)
    return (
      <Alert severity="error">{t('common.somethingWentWrongTryAgain')}</Alert>
    );
  if (!data) return <LinearProgress />;
  const years = [];
  for (
    let y = getCurrentYear();
    y >= Math.min(data.year_of_first_trx, year);
    y--
  )
    years.push(y);
  const tables = [
    [
      'stats.incomeByCategory',
      data.categories.map((item) => ({
        name: item.name,
        amount: item.category_yearly_income,
      })),
    ],
    [
      'stats.expensesByCategory',
      data.categories.map((item) => ({
        name: item.name,
        amount: item.category_yearly_expense,
      })),
    ],
    [
      'stats.incomeByEntity',
      data.entities.map((item) => ({
        name: item.name,
        amount: item.entity_yearly_income,
      })),
    ],
    [
      'stats.expensesByEntity',
      data.entities.map((item) => ({
        name: item.name,
        amount: item.entity_yearly_expense,
      })),
    ],
    [
      'stats.incomeByTag',
      data.tags.map((item) => ({
        name: item.name,
        amount: item.tag_yearly_income,
      })),
    ],
    [
      'stats.expensesByTag',
      data.tags.map((item) => ({
        name: item.name,
        amount: item.tag_yearly_expense,
      })),
    ],
  ] as const;
  return (
    <Grid container spacing={2}>
      <Grid size={12}>
        <YearAllocationSummary
          key={year}
          data={data.allocation}
          year={year}
          years={years}
          onYear={setYear}
          onSaved={() =>
            void queryClient.invalidateQueries({
              queryKey: [QUERY_KEY_GET_YEAR_BY_YEAR_DATA],
            })
          }
        />
      </Grid>
      <Grid size={12}>
        {chart.links.length > 0 && (
          <>
            <Divider sx={{ my: 2.5 }} />
            <Typography variant="h6">{t('allocation.flow')}</Typography>
            {/* Scroll only when the chart doesn't fit. A scrollable box also counts the
                hover tooltip as overflow, so on wide screens its scrollbar would appear
                and vanish on every hover and push the page down. */}
            <Box sx={{ containerType: 'inline-size' }}>
              <Box
                sx={{
                  '@container (max-width: 659.98px)': {
                    overflowX: 'auto',
                    overflowY: 'hidden',
                  },
                }}
              >
                <Box mt={2} height={420} minWidth={660}>
                  <MyFinSankeyDiagram chartData={chart} />
                </Box>
              </Box>
            </Box>
          </>
        )}
        <Typography variant="body2" color="text.secondary" mt={3}>
          {t('allocation.tablesNote')}
        </Typography>
      </Grid>
      {tables.map(([title, list]) => (
        <Grid key={title} mt={2} size={{ xs: 12, md: 6 }}>
          <Typography variant="h5">{t(title)}</Typography>
          <Divider sx={{ mb: 2, mt: 1 }} />
          <YearByYearSearchableList list={list} isLoading={isFetching} />
        </Grid>
      ))}
    </Grid>
  );
}
