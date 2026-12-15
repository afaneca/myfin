import { Download, ExpandMore, HelpOutline, Print } from '@mui/icons-material';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  AlertTitle,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Collapse,
  Divider,
  IconButton,
  ListItemText,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { createFilterOptions } from '@mui/material/Autocomplete';
import Grid from '@mui/material/Grid';
import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import EmptyView from '../../../components/EmptyView.tsx';
import localStore from '../../../data/localStore.ts';
import { useLoading } from '../../../providers/LoadingProvider.tsx';
import {
  AlertSeverity,
  useSnackbar,
} from '../../../providers/SnackbarProvider.tsx';
import { useUserData } from '../../../providers/UserProvider.tsx';
import {
  useGetAnnualInvestmentReport,
  useGetAssets,
} from '../../../services/invest/investHooks.ts';
import {
  AnnualInvestmentReport,
  AnnualReportAsset,
  AnnualReportBaseTransaction,
  AnnualReportSell,
  AnnualReportSummaryTotals,
  AnnualReportWarning,
  AssetType,
  InvestAsset,
  InvestTransactionType,
  PeriodReturnMetrics,
} from '../../../services/invest/investServices.ts';
import {
  convertUnixTimestampToDateString,
  getCurrentYear,
} from '../../../utils/dateUtils.ts';
import { downloadCsvFile } from '../../../utils/fileUtils.ts';
import {
  formatNumberAsCurrency,
  formatNumberAsPercentage,
} from '../../../utils/textUtils.ts';
import { useGetLocalizedAssetType } from '../InvestUtilHooks.ts';
import ReturnMetricsDetails from '../ReturnMetricsDetails.tsx';
import { buildInvestReportCsv } from './investReportCsv.ts';

const MIN_REPORT_YEAR = 1900;

const formatUnits = (value: number) =>
  Intl.NumberFormat('en', {
    maximumFractionDigits: 6,
    minimumFractionDigits: 0,
  }).format(value);

const formatDate = (timestamp: number) =>
  convertUnixTimestampToDateString(timestamp, 'DD/MM/YYYY');

const formatGeneratedAt = (generatedAt: string) => {
  const date = new Date(generatedAt);
  if (Number.isNaN(date.getTime())) return generatedAt;
  return date.toLocaleString();
};

const formatOptionalPercentage = (value: number | null) => {
  if (value === null || !Number.isFinite(value)) return '-';
  return formatNumberAsPercentage(value, true);
};

const getValueColor = (value: number) => {
  if (value > 0) return 'success.main';
  if (value < 0) return 'warning.main';
  return 'text.primary';
};

