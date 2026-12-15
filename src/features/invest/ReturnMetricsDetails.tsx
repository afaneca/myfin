import { HelpOutline } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Link,
  Paper,
  Stack,
  Tooltip,
  SxProps,
  Theme,
  Typography,
  alpha,
} from '@mui/material';
import { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  PeriodReturnMetrics,
  ReturnMetricStatus,
} from '../../services/invest/investServices.ts';
import {
  formatNumberAsCurrency,
  formatNumberAsPercentage,
} from '../../utils/textUtils.ts';
import {
  STABILITY_ISSUES,
  describeStabilityIssues,
} from './stabilityIssues.ts';
import { getPersonalReturn } from './personalReturn.ts';

const formatPercentage = (value: number | null) => {
  if (value === null || !Number.isFinite(value)) return '-';
  return formatNumberAsPercentage(value, true);
};

const MetricLine = (props: {
  description: string;
  label: string;
  secondaryValue?: string;
  value: string;
}) => (
  <Box>
    <Stack
      direction="row"
      justifyContent="space-between"
      spacing={2}
      sx={{ alignItems: 'flex-start' }}
    >
      <Typography fontWeight={700} variant="body2">
        {props.label}
      </Typography>
      <Box sx={{ minWidth: 132, textAlign: 'right' }}>
        <Typography fontWeight={700} variant="body2">
          {props.value}
        </Typography>
        {props.secondaryValue && (
          <Typography color="text.secondary" variant="caption">
            {props.secondaryValue}
          </Typography>
        )}
      </Box>
    </Stack>
    <Typography color="text.secondary" display="block" variant="caption">
      {props.description}
    </Typography>
  </Box>
);

const signColor = (value: number | null | undefined) =>
  value === null ||
  value === undefined ||
  !Number.isFinite(value) ||
  value === 0
    ? 'text.primary'
    : value > 0
      ? 'success.main'
      : 'error.main';

// Nested Paper has no elevation overlay, so its own background is darker than the dialog in
// dark themes. Lift the cards slightly above the dialog surface instead, in every theme.
const cardSurface: SxProps<Theme> = {
  bgcolor: (theme) =>
    theme.palette.mode === 'dark'
      ? alpha(theme.palette.common.white, 0.06)
      : theme.palette.background.default,
};

const DetailPanel = (props: {
  alerts?: Array<{ docsUrl: string; text: string }>;
  description: string;
  label: string;
  metadata?: Array<{ label: string; value: string }>;
  prominent?: boolean;
  secondaryValue?: string;
  value: string;
  valueColor?: string;
}) => (
  <Paper
    sx={{ ...cardSurface, height: '100%', p: props.prominent ? 2.5 : 2 }}
    variant="outlined"
  >
    <Stack spacing={1.25}>
      <Box>
        <Typography
          color="text.secondary"
          fontWeight={600}
          variant={props.prominent ? 'subtitle2' : 'body2'}
        >
          {props.label}
        </Typography>
        <Stack
          alignItems="baseline"
          direction="row"
          flexWrap="wrap"
          columnGap={1}
        >
          <Typography
            color={props.valueColor ?? 'text.primary'}
            fontWeight={700}
            variant={props.prominent ? 'h4' : 'h6'}
          >
            {props.value}
          </Typography>
          {props.secondaryValue && (
            <Typography color="text.secondary" variant="body2">
              {props.secondaryValue}
            </Typography>
          )}
        </Stack>
      </Box>
      <Typography variant="body2">{props.description}</Typography>
      {props.alerts?.map((alert) => (
        <Alert key={alert.text} severity="warning" variant="outlined">
          {alert.text} <LearnMoreLink href={alert.docsUrl} />
        </Alert>
      ))}
      {props.metadata && props.metadata.length > 0 && (
        <Stack spacing={0.5}>
          {props.metadata.map((item) => (
            <Typography
              color="text.secondary"
              key={`${item.label}-${item.value}`}
              variant="caption"
            >
              {item.label}:{' '}
              <Box component="span" color="text.primary" fontWeight={600}>
                {item.value}
              </Box>
            </Typography>
          ))}
        </Stack>
      )}
    </Stack>
  </Paper>
);

