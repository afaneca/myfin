import { Alert, Divider } from '@mui/material';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import { useEffect, useReducer } from 'react';
import { useTranslation } from 'react-i18next';
import DataCard from '../../../components/DataCard.tsx';
import EmptyView from '../../../components/EmptyView.tsx';
import { ColorGradient } from '../../../consts';
import { useLoading } from '../../../providers/LoadingProvider.tsx';
import {
  AlertSeverity,
  useSnackbar,
} from '../../../providers/SnackbarProvider.tsx';
import { useGetInvestStats } from '../../../services/invest/investHooks.ts';
import {
  AssetClassReturnStats,
  AssetType,
  GetInvestStatsResponse,
  InvestAsset,
  MonthlySnapshot,
} from '../../../services/invest/investServices.ts';
import {
  formatNumberAsCurrency,
  formatNumberAsPercentage,
} from '../../../utils/textUtils.ts';
import DashboardPieChart, {
  ChartDataItem,
} from '../../dashboard/DashboardPieChart.tsx';
import {
  useGetGradientColorForAssetType,
  useGetLocalizedAssetType,
} from '../InvestUtilHooks.ts';
import AssetClassRoiList from './AssetClassRoiList.tsx';
import AssetRoiList from './AssetRoiList.tsx';
import CombinedRoiByYearList, {
  CombinedRoiByYearData,
} from './CombinedRoiByYearList.tsx';
import PortfolioEvolutionChart from './PortfolioEvolutionChart.tsx';

type UiState = {
  isLoading: boolean;
  distributionByAssetClassData?: ChartDataItem[];
  distributionByAssetData?: ChartDataItem[];
  assets?: InvestAsset[];
  assetClassReturns?: AssetClassReturnStats[];
  combinedRoiByYearData?: CombinedRoiByYearData[];
  monthlySnapshots?: MonthlySnapshot[];
};

const enum StateActionType {
  DataLoaded,
}

type StateAction = {
  type: StateActionType.DataLoaded;
  payload: {
    data: GetInvestStatsResponse;
    getLocalizedAssetName: (assetType: AssetType) => string;
    getGradientColorForAssetType: (assetType: AssetType) => ColorGradient;
  };
};

const createInitialState = (): UiState => {
  return {
    isLoading: true,
  };
};

const reduceState = (prevState: UiState, action: StateAction): UiState => {
  switch (action.type) {
    case StateActionType.DataLoaded: {
      const assetClassChartData = action.payload.data.current_value_distribution
        .filter((item) => item.percentage > 0)
        .map((item) => {
          return {
            id: action.payload.getLocalizedAssetName(item.type as AssetType),
            color: action.payload.getGradientColorForAssetType(
              item.type as AssetType,
            ),
            value: item.percentage,
            altValue: formatNumberAsCurrency(item.value),
          };
        });

      const assetChartData = action.payload.data.top_performing_assets
        .filter(
          (item) =>
            item.current_value > 0 &&
            action.payload.data.total_current_value > 0,
        )
        .map((item) => {
          return {
            id: item.name,
            value:
              (item.current_value / action.payload.data.total_current_value) *
              100,
            color: '',
            altValue: formatNumberAsCurrency(item.current_value),
          };
        });

      const combinedRoiByYear = Object.entries(
        action.payload.data.combined_roi_by_year,
      ).map(([year, data]) => ({
        year: parseInt(year),
        ...data,
      }));
      return {
        ...prevState,
        isLoading: false,
        distributionByAssetClassData: assetClassChartData,
        distributionByAssetData: assetChartData,
        assets: action.payload.data.top_performing_assets,
        assetClassReturns: action.payload.data.returns_by_asset_class,
        combinedRoiByYearData: combinedRoiByYear,
        monthlySnapshots: action.payload.data.monthly_snapshots,
      };
    }
  }
};

