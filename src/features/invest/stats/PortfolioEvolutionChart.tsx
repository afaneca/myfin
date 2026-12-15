import { useTheme } from '@mui/material';
import { useTranslation } from 'react-i18next';
import MyFinLineChart from '../../../components/MyFinLineChart.tsx';
import { MonthlySnapshot } from '../../../services/invest/investServices.ts';

type Props = {
  data: MonthlySnapshot[];
  net?: Record<string, number>;
};

const PortfolioEvolutionChart = ({ data, net }: Props) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const values = new Map<string, number>();
  for (const snapshot of data) {
    const key = `${snapshot.year}-${String(snapshot.month).padStart(2, '0')}`;
    values.set(key, (values.get(key) ?? 0) + Number(snapshot.current_value));
  }
  const series = [
    {
      id: t('investments.currentValue'),
      data: [...values].map(([x, y]) => ({ x, y })),
    },
  ];
  if (
    net &&
    values.size &&
    [...values.keys()].every((key) => net[key] != null)
  ) {
    series.push({
      id: t('investments.holdings.net'),
      data: [...values.keys()].map((x) => ({ x, y: net[x] })),
    });
  }
  const colors = [theme.palette.primary.main, theme.palette.warning.main];
  return (
    <MyFinLineChart
      chartData={series}
      customLineProps={{
        colors,
        margin: { top: 36, right: 5, bottom: 50, left: 50 },
        legends: [
          {
            anchor: 'top',
            direction: 'row',
            translateY: -30,
            itemWidth: 145,
            itemHeight: 20,
            symbolSize: 10,
            symbolShape: 'circle',
            itemTextColor: theme.palette.text.primary,
          },
        ],
        enableArea: false,
        yScale: {
          type: 'linear',
          min: 'auto',
          max: 'auto',
          stacked: false,
        },
      }}
    />
  );
};
export default PortfolioEvolutionChart;