const SummaryCard = (props: {
  helpText: string;
  metrics?: PeriodReturnMetrics;
  secondaryValue?: string | string[];
  title: string;
  value: string;
  valueColor?: string;
}) => {
  const secondaryLines = [props.secondaryValue ?? []].flat();
  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardContent>
        <Stack alignItems="center" direction="row" spacing={0.5}>
          <Typography color="text.secondary" variant="body2">
            {props.title}
          </Typography>
          {props.metrics ? (
            <ReturnMetricsDetails
              ariaLabel={props.helpText}
              metrics={props.metrics}
              title={props.title}
            />
          ) : (
            <Tooltip title={props.helpText}>
              <IconButton
                aria-label={props.helpText}
                className="invest-report-help-icon"
                size="small"
                sx={{ color: 'text.secondary', p: 0.25 }}
              >
                <HelpOutline sx={{ fontSize: 16 }} />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
        <Typography
          color={props.valueColor ?? 'text.primary'}
          mt={1}
          variant="h6"
        >
          {props.value}
        </Typography>
        {secondaryLines.map((line) => (
          <Typography color="text.secondary" key={line} variant="body2">
            {line}
          </Typography>
        ))}
      </CardContent>
    </Card>
  );
};

const ColumnHeader = (props: {
  align?: 'left' | 'right';
  helpText: string;
  label: string;
}) => (
  <Stack
    alignItems="center"
    direction="row"
    justifyContent={props.align === 'right' ? 'flex-end' : 'flex-start'}
    spacing={0.5}
  >
    <Typography fontWeight={700} variant="caption">
      {props.label}
    </Typography>
    <Tooltip title={props.helpText}>
      <IconButton
        aria-label={props.helpText}
        className="invest-report-help-icon"
        size="small"
        sx={{ color: 'text.secondary', p: 0.25 }}
      >
        <HelpOutline sx={{ fontSize: 15 }} />
      </IconButton>
    </Tooltip>
  </Stack>
);

const StyledTableContainer = (props: { children: ReactNode }) => (
  <TableContainer
    component={Paper}
    elevation={0}
    sx={{
      border: 1,
      borderColor: 'divider',
      borderRadius: 1,
      overflowX: 'auto',
      '& .MuiTableCell-head': {
        bgcolor: 'action.hover',
        whiteSpace: 'nowrap',
      },
      '& .MuiTableCell-body': {
        borderColor: 'divider',
      },
      '& .MuiTableRow-root:nth-of-type(even) .MuiTableCell-body': {
        bgcolor: 'action.hover',
      },
      '& .MuiTableRow-root:hover .MuiTableCell-body': {
        bgcolor: 'action.selected',
      },
    }}
  >
    {props.children}
  </TableContainer>
);

const WarningList = (props: { warnings: AnnualReportWarning[] }) => {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);

  if (props.warnings.length === 0) return null;

  const getWarningText = (warning: AnnualReportWarning) => {
    switch (warning.code) {
      case 'INTERNAL_UNIT_FEES':
        return '';
      case 'COST_UNITS_REMOVED':
        return t('investments.annualReport.warningCostUnitsRemoved', {
          transactionId: warning.transaction_id ?? '-',
          units: formatUnits(warning.units ?? 0),
        });
      case 'ZERO_COST_INCOME_LOT':
        return t('investments.annualReport.warningZeroCostIncomeLot', {
          transactionId: warning.transaction_id ?? '-',
          units: formatUnits(warning.units ?? 0),
        });
      case 'UNMATCHED_SELL_UNITS':
        return t('investments.annualReport.warningUnmatchedSellUnits', {
          transactionId: warning.transaction_id ?? '-',
          units: formatUnits(warning.units ?? 0),
        });
      default:
        return warning.message;
    }
  };

  const internalUnitFeeWarnings = props.warnings.filter(
    (warning) => warning.code === 'INTERNAL_UNIT_FEES',
  );
  const groupedWarnings = props.warnings.filter(
    (warning) => warning.code !== 'INTERNAL_UNIT_FEES',
  );
  const internalFeeUnits = internalUnitFeeWarnings.reduce(
    (total, warning) => total + (warning.units ?? 0),
    0,
  );

  const warningCount =
    groupedWarnings.length + (internalUnitFeeWarnings.length > 0 ? 1 : 0);

  return (
    <Alert
      severity="warning"
      sx={{ '& .MuiAlert-message': { flexGrow: 1 } }}
      variant="outlined"
    >
      <Stack
        alignItems="center"
        direction="row"
        justifyContent="space-between"
        onClick={() => setExpanded((value) => !value)}
        sx={{ cursor: 'pointer' }}
      >
        <AlertTitle sx={{ mb: 0 }}>
          {t('investments.annualReport.warningsWithCount', {
            count: warningCount,
          })}
        </AlertTitle>
        <IconButton
          aria-expanded={expanded}
          aria-label={
            expanded
              ? t('investments.annualReport.hideWarnings')
              : t('investments.annualReport.showWarnings')
          }
          className="invest-report-help-icon"
          color="inherit"
          size="small"
          sx={{
            transform: expanded ? 'rotate(180deg)' : 'none',
            transition: (theme) => theme.transitions.create('transform'),
          }}
        >
          <ExpandMore fontSize="small" />
        </IconButton>
      </Stack>
      <Collapse in={expanded}>
        <Stack component="ul" mb={0} mt={0.5} pl={2}>
          {internalUnitFeeWarnings.length > 0 && (
            <Typography component="li" variant="body2">
              {t('investments.annualReport.warningInternalUnitFeesGeneric', {
                count: internalUnitFeeWarnings.length,
                units: formatUnits(internalFeeUnits),
              })}
            </Typography>
          )}
          {groupedWarnings.map((warning) => (
            <Typography
              component="li"
              key={`${warning.code}-${warning.transaction_id}-${warning.units}`}
              variant="body2"
            >
              {getWarningText(warning)}
            </Typography>
          ))}
        </Stack>
      </Collapse>
    </Alert>
  );
};