const InvestStats = () => {
  const loader = useLoading();
  const snackbar = useSnackbar();
  const { t } = useTranslation();

  const getLocalizedAssetTypeText = useGetLocalizedAssetType();
  const getGradientColorForAssetClass = useGetGradientColorForAssetType();

  const getInvestStatsRequest = useGetInvestStats();
  const [state, dispatch] = useReducer(reduceState, null, createInitialState);

  // Loading
  useEffect(() => {
    if (state.isLoading) {
      loader.showLoading();
    } else {
      loader.hideLoading();
    }
  }, [state.isLoading]);

  // Error
  useEffect(() => {
    if (getInvestStatsRequest.isError) {
      snackbar.showSnackbar(
        t('common.somethingWentWrongTryAgain'),
        AlertSeverity.ERROR,
      );
    }
  }, [getInvestStatsRequest.isError]);

  // Success
  useEffect(() => {
    if (!getInvestStatsRequest.data) return;
    dispatch({
      type: StateActionType.DataLoaded,
      payload: {
        data: getInvestStatsRequest.data,
        getLocalizedAssetName: getLocalizedAssetTypeText.invoke,
        getGradientColorForAssetType: getGradientColorForAssetClass.invoke,
      },
    });
  }, [getInvestStatsRequest.data]);

  const data = getInvestStatsRequest.data;
  const summary = data?.return_metrics;
  const percent = (n?: number | null) =>
    n == null ? '—' : formatNumberAsPercentage(n, true);
  const cards =
    summary && data
      ? [
          [
            t('investments.currentValue'),
            formatNumberAsCurrency(data.total_current_value),
          ],
          [
            t('investments.holdings.net'),
            formatNumberAsCurrency(
              summary.global.cash_flows.net -
                summary.global.cash_flows.external_income,
            ),
          ],
          [
            t('investments.returnMetrics.absoluteReturn'),
            formatNumberAsCurrency(summary.global.absolute_return_value),
          ],
          [
            t('investments.holdings.ytd'),
            percent(
              summary.current_year.portfolio_return.cumulative_percentage,
            ),
          ],
          [
            t('investments.holdings.since'),
            percent(summary.global.portfolio_return.cumulative_percentage),
          ],
        ]
      : [];
  const stale = data?.top_performing_assets
    .filter((asset) => asset.valuation_warning)
    .map((asset) => asset.name);
  return (
    <Grid container spacing={2} size={12}>
      {!!stale?.length && (
        <Grid size={12}>
          <Alert severity="warning">
            {t('investments.holdings.stale', { names: stale.join(', ') })}
          </Alert>
        </Grid>
      )}
      {cards.map(([label, value]) => (
        <Grid key={label} size={{ xs: 6, md: 'grow' }}>
          <DataCard sx={{ height: '100%' }}>
            <Typography variant="body2" color="text.secondary">
              {label}
            </Typography>
            <Typography variant="h6" sx={{ overflowWrap: 'anywhere' }}>
              {value}
            </Typography>
          </DataCard>
        </Grid>
      ))}
      <SectionHeader title={t('investments.distribution')} />
      <Grid
        sx={{ minHeight: 10 }}
        size={{
          xs: 12,
          md: 6,
        }}
      >
        {state.distributionByAssetClassData &&
        state.distributionByAssetClassData.length > 0 ? (
          <DashboardPieChart
            data={state.distributionByAssetClassData ?? []}
            customPieProps={{
              valueFormat: (value) => formatNumberAsPercentage(value),
              margin: { top: 65, right: 65, bottom: 65, left: 65 },
            }}
          />
        ) : (
          <EmptyView />
        )}
        <Typography
          variant="subtitle1"
          sx={{ textAlign: 'center', display: 'block' }}
        >
          {t('investments.assetClasses')}
        </Typography>
      </Grid>
      <Grid
        sx={{ minHeight: 100 }}
        size={{
          xs: 12,
          md: 6,
        }}
      >
        {state.distributionByAssetData &&
        state.distributionByAssetData.length > 0 ? (
          <DashboardPieChart
            data={state.distributionByAssetData ?? []}
            customPieProps={{
              valueFormat: (value) => formatNumberAsPercentage(value),
              margin: { top: 65, right: 65, bottom: 65, left: 65 },
            }}
          />
        ) : (
          <EmptyView />
        )}
        <Typography
          variant="subtitle1"
          sx={{ textAlign: 'center', display: 'block' }}
        >
          {t('investments.asset')}
        </Typography>
      </Grid>
      <SectionHeader title={t('investments.returnsByAsset')} />
      <Grid size={12}>
        <AssetRoiList list={state?.assets ?? []} />
      </Grid>
      <SectionHeader title={t('investments.returnsByAssetClass')} />
      <Grid size={12}>
        <AssetClassRoiList list={state.assetClassReturns ?? []} />
      </Grid>
      <SectionHeader title={t('investments.combinedPerformanceByYear')} />
      <Grid size={12}>
        <CombinedRoiByYearList list={state?.combinedRoiByYearData ?? []} />
      </Grid>
      <SectionHeader title={t('investments.portfolioEvolution')} />
      <Grid sx={{ height: 300 }} size={12}>
        <PortfolioEvolutionChart
          net={data?.net_investment_by_month}
          data={state?.monthlySnapshots ?? []}
        />
      </Grid>
    </Grid>
  );
};

const SectionHeader = ({ title }: { title: string }) => {
  return (
    <Grid mt={2} size={12}>
      <Typography variant="h5">{title}</Typography>
      <Divider sx={{ mt: 1 }} />
    </Grid>
  );
};

export default InvestStats;