const LearnMoreLink = (props: { color?: string; href: string }) => {
  const { t } = useTranslation();
  return (
    <Link
      color={props.color}
      href={props.href}
      onClick={(event) => event.stopPropagation()}
      rel="noopener"
      target="_blank"
    >
      {t('investments.returnMetrics.learnMore')}
    </Link>
  );
};

const CashFlowItem = (props: {
  color?: string;
  emphasized?: boolean;
  label: string;
  value: string;
}) => (
  <Box>
    <Typography color="text.secondary" variant="body2">
      {props.label}
    </Typography>
    <Typography
      color={props.color ?? 'text.primary'}
      fontWeight={props.emphasized ? 700 : 600}
      variant={props.emphasized ? 'h6' : 'subtitle1'}
    >
      {props.value}
    </Typography>
  </Box>
);

const formatStatus = (
  t: TFunction<'translation', undefined>,
  status: ReturnMetricStatus,
) => {
  switch (status) {
    case 'no_solution':
      return t('investments.returnMetrics.statusNoSolution');
    case 'insufficient_data':
      return t('investments.returnMetrics.statusInsufficientData');
    case 'invalid_data':
      return t('investments.returnMetrics.statusInvalidData');
    case 'ok':
      return '';
  }
};

const statusMetadata = (
  t: TFunction<'translation', undefined>,
  status: ReturnMetricStatus,
) =>
  status === 'ok'
    ? []
    : [
        {
          label: t('investments.returnMetrics.status'),
          value: formatStatus(t, status),
        },
      ];

const issueMetadata = (
  t: TFunction<'translation', undefined>,
  issues: PeriodReturnMetrics['portfolio_return']['data_issues'],
) => [
  ...(issues ?? [])
    .filter((issue) => !STABILITY_ISSUES.includes(issue.code))
    .map((issue) => ({
      label: t('investments.returnMetrics.dataIssue'),
      value:
        issue.code === 'missing_opening_valuation' && issue.asset_name
          ? t('investments.snapshotIssues.missingOpeningAsset', {
              asset: issue.asset_name,
              year: issue.year - 1,
            })
          : t(`investments.snapshotIssues.${issue.code}`, {
              asset: issue.asset_name,
              date:
                issue.month === undefined
                  ? `${issue.year}`
                  : `${issue.month}/${issue.year}`,
            }),
    })),
];