const BuyTable = (props: { buys: AnnualReportBaseTransaction[] }) => {
  const { t } = useTranslation();

  if (props.buys.length === 0) {
    return (
      <Typography color="text.secondary" variant="body2">
        {t('investments.annualReport.noBuys')}
      </Typography>
    );
  }

  return (
    <StyledTableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>
              <ColumnHeader
                helpText={t('investments.annualReport.columnHelp.buyDate')}
                label={t('common.date')}
              />
            </TableCell>
            <TableCell align="right">
              <ColumnHeader
                align="right"
                helpText={t('investments.annualReport.columnHelp.buyUnits')}
                label={t('investments.units')}
              />
            </TableCell>
            <TableCell align="right">
              <ColumnHeader
                align="right"
                helpText={t('investments.annualReport.columnHelp.buyAmount')}
                label={t('common.amount')}
              />
            </TableCell>
            <TableCell align="right">
              <ColumnHeader
                align="right"
                helpText={t('investments.annualReport.columnHelp.buyFees')}
                label={t('investments.feesAndTaxes')}
              />
            </TableCell>
            <TableCell>
              <ColumnHeader
                helpText={t('investments.annualReport.columnHelp.notes')}
                label={t('investments.observations')}
              />
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {props.buys.map((buy) => (
            <TableRow key={buy.transaction_id}>
              <TableCell>{formatDate(buy.date_timestamp)}</TableCell>
              <TableCell align="right">{formatUnits(buy.units)}</TableCell>
              <TableCell align="right">
                {formatNumberAsCurrency(buy.total_price)}
              </TableCell>
              <TableCell align="right">
                {formatNumberAsCurrency(buy.fees_amount)}
              </TableCell>
              <TableCell>{buy.note}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </StyledTableContainer>
  );
};

const getRealizedGainLossLines = (
  summary: AnnualReportSummaryTotals,
  t: TFunction,
) => [
  t('investments.annualReport.underOneYearValue', {
    value: formatNumberAsCurrency(summary.realized_gain_loss_under_one_year),
  }),
  t('investments.annualReport.overOneYearValue', {
    value: formatNumberAsCurrency(summary.realized_gain_loss_over_one_year),
  }),
];

const getFeesLines = (summary: AnnualReportSummaryTotals, t: TFunction) => [
  t('investments.annualReport.otherCostsValue', {
    value: formatNumberAsCurrency(summary.other_costs),
  }),
  ...(summary.internal_fee_units > 0
    ? [
        t('investments.annualReport.internalUnits', {
          units: formatUnits(summary.internal_fee_units),
        }),
      ]
    : []),
];

const SellFifoTable = (props: { sells: AnnualReportSell[] }) => {
  const { t } = useTranslation();

  if (props.sells.length === 0) {
    return (
      <Typography color="text.secondary" variant="body2">
        {t('investments.annualReport.noSells')}
      </Typography>
    );
  }

  return (
    <StyledTableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>
              <ColumnHeader
                helpText={t('investments.annualReport.columnHelp.sellDate')}
                label={t('investments.annualReport.sellDate')}
              />
            </TableCell>
            <TableCell align="right">
              <ColumnHeader
                align="right"
                helpText={t('investments.annualReport.columnHelp.sellUnits')}
                label={t('investments.annualReport.sellUnits')}
              />
            </TableCell>
            <TableCell align="right">
              <ColumnHeader
                align="right"
                helpText={t('investments.annualReport.columnHelp.proceeds')}
                label={t('investments.annualReport.proceeds')}
              />
            </TableCell>
            <TableCell>
              <ColumnHeader
                helpText={t(
                  'investments.annualReport.columnHelp.matchedBuyDate',
                )}
                label={t('investments.annualReport.buyDate')}
              />
            </TableCell>
            <TableCell align="right">
              <ColumnHeader
                align="right"
                helpText={t('investments.annualReport.columnHelp.holdingDays')}
                label={t('investments.annualReport.holdingDays')}
              />
            </TableCell>
            <TableCell align="right">
              <ColumnHeader
                align="right"
                helpText={t('investments.annualReport.columnHelp.matchedUnits')}
                label={t('investments.annualReport.matchedUnits')}
              />
            </TableCell>
            <TableCell align="right">
              <ColumnHeader
                align="right"
                helpText={t(
                  'investments.annualReport.columnHelp.acquisitionCost',
                )}
                label={t('investments.annualReport.acquisitionCost')}
              />
            </TableCell>
            <TableCell align="right">
              <ColumnHeader
                align="right"
                helpText={t(
                  'investments.annualReport.columnHelp.allocatedFees',
                )}
                label={t('investments.annualReport.allocatedFees')}
              />
            </TableCell>
            <TableCell align="right">
              <ColumnHeader
                align="right"
                helpText={t('investments.annualReport.columnHelp.gainLoss')}
                label={t('investments.annualReport.gainLoss')}
              />
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {props.sells.map((sell) => {
            if (sell.fifo_matches.length === 0) {
              return (
                <TableRow key={sell.transaction_id}>
                  <TableCell>{formatDate(sell.date_timestamp)}</TableCell>
                  <TableCell align="right">{formatUnits(sell.units)}</TableCell>
                  <TableCell align="right">
                    {formatNumberAsCurrency(sell.total_price)}
                  </TableCell>
                  <TableCell colSpan={6}>
                    {t('investments.annualReport.noFifoMatches')}
                  </TableCell>
                </TableRow>
              );
            }

            return sell.fifo_matches.map((match) => (
              <TableRow
                key={`${sell.transaction_id}-${match.buy_transaction.transaction_id}-${match.matched_units}`}
              >
                <TableCell>{formatDate(sell.date_timestamp)}</TableCell>
                <TableCell align="right">{formatUnits(sell.units)}</TableCell>
                <TableCell align="right">
                  {formatNumberAsCurrency(match.proceeds)}
                </TableCell>
                <TableCell>
                  <Stack alignItems="center" direction="row" spacing={1}>
                    <span>
                      {formatDate(match.buy_transaction.date_timestamp)}
                    </span>
                    {match.buy_transaction.trx_type ===
                      InvestTransactionType.Income && (
                      <Chip
                        label={t('investments.income')}
                        size="small"
                        variant="outlined"
                      />
                    )}
                  </Stack>
                </TableCell>
                <TableCell align="right">
                  <Stack
                    alignItems="center"
                    direction="row"
                    justifyContent="flex-end"
                    spacing={1}
                  >
                    {match.held_under_one_year && (
                      <Chip
                        color="warning"
                        label={t('investments.annualReport.underOneYear')}
                        size="small"
                        variant="outlined"
                      />
                    )}
                    <Box
                      component="span"
                      sx={{
                        fontVariantNumeric: 'tabular-nums',
                        minWidth: '5ch',
                        textAlign: 'right',
                      }}
                    >
                      {match.holding_days}
                    </Box>
                  </Stack>
                </TableCell>
                <TableCell align="right">
                  {formatUnits(match.matched_units)}
                </TableCell>
                <TableCell align="right">
                  {formatNumberAsCurrency(match.acquisition_cost)}
                </TableCell>
                <TableCell align="right">
                  {formatNumberAsCurrency(match.allocated_fees)}
                </TableCell>
                <TableCell
                  align="right"
                  sx={{
                    color: getValueColor(match.gain_loss),
                    fontWeight: 700,
                  }}
                >
                  {formatNumberAsCurrency(match.gain_loss)}
                </TableCell>
              </TableRow>
            ));
          })}
        </TableBody>
      </Table>
    </StyledTableContainer>
  );
};

const AssetReportSection = (props: { asset: AnnualReportAsset }) => {
  const { t } = useTranslation();
  const getLocalizedAssetType = useGetLocalizedAssetType();

  return (
    <Accordion
      className="invest-report-section"
      disableGutters
      sx={{
        border: 1,
        borderColor: 'divider',
        '&:before': { display: 'none' },
      }}
      variant="outlined"
    >
      <AccordionSummary expandIcon={<ExpandMore />}>
        <Stack
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          spacing={1}
          sx={{ width: '100%' }}
        >
          <Box>
            <Typography variant="h6">
              {props.asset.name}
              {props.asset.ticker ? ` (${props.asset.ticker})` : ''}
            </Typography>
            <Typography color="text.secondary" variant="body2">
              {getLocalizedAssetType.invoke(props.asset.type as AssetType)}
              {props.asset.broker ? `, ${props.asset.broker}` : ''}
            </Typography>
          </Box>
          <Chip
            color={
              props.asset.summary.realized_gain_loss < 0 ? 'warning' : 'success'
            }
            label={formatNumberAsCurrency(
              props.asset.summary.realized_gain_loss,
            )}
            variant="outlined"
          />
        </Stack>
      </AccordionSummary>

      <AccordionDetails>
        <Grid container mt={2} spacing={1}>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <SummaryCard
              helpText={t(
                'investments.annualReport.summaryHelp.assetTotalInvested',
              )}
              title={t('investments.totalInvested')}
              value={formatNumberAsCurrency(props.asset.summary.total_invested)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <SummaryCard
              helpText={t(
                'investments.annualReport.summaryHelp.assetWithdrawn',
              )}
              title={t('investments.annualReport.withdrawn')}
              value={formatNumberAsCurrency(
                props.asset.summary.total_withdrawn,
              )}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <SummaryCard
              helpText={t(
                'investments.annualReport.summaryHelp.assetRealizedGainLoss',
              )}
              secondaryValue={getRealizedGainLossLines(props.asset.summary, t)}
              title={t('investments.annualReport.realizedGainLoss')}
              value={formatNumberAsCurrency(
                props.asset.summary.realized_gain_loss,
              )}
              valueColor={getValueColor(props.asset.summary.realized_gain_loss)}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <SummaryCard
              helpText={t('investments.annualReport.summaryHelp.assetFees')}
              secondaryValue={getFeesLines(props.asset.summary, t)}
              title={t('investments.feesAndTaxes')}
              value={formatNumberAsCurrency(
                props.asset.summary.transaction_fees,
              )}
            />
          </Grid>
        </Grid>

        <Stack mt={2} spacing={2}>
          <WarningList warnings={props.asset.warnings} />
          <Box>
            <Typography mb={1} variant="subtitle1">
              {t('investments.annualReport.buys')}
            </Typography>
            <BuyTable buys={props.asset.buys} />
          </Box>
          <Box>
            <Typography mb={1} variant="subtitle1">
              {t('investments.annualReport.sellsFifo')}
            </Typography>
            <SellFifoTable sells={props.asset.sells} />
          </Box>
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
};

const ReportContent = (props: {
  includedAssets?: string;
  report: AnnualInvestmentReport;
}) => {
  const { t } = useTranslation();

  const summaryItems = useMemo(
    () => [
      {
        helpText: t('investments.annualReport.summaryHelp.totalInvested'),
        title: t('investments.totalInvested'),
        value: formatNumberAsCurrency(props.report.summary.total_invested),
      },
      {
        helpText: t('investments.annualReport.summaryHelp.withdrawn'),
        title: t('investments.annualReport.withdrawn'),
        value: formatNumberAsCurrency(props.report.summary.total_withdrawn),
      },
      {
        helpText: t(
          'investments.annualReport.summaryHelp.annualPortfolioReturn',
        ),
        metrics: props.report.summary.return_metrics,
        title: t('investments.annualReport.annualPortfolioReturn', {
          year: props.report.year,
        }),
        value: formatNumberAsCurrency(
          props.report.summary.return_metrics.absolute_return_value,
        ),
        secondaryValue: formatOptionalPercentage(
          props.report.summary.return_metrics.portfolio_return
            .cumulative_percentage,
        ),
        valueColor: getValueColor(
          props.report.summary.return_metrics.absolute_return_value,
        ),
      },
      {
        helpText: t('investments.annualReport.summaryHelp.realizedGainLoss'),
        title: t('investments.annualReport.realizedGainLoss'),
        secondaryValue: getRealizedGainLossLines(props.report.summary, t),
        value: formatNumberAsCurrency(props.report.summary.realized_gain_loss),
        valueColor: getValueColor(props.report.summary.realized_gain_loss),
      },
      {
        helpText: t('investments.annualReport.summaryHelp.fees'),
        title: t('investments.feesAndTaxes'),
        secondaryValue: getFeesLines(props.report.summary, t),
        value: formatNumberAsCurrency(props.report.summary.transaction_fees),
      },
      {
        helpText: t(
          'investments.annualReport.summaryHelp.beginningEndingValue',
        ),
        title: t('investments.annualReport.beginningEndingValue'),
        value: t('investments.annualReport.beginningValue', {
          value: formatNumberAsCurrency(props.report.summary.beginning_value),
        }),
        secondaryValue: t('investments.annualReport.endingValue', {
          value: formatNumberAsCurrency(props.report.summary.ending_value),
        }),
      },
    ],
    [props.report.summary, props.report.year, t],
  );

  return (
    <Box className="invest-report-print-area">
      <Stack
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        spacing={1}
      >
        <Box>
          <Typography variant="h5">
            {t('investments.annualReport.title', {
              year: props.report.year,
            })}
          </Typography>
          <Typography color="text.secondary" variant="body2">
            {t('investments.annualReport.generatedAt', {
              date: formatGeneratedAt(props.report.generated_at),
            })}
          </Typography>
          {props.includedAssets && (
            <Typography color="text.secondary" variant="body2">
              {t('investments.annualReport.includedAssets', {
                assets: props.includedAssets,
              })}
            </Typography>
          )}
        </Box>
      </Stack>

      <Alert severity="info" sx={{ mt: 2 }} variant="outlined">
        <AlertTitle>{t('investments.annualReport.disclaimerTitle')}</AlertTitle>
        {t('investments.annualReport.disclaimer')}
      </Alert>

      <Box mt={2}>
        <WarningList warnings={props.report.warnings} />
      </Box>

      <Grid container mt={2} spacing={2}>
        {summaryItems.map((item) => (
          <Grid key={item.title} size={{ xs: 12, sm: 6, md: 4 }}>
            <SummaryCard {...item} />
          </Grid>
        ))}
      </Grid>

      <Divider sx={{ my: 3 }} />

      {props.report.assets.length === 0 ? (
        <EmptyView />
      ) : (
        <Stack spacing={2}>
          {props.report.assets.map((asset) => (
            <AssetReportSection asset={asset} key={asset.asset_id} />
          ))}
        </Stack>
      )}
    </Box>
  );
};

// Search by name, ticker or broker.
const filterAssetOptions = createFilterOptions<InvestAsset>({
  stringify: (asset) =>
    `${asset.name} ${asset.ticker ?? ''} ${asset.broker ?? ''}`,
});

const InvestReports = () => {
  const loader = useLoading();
  const snackbar = useSnackbar();
  const { t } = useTranslation();
  const currentYear = getCurrentYear();
  const defaultYear = currentYear - 1;
  const [yearInput, setYearInput] = useState(String(defaultYear));
  const parsedYear = Number(yearInput);
  const isYearValid =
    Number.isInteger(parsedYear) &&
    parsedYear >= MIN_REPORT_YEAR &&
    parsedYear <= currentYear;
  const [reportYear, setReportYear] = useState(defaultYear);
  const { userSessionData } = useUserData();
  const userId = userSessionData?.user_id?.toString() ?? 'anonymous';
  const assetsRequest = useGetAssets();
  const assetOptions = useMemo(
    () =>
      [...(assetsRequest.data ?? [])].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    [assetsRequest.data],
  );
  // Asset ids as strings; null means every asset. Saved per user on this device.
  const [savedAssetIds, setSavedAssetIds] = useState<string[] | null>(() =>
    localStore.getInvestReportAssets(userId),
  );
  // Picks made while the selector is open, applied when it closes.
  const [assetsDraft, setAssetsDraft] = useState<InvestAsset[] | null>(null);
  const [isAssetPickerOpen, setAssetPickerOpen] = useState(false);
  // Deleted assets are dropped; an empty pick is the same as no filter.
  const selectedAssets = useMemo(() => {
    if (!savedAssetIds || !assetsRequest.data) return null;
    const existing = assetOptions.filter((asset) =>
      savedAssetIds.includes(asset.asset_id.toString()),
    );
    return existing.length === 0 || existing.length === assetOptions.length
      ? null
      : existing;
  }, [assetsRequest.data, assetOptions, savedAssetIds]);
  const getAssetLabel = (asset: InvestAsset) =>
    asset.ticker ? `${asset.name} (${asset.ticker})` : asset.name;
  const annualReportRequest = useGetAnnualInvestmentReport(
    reportYear,
    reportYear >= MIN_REPORT_YEAR &&
      reportYear <= currentYear &&
      // Wait for the assets so a saved filter is applied from the first request.
      (savedAssetIds === null || assetsRequest.isSuccess),
    selectedAssets?.map((asset) => asset.asset_id.toString()),
  );

  const applyAssetSelection = (assets: InvestAsset[]) => {
    const next =
      assets.length === 0 || assets.length === assetOptions.length
        ? null
        : assets.map((asset) => asset.asset_id.toString());
    setSavedAssetIds(next);
    localStore.setInvestReportAssets(userId, next);
  };
  const assetsValue = assetsDraft ?? selectedAssets ?? [];

  useEffect(() => {
    if (annualReportRequest.isFetching) {
      loader.showLoading();
    } else {
      loader.hideLoading();
    }
  }, [annualReportRequest.isFetching]);

  useEffect(() => {
    if (annualReportRequest.isError) {
      snackbar.showSnackbar(
        t('common.somethingWentWrongTryAgain'),
        AlertSeverity.ERROR,
      );
    }
  }, [annualReportRequest.isError]);

  const handleGenerate = () => {
    if (!isYearValid) return;
    if (parsedYear === reportYear) {
      void annualReportRequest.refetch();
      return;
    }
    setReportYear(parsedYear);
  };

  const handleExportCsv = () => {
    const report = annualReportRequest.data;
    if (!report) return;
    const csv = buildInvestReportCsv(report, {
      acquisitionCost: t('investments.annualReport.acquisitionCost'),
      acquisitionFees: t('investments.annualReport.csv.acquisitionFees'),
      asset: t('investments.asset'),
      broker: t('investments.broker'),
      buyDate: t('investments.annualReport.buyDate'),
      gainLoss: t('investments.annualReport.gainLoss'),
      heldUnderOneYear: t('investments.annualReport.csv.heldUnderOneYear'),
      holdingDays: t('investments.annualReport.holdingDays'),
      lotSource: t('investments.annualReport.csv.lotSource'),
      lotSourceBuy: t('investments.buy'),
      lotSourceIncome: t('investments.income'),
      matchedUnits: t('investments.annualReport.matchedUnits'),
      proceeds: t('investments.annualReport.proceeds'),
      sellDate: t('investments.annualReport.sellDate'),
      sellFees: t('investments.annualReport.csv.sellFees'),
      ticker: t('investments.ticker'),
    });
    downloadCsvFile(csv, `myfin-fifo-report-${report.year}.csv`);
  };

  const handlePrint = () => {
    const clearPrintMode = () => {
      document.body.classList.remove('invest-report-printing');
    };
    document.body.classList.add('invest-report-printing');
    window.addEventListener('afterprint', clearPrintMode, { once: true });
    window.print();
    window.setTimeout(clearPrintMode, 1000);
  };

  return (
    <Stack spacing={2}>
      <Stack
        alignItems="flex-start"
        className="invest-report-controls"
        direction="row"
        flexWrap="wrap"
        spacing={1}
        sx={{
          // Buttons match the 40px small inputs so the row's edges line up.
          '& > .MuiButton-root': {
            flexBasis: { xs: '100%', sm: 'auto' },
            height: 40,
          },
        }}
        // Controls that don't fit wrap to the next line; on phones each one gets its own.
        useFlexGap
      >
        <TextField
          error={yearInput.length > 0 && !isYearValid}
          helperText={
            yearInput.length > 0 && !isYearValid
              ? t('investments.annualReport.yearValidation', {
                  currentYear,
                })
              : undefined
          }
          inputProps={{
            max: currentYear,
            min: MIN_REPORT_YEAR,
          }}
          label={t('investments.year')}
          onChange={(event) => setYearInput(event.target.value)}
          size="small"
          sx={{ width: { xs: '100%', sm: 120 } }}
          type="number"
          value={yearInput}
        />
        {assetOptions.length > 1 && (
          <Autocomplete
            disableCloseOnSelect
            filterOptions={filterAssetOptions}
            getOptionLabel={getAssetLabel}
            isOptionEqualToValue={(option, value) =>
              option.asset_id === value.asset_id
            }
            multiple
            onChange={(_event, value) => {
              // Removing a chip with the picker closed applies straight away.
              if (isAssetPickerOpen) {
                setAssetsDraft(value);
              } else {
                applyAssetSelection(value);
              }
            }}
            onClose={() => {
              setAssetPickerOpen(false);
              if (assetsDraft) applyAssetSelection(assetsDraft);
              setAssetsDraft(null);
            }}
            onOpen={() => setAssetPickerOpen(true)}
            options={assetOptions}
            renderInput={(params) => (
              <TextField
                {...params}
                label={t('investments.annualReport.assets')}
                // Keep the label up so the "All assets" placeholder shows.
                slotProps={{ inputLabel: { shrink: true } }}
                placeholder={
                  assetsValue.length === 0
                    ? t('investments.annualReport.allAssets')
                    : undefined
                }
              />
            )}
            // One line, like the other controls: the first asset, shortened if needed, then "+N".
            renderValue={(value, getItemProps) => {
              if (value.length === 0) return null;
              const { key, ...firstItemProps } = getItemProps({ index: 0 });
              return (
                <>
                  <Chip
                    key={key}
                    {...firstItemProps}
                    label={getAssetLabel(value[0])}
                    size="small"
                    sx={{ flexShrink: 1, minWidth: 0 }}
                    title={getAssetLabel(value[0])}
                  />
                  {value.length > 1 && (
                    <Typography
                      color="text.secondary"
                      sx={{ flexShrink: 0, px: 0.5 }}
                      variant="body2"
                    >
                      +{value.length - 1}
                    </Typography>
                  )}
                </>
              );
            }}
            renderOption={(optionProps, option, { selected }) => {
              const { key, ...rest } = optionProps;
              return (
                <li key={key} {...rest}>
                  <Checkbox checked={selected} size="small" sx={{ mr: 1 }} />
                  <ListItemText
                    primary={getAssetLabel(option)}
                    secondary={option.broker || undefined}
                  />
                </li>
              );
            }}
            size="small"
            sx={{
              flex: { xs: '1 1 100%', sm: '1 1 260px' },
              maxWidth: { sm: 480 },
              minWidth: { xs: 0, sm: 260 },
              '& .MuiAutocomplete-inputRoot': { flexWrap: 'nowrap' },
            }}
            value={assetsValue}
          />
        )}
        <Button
          disabled={!isYearValid}
          onClick={handleGenerate}
          variant="contained"
        >
          {t('investments.annualReport.generate')}
        </Button>
        <Button
          disabled={!annualReportRequest.data}
          onClick={handlePrint}
          startIcon={<Print />}
          variant="outlined"
        >
          {t('investments.annualReport.print')}
        </Button>
        <Button
          disabled={!annualReportRequest.data}
          onClick={handleExportCsv}
          startIcon={<Download />}
          variant="outlined"
        >
          {t('investments.annualReport.exportCsv')}
        </Button>
      </Stack>

      {annualReportRequest.data && (
        <ReportContent
          includedAssets={selectedAssets?.map(getAssetLabel).join(', ')}
          report={annualReportRequest.data}
        />
      )}
    </Stack>
  );
};

export default InvestReports;
