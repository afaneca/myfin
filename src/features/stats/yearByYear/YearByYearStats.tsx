import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Divider,
  Grid,
  LinearProgress,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import { getCurrentYear } from '../../../utils/dateUtils';
import {
  QUERY_KEY_GET_YEAR_BY_YEAR_DATA,
  useGetYearByYearData,
} from '../../../services/stats/statHooks';
import type {
  YearByYearStatsResponse,
  AllocationRow,
} from '../../../services/stats/statServices';
import MyFinSankeyDiagram, {
  type SankeyDiagramData,
} from '../../../components/MyFinSankeyDiagram';
import YearByYearSearchableList from './YearByYearSearchableList';
import YearAllocationSummary from './YearAllocationSummary';

function useMoneyFlow(report?: YearByYearStatsResponse) {
  const { t } = useTranslation();
  const chart: SankeyDiagramData = { nodes: [], links: [] };
  if (!report) return chart;
  const data = report.allocation;
  const center = 'total';
  chart.nodes.push({
    id: center,
    caption: t(
      data &&
        (data.investments.net < 0 || data.savings.net < 0 || data.remaining < 0)
        ? 'allocation.available'
        : 'allocation.income',
    ),
    shade: '#6daeea',
  });
  function add(id: string, label: string, value: number, color: string) {
    if (!value) return;
    chart.nodes.push({ id, caption: label, shade: color });
    chart.links.push({
      source: value > 0 ? center : id,
      target: value > 0 ? id : center,
      value: Math.abs(value),
    });
  }
  function categories(
    items: Pick<AllocationRow, 'name' | 'net'>[],
    incoming: boolean,
  ) {
    const key = incoming ? 'in' : 'out';
    const colors = incoming
      ? ['#55b6cf', '#79a6e2', '#a39bce']
      : ['#ed838f', '#ed967d', '#e8af72', '#d892ae', '#b98ca8'];
    items
      .slice(0, 5)
      .forEach(({ name, net }, i) =>
        add(
          key + i,
          name ?? t('allocation.uncategorized'),
          incoming ? -net : net,
          colors[i % colors.length],
        ),
      );
    const other =
      items
        .slice(5)
        .reduce((sum, item) => sum + Math.round(item.net * 100), 0) / 100;
    add(
      key + 'other',
      t(incoming ? 'stats.otherIncome' : 'stats.otherExpenses'),
      incoming ? -other : other,
      colors[2],
    );
  }
  if (!data) {
    // Older servers only supply category flows.
    for (const incoming of [true, false]) {
      const items = report.categories
        .map((item) => ({
          name: item.name,
          net: incoming
            ? item.category_yearly_income
            : item.category_yearly_expense,
        }))
        .sort((a, b) => b.net - a.net);
      categories(items, incoming);
    }
    return chart;
  }
  categories(data.income.items, true);
  categories(data.spending.items, false);
  add(
    'savings',
    t(data.savings.net < 0 ? 'allocation.fromSavings' : 'allocation.savings'),
    data.savings.net,
    '#67dbad',
  );
  add(
    'investments',
    t(
      data.investments.net < 0
        ? 'allocation.fromInvestments'
        : 'allocation.investments',
    ),
    data.investments.net,
    '#85c5ff',
  );
  add(
    'cash',
    t(data.remaining < 0 ? 'allocation.fromCash' : 'allocation.remaining'),
    data.remaining,
    '#c7adff',
  );
  return chart;
}

export default function YearByYearStats() {
  const { t } = useTranslation();
  const [year, setYear] = useState(getCurrentYear);
  const queryClient = useQueryClient();
  const { data, isError, isFetching } = useGetYearByYearData(year);
  const chart = useMoneyFlow(data);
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
  const lists = [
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
      {data.allocation ? (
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
      ) : (
        <Grid size={12}>
          <TextField
            select
            label={t('stats.year')}
            value={year}
            fullWidth
            onChange={(event) => setYear(Number(event.target.value))}
          >
            {years.map((value) => (
              <MenuItem key={value} value={value}>
                {value}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
      )}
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
        {data.allocation && (
          <Typography variant="body2" color="text.secondary" mt={3}>
            {t('allocation.tablesNote')}
          </Typography>
        )}
      </Grid>
      {lists.map(([title, list]) => (
        <Grid key={title} mt={2} size={{ xs: 12, md: 6 }}>
          <Typography variant="h5">{t(title)}</Typography>
          <Divider sx={{ mb: 2, mt: 1 }} />
          <YearByYearSearchableList list={list} isLoading={isFetching} />
        </Grid>
      ))}
    </Grid>
  );
}