const ReturnMetricsDetails = (props: {
  ariaLabel: string;
  performanceReturnHelp?: string;
  performanceReturnLabel?: string;
  metrics: PeriodReturnMetrics;
  /** Single assets lead with personal return; portfolio and asset class totals with TWR. */
  primaryReturn?: 'personal' | 'timeWeighted';
  title?: string;
}) => {
  const { t, i18n } = useTranslation();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const performanceReturnLabel =
    props.performanceReturnLabel ??
    t('investments.returnMetrics.portfolioReturn');
  const performanceReturnHelp =
    props.performanceReturnHelp ??
    t('investments.returnMetrics.portfolioReturnHelp');
  const shortPeriod = (props.metrics.duration_days ?? 0) < 365;
  const portfolioAnnualized =
    !shortPeriod &&
    props.metrics.portfolio_return.annualized_percentage !== null
      ? t('investments.returnMetrics.annualizedValue', {
          value: formatPercentage(
            props.metrics.portfolio_return.annualized_percentage,
          ),
        })
      : undefined;
  const stabilityIssues = describeStabilityIssues(
    t,
    i18n.language,
    props.metrics.portfolio_return.data_issues,
  );
  const hasStabilityWarning = stabilityIssues.length > 0;
  const personalFirst = props.primaryReturn === 'personal';
  const personalReturn = getPersonalReturn(props.metrics);

  const personalLine = (
    <MetricLine
      description={t('investments.returnMetrics.personalReturnHelp')}
      label={t('investments.returnMetrics.personalReturnXirr')}
      secondaryValue={
        personalReturn
          ? t(
              personalReturn.perYear
                ? 'investments.returnMetrics.perYear'
                : 'investments.returnMetrics.forThisPeriod',
            )
          : undefined
      }
      value={formatPercentage(personalReturn?.percentage ?? null)}
    />
  );

  const personalPanel = (prominent: boolean) => (
    <DetailPanel
      description={t('investments.returnMetrics.personalReturnHelp')}
      label={t('investments.returnMetrics.personalReturnXirr')}
      metadata={statusMetadata(t, props.metrics.personal_return.status)}
      prominent={prominent}
      secondaryValue={
        personalReturn
          ? t(
              personalReturn.perYear
                ? 'investments.returnMetrics.perYear'
                : 'investments.returnMetrics.forThisPeriod',
            )
          : undefined
      }
      value={formatPercentage(personalReturn?.percentage ?? null)}
      valueColor={signColor(personalReturn?.percentage)}
    />
  );

  const timeWeightedPanel = (prominent: boolean) => (
    <DetailPanel
      alerts={stabilityIssues}
      description={performanceReturnHelp}
      label={performanceReturnLabel}
      metadata={[
        ...statusMetadata(t, props.metrics.portfolio_return.status),
        ...issueMetadata(t, props.metrics.portfolio_return.data_issues),
      ]}
      prominent={prominent}
      secondaryValue={portfolioAnnualized}
      value={formatPercentage(
        props.metrics.portfolio_return.cumulative_percentage,
      )}
      valueColor={signColor(
        props.metrics.portfolio_return.cumulative_percentage,
      )}
    />
  );

  return (
    <>
      <Tooltip
        arrow
        enterTouchDelay={0}
        leaveTouchDelay={8000}
        placement="top"
        slotProps={{ tooltip: { sx: { maxWidth: 520 } } }}
        title={
          <Stack spacing={1.2} sx={{ p: 0.5, width: 440 }}>
            {personalFirst && personalLine}
            <MetricLine
              description={t('investments.returnMetrics.absoluteReturnHelp')}
              label={t('investments.returnMetrics.absoluteReturn')}
              value={formatNumberAsCurrency(
                props.metrics.absolute_return_value,
              )}
            />
            <MetricLine
              description={performanceReturnHelp}
              label={performanceReturnLabel}
              secondaryValue={portfolioAnnualized}
              value={formatPercentage(
                props.metrics.portfolio_return.cumulative_percentage,
              )}
            />
            {hasStabilityWarning && (
              <Box
                sx={{
                  bgcolor: 'warning.main',
                  borderRadius: 1,
                  color: 'warning.contrastText',
                  p: 1,
                }}
              >
                <Typography fontWeight={700} variant="body2">
                  {t('investments.returnMetrics.stabilityNotice')}
                </Typography>
                {stabilityIssues.map((issue) => (
                  <Typography
                    display="block"
                    key={issue.code}
                    variant="caption"
                  >
                    {issue.text}{' '}
                    <LearnMoreLink color="inherit" href={issue.docsUrl} />
                  </Typography>
                ))}
              </Box>
            )}
            {!personalFirst && personalLine}
            <MetricLine
              description={t('investments.returnMetrics.simpleRoiHelp')}
              label={t('investments.returnMetrics.simpleRoi')}
              value={formatPercentage(props.metrics.simple_roi.percentage)}
            />
            <Box>
              <Typography fontWeight={700} variant="body2">
                {t('investments.returnMetrics.cashFlows')}
              </Typography>
              <Typography color="text.secondary" variant="caption">
                {t('investments.returnMetrics.cashFlowsHelp', {
                  contributions: formatNumberAsCurrency(
                    props.metrics.cash_flows.contributions,
                  ),
                  withdrawals: formatNumberAsCurrency(
                    props.metrics.cash_flows.withdrawals,
                  ),
                  net: formatNumberAsCurrency(props.metrics.cash_flows.net),
                })}
              </Typography>
            </Box>
          </Stack>
        }
      >
        <IconButton
          aria-label={props.ariaLabel}
          onClick={(event) => {
            event.stopPropagation();
            setIsDialogOpen(true);
          }}
          onMouseDown={(event) => event.stopPropagation()}
          size="small"
          sx={{
            ml: 0.5,
            color: hasStabilityWarning ? 'warning.main' : 'text.secondary',
            opacity: hasStabilityWarning ? 1 : 0.75,
          }}
        >
          <HelpOutline sx={{ fontSize: 16 }} />
        </IconButton>
      </Tooltip>
      <Dialog
        fullWidth
        maxWidth="md"
        onClose={() => setIsDialogOpen(false)}
        open={isDialogOpen}
      >
        <DialogTitle>
          {props.title ?? t('investments.returnMetrics.dialogTitle')}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Box
              sx={{
                display: 'grid',
                gap: 2,
                gridTemplateColumns: {
                  xs: '1fr',
                  sm: 'repeat(2, minmax(0, 1fr))',
                },
              }}
            >
              {personalFirst ? personalPanel(true) : timeWeightedPanel(true)}
              <DetailPanel
                description={t('investments.returnMetrics.absoluteReturnHelp')}
                label={t('investments.returnMetrics.absoluteReturn')}
                prominent
                value={formatNumberAsCurrency(
                  props.metrics.absolute_return_value,
                )}
                valueColor={signColor(props.metrics.absolute_return_value)}
              />
              {personalFirst ? timeWeightedPanel(false) : personalPanel(false)}
              <DetailPanel
                description={t('investments.returnMetrics.simpleRoiHelp')}
                label={t('investments.returnMetrics.simpleRoi')}
                metadata={[
                  {
                    label: t('investments.returnMetrics.denominator'),
                    value:
                      props.metrics.simple_roi.denominator === null
                        ? '-'
                        : formatNumberAsCurrency(
                            props.metrics.simple_roi.denominator,
                          ),
                  },
                  ...statusMetadata(t, props.metrics.simple_roi.status),
                ]}
                value={formatPercentage(props.metrics.simple_roi.percentage)}
                valueColor={signColor(props.metrics.simple_roi.percentage)}
              />
            </Box>
            <Paper sx={{ ...cardSurface, p: 2 }} variant="outlined">
              <Typography fontWeight={700} variant="subtitle1">
                {t('investments.returnMetrics.cashFlows')}
              </Typography>
              <Typography gutterBottom variant="body2">
                {t('investments.returnMetrics.cashFlowsDescription')}
              </Typography>
              <Divider sx={{ my: 1.5 }} />
              <Box
                sx={{
                  display: 'grid',
                  gap: 2,
                  gridTemplateColumns: {
                    xs: 'repeat(2, minmax(0, 1fr))',
                    md: 'repeat(5, minmax(0, 1fr))',
                  },
                }}
              >
                <CashFlowItem
                  emphasized
                  label={t('investments.returnMetrics.netFlow')}
                  value={formatNumberAsCurrency(props.metrics.cash_flows.net)}
                />
                <CashFlowItem
                  color="success.main"
                  label={t('investments.contributions')}
                  value={formatNumberAsCurrency(
                    props.metrics.cash_flows.contributions,
                  )}
                />
                <CashFlowItem
                  color="error.main"
                  label={t('investments.withdrawals')}
                  value={formatNumberAsCurrency(
                    props.metrics.cash_flows.withdrawals,
                  )}
                />
                <CashFlowItem
                  label={t('investments.returnMetrics.externalIncome')}
                  value={formatNumberAsCurrency(
                    props.metrics.cash_flows.external_income,
                  )}
                />
                <CashFlowItem
                  label={t('investments.returnMetrics.feesAndCosts')}
                  value={formatNumberAsCurrency(
                    props.metrics.cash_flows.fees_and_costs,
                  )}
                />
              </Box>
            </Paper>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setIsDialogOpen(false)}>
            {t('common.close')}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default ReturnMetricsDetails;
