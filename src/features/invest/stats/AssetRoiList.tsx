import { Timeline } from '@mui/icons-material';
import { Box, IconButton, Tooltip, useTheme } from '@mui/material';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { GridColDef } from '@mui/x-data-grid';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import MyFinStaticTable from '../../../components/MyFinStaticTable.tsx';
import PercentageChip from '../../../components/PercentageChip.tsx';
import { InvestAsset } from '../../../services/invest/investServices.ts';
import { getCurrentYear } from '../../../utils/dateUtils.ts';
import { formatNumberAsCurrency } from '../../../utils/textUtils.ts';
import { useGetLocalizedAssetType } from '../InvestUtilHooks.ts';
import ReturnMetricsDetails from '../ReturnMetricsDetails.tsx';
import ValuationStatus from '../ValuationStatus.tsx';
import AssetYearlyPerformanceDialog from './AssetYearlyPerformanceDialog.tsx';

type Props = {
  list: InvestAsset[];
};

const AssetRoiList = (props: Props) => {
  const theme = useTheme();
  const { t } = useTranslation();

  const getLocalizedAssetType = useGetLocalizedAssetType();
  const [selectedAsset, setSelectedAsset] = useState<InvestAsset | null>(null);

  const filteredAssets = useMemo(() => {
    return props.list;
  }, [props.list]);

  const rows = useMemo(
    () =>
      props.list.map((asset) => ({
        id: asset.asset_id,
        name: {
          asset,
          name: asset.name,
          broker: asset.broker,
          type: asset.type,
        },
        invested: {
          invested: asset.cost_basis,
          pricePerUnit: asset.avg_cost_per_unit,
        },
        realized: asset.realized_gain,
        unrealized: asset.unrealized_gain,
        feesTaxes: asset.fees_taxes,
        currentValue: asset.current_value,
        currentYearRoi: asset,
        globalRoi: {
          absolute: asset.absolute_roi_value,
          assetName: asset.name,
          metrics: asset.return_metrics?.global,
          percentage: asset.relative_roi_percentage,
        },
      })),
    [filteredAssets],
  );

  const columns: GridColDef[] = [
    {
      field: 'name',
      headerName: t('investments.name'),
      minWidth: 200,
      flex: 1,
      editable: false,
      sortable: false,
      renderCell: (params) => (
        <Stack py={2}>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <Typography variant="body1" color={theme.palette.text.primary}>
              {params.value.name}
            </Typography>
            <Tooltip title={t('investments.yearlyPerformance')}>
              <IconButton
                aria-label={t('investments.yearlyPerformanceAriaLabel', {
                  name: params.value.name,
                })}
                onClick={(event) => {
                  event.stopPropagation();
                  setSelectedAsset(params.value.asset);
                }}
                size="small"
                sx={{ ml: 0.5, color: 'text.secondary' }}
              >
                <Timeline fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
          <Typography variant="caption" color={theme.palette.text.secondary}>
            {getLocalizedAssetType.invoke(params.value.type)}
            {params.value.broker && ' @ '}
            {params.value.broker}
          </Typography>
        </Stack>
      ),
    },
    {
      field: 'invested',
      headerName: t('investments.holdings.cost'),
      minWidth: 150,
      editable: false,
      sortable: false,
      renderCell: (params) => (
        <Stack>
          <Typography variant="body1" color={theme.palette.text.primary}>
            {params.value.invested == null
              ? '—'
              : formatNumberAsCurrency(params.value.invested)}
          </Typography>
          <Typography variant="caption" color={theme.palette.text.secondary}>
            {params.value.pricePerUnit != null &&
              t('investments.perUnitPrice', {
                price: formatNumberAsCurrency(params.value.pricePerUnit),
              })}
          </Typography>
        </Stack>
      ),
    },
    ...(['realized', 'unrealized'] as const).map(
      (field): GridColDef => ({
        field,
        headerName: t(`investments.holdings.${field}`),
        minWidth: 150,
        sortable: false,
        renderCell: (params) =>
          params.value == null ? '—' : formatNumberAsCurrency(params.value),
      }),
    ),
    {
      field: 'feesTaxes',
      headerName: t('investments.feesAndTaxes'),
      minWidth: 150,
      editable: false,
      sortable: false,
      renderCell: (params) => <p>{formatNumberAsCurrency(params.value)}</p>,
    },
    {
      field: 'currentValue',
      headerName: t('investments.currentValue'),
      minWidth: 145,
      editable: false,
      sortable: false,
      renderCell: (params) => (
        <ValuationStatus
          asset={params.row.name.asset}
          amount={formatNumberAsCurrency(params.value)}
        />
      ),
    },
    {
      field: 'currentYearRoi',
      headerName: t('investments.returnMetrics.returnYear', {
        year: getCurrentYear(),
      }),
      minWidth: 160,
      editable: false,
      sortable: false,
      renderCell: (params) => {
        const metrics = params.value.return_metrics?.current_year;
        const periodReturn = metrics?.portfolio_return.cumulative_percentage;
        return metrics ? (
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'center',
              flexDirection: 'column',
            }}
          >
            <Box>
              {formatNumberAsCurrency(metrics.absolute_return_value)}
              <ReturnMetricsDetails
                ariaLabel={t(
                  'investments.returnMetrics.assetDetailsAriaLabel',
                  {
                    name: params.value.name,
                  },
                )}
                metrics={metrics}
                performanceReturnHelp={t(
                  'investments.returnMetrics.assetReturnHelp',
                )}
                performanceReturnLabel={t(
                  'investments.returnMetrics.assetReturnTwr',
                )}
                title={t('investments.returnMetrics.assetYearDetailsTitle', {
                  name: params.value.name,
                  year: getCurrentYear(),
                })}
              />
            </Box>
            {periodReturn !== null && periodReturn !== undefined && (
              <PercentageChip
                percentage={periodReturn}
                sx={{ '& .MuiChip-label': { fontSize: '0.9em' } }}
              />
            )}
          </Box>
        ) : (
          <i>{t('common.soon')}...</i>
        );
      },
    },
    {
      field: 'globalRoi',
      headerName: t('investments.returnMetrics.returnSinceStart'),
      minWidth: 160,
      editable: false,
      sortable: false,
      renderCell: (params) => {
        const periodReturn =
          params.value.metrics?.portfolio_return.cumulative_percentage;
        return (
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'center',
              flexDirection: 'column',
            }}
          >
            <Box>
              {formatNumberAsCurrency(
                params.value.metrics?.absolute_return_value ??
                  params.value.absolute,
              )}
              {params.value.metrics && (
                <ReturnMetricsDetails
                  ariaLabel={t(
                    'investments.returnMetrics.assetDetailsAriaLabel',
                    {
                      name: params.value.assetName,
                    },
                  )}
                  metrics={params.value.metrics}
                  performanceReturnHelp={t(
                    'investments.returnMetrics.assetReturnHelp',
                  )}
                  performanceReturnLabel={t(
                    'investments.returnMetrics.assetReturnTwr',
                  )}
                  title={t('investments.returnMetrics.assetDetailsTitle', {
                    name: params.value.assetName,
                  })}
                />
              )}
            </Box>
            {periodReturn !== null && periodReturn !== undefined && (
              <PercentageChip
                percentage={periodReturn}
                sx={{ '& .MuiChip-label': { fontSize: '0.9em' } }}
              />
            )}
          </Box>
        );
      },
    },
  ];

  return (
    <>
      <MyFinStaticTable
        rows={rows}
        columns={columns}
        paginationModel={{ pageSize: 5 }}
        isRefetching={false}
      />
      <AssetYearlyPerformanceDialog
        asset={selectedAsset}
        onClose={() => setSelectedAsset(null)}
      />
    </>
  );
};

export default AssetRoiList;
