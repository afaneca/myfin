import {
  alpha,
  Box,
  Stack,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { useTranslation } from 'react-i18next';
import type {
  AnnualPlanCategory,
  AnnualPlanPace,
} from '../../../services/budget/budgetServices.ts';
import { getMonthsFullName } from '../../../utils/dateUtils.ts';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';

export const paceColor = (theme: Theme, pace: AnnualPlanPace) => {
  switch (pace) {
    case 'green':
      return theme.palette.success.main;
    case 'amber':
      return theme.palette.warning.main;
    case 'red':
      return theme.palette.error.main;
    default:
      return theme.palette.text.secondary;
  }
};

export const paceRank = (pace: AnnualPlanPace | undefined) => {
  switch (pace) {
    case 'red':
      return 0;
    case 'amber':
      return 1;
    case 'green':
      return 2;
    case 'none':
      return 3;
    default:
      return 4;
  }
};

const percentage = (value: number, total: number) =>
  total > 0 ? Math.round((value / total) * 100) : 0;

type Props = {
  plan: AnnualPlanCategory;
  yearFraction: number;
  currentMonth: number;
};

/** Big "free now" figure with the pace sentence and an envelope bar with a marker for the expected spending. */
export const PlanHeadline = ({
  plan,
  yearFraction,
}: Omit<Props, 'currentMonth'>) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const color = paceColor(theme, plan.pace);
  const spentShare = percentage(plan.spent_ytd, plan.envelope);
  const expectedShare = percentage(plan.expected_to_date, plan.envelope);
  const barSpent = Math.min(spentShare, 100);
  const barExpected = Math.min(expectedShare, 100);

  return (
    <Box>
      <Typography variant="caption" color="text.secondary">
        {t('budgetYear.plan.freeNow')}
      </Typography>
      <Typography
        variant="h4"
        fontWeight={700}
        sx={{
          color: plan.free_now < 0 ? 'error.main' : 'text.primary',
          lineHeight: 1.1,
        }}
      >
        {formatNumberAsCurrency.invoke(plan.free_now)}
      </Typography>
      {plan.pace !== 'none' && (
        <Typography variant="body2" fontWeight={600} sx={{ color, mt: 0.5 }}>
          {t(`budgetYear.plan.pace.${plan.pace}`)}
        </Typography>
      )}
      <Typography variant="body2" color="text.secondary" mt={0.5}>
        {t('budgetYear.plan.paceSentence', {
          spent: spentShare,
          year: Math.round(yearFraction * 100),
          envelope: formatNumberAsCurrency.invoke(plan.envelope),
        })}
      </Typography>
      <Tooltip
        title={t('budgetYear.plan.envelopeBarTooltip', {
          spent: formatNumberAsCurrency.invoke(plan.spent_ytd),
          expected: formatNumberAsCurrency.invoke(plan.expected_to_date),
          envelope: formatNumberAsCurrency.invoke(plan.envelope),
        })}
        placement="top"
      >
        <Box
          role="img"
          aria-label={t('budgetYear.plan.envelopeBarTooltip', {
            spent: formatNumberAsCurrency.invoke(plan.spent_ytd),
            expected: formatNumberAsCurrency.invoke(plan.expected_to_date),
            envelope: formatNumberAsCurrency.invoke(plan.envelope),
          })}
          sx={{
            position: 'relative',
            height: 14,
            mt: 1,
            borderRadius: 7,
            backgroundColor: alpha(theme.palette.text.primary, 0.08),
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              width: `${barSpent}%`,
              borderRadius: 7,
              backgroundColor:
                plan.pace === 'none' ? theme.palette.info.main : color,
            }}
          />
          {plan.pace !== 'none' && (
            <Box
              sx={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: `calc(${barExpected}% - 1px)`,
                width: 2,
                backgroundColor: theme.palette.text.primary,
              }}
            />
          )}
        </Box>
      </Tooltip>
    </Box>
  );
};

/** Line-by-line statement of where "free now" comes from. */
export const PoolStatement = ({
  plan,
  currentMonth,
}: Omit<Props, 'yearFraction'>) => {
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const closedMonths = plan.months.filter(
    (month) => month.is_closed && month.has_budget,
  );
  const closedSurplus =
    Math.round(
      closedMonths.reduce(
        (sum, month) => sum + month.planned - month.actual,
        0,
      ) * 100,
    ) / 100;
  const signed = (value: number) =>
    `${value >= 0 ? '+' : '−'} ${formatNumberAsCurrency.invoke(Math.abs(value))}`;

  const lines: Array<{ label: string; value: number }> = [
    { label: t('budgetYear.plan.statement.margin'), value: plan.margin },
  ];
  if (closedMonths.length > 0) {
    lines.push({
      label: t('budgetYear.plan.statement.closedMonths', {
        from: getMonthsFullName(closedMonths[0].month),
        to: getMonthsFullName(closedMonths[closedMonths.length - 1].month),
      }),
      value: closedSurplus,
    });
  }
  if (plan.received > 0) {
    lines.push({
      label: t('budgetYear.plan.statement.received'),
      value: plan.received,
    });
  }
  if (plan.routed_out > 0) {
    lines.push({
      label: t('budgetYear.plan.statement.routedOut'),
      value: -plan.routed_out,
    });
  }
  if (currentMonth > 0) {
    lines.push({
      label: t('budgetYear.plan.statement.thisMonth', {
        month: getMonthsFullName(currentMonth),
      }),
      value: plan.this_month_remaining,
    });
  }

  return (
    <Box
      component="dl"
      sx={{
        m: 0,
        display: 'grid',
        gridTemplateColumns: '1fr auto',
        columnGap: 2,
        rowGap: 0.5,
        fontSize: 14,
      }}
    >
      {lines.map((line) => (
        <Box key={line.label} sx={{ display: 'contents' }}>
          <Typography component="dt" variant="body2" color="text.secondary">
            {line.label}
          </Typography>
          <Typography
            component="dd"
            variant="body2"
            sx={{
              m: 0,
              textAlign: 'right',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {signed(line.value)}
          </Typography>
        </Box>
      ))}
      <Typography
        component="dt"
        variant="body2"
        fontWeight={700}
        sx={{ borderTop: '1px solid', borderColor: 'divider', pt: 0.5 }}
      >
        {t('budgetYear.plan.freeNow')}
      </Typography>
      <Typography
        component="dd"
        variant="body2"
        fontWeight={700}
        sx={{
          m: 0,
          textAlign: 'right',
          borderTop: '1px solid',
          borderColor: 'divider',
          pt: 0.5,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {formatNumberAsCurrency.invoke(plan.free_now)}
      </Typography>
    </Box>
  );
};

/** Compact "free now" figure for list rows. */
export const PlanCompact = ({ plan }: { plan: AnnualPlanCategory }) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  return (
    <Tooltip
      title={plan.pace !== 'none' ? t(`budgetYear.plan.pace.${plan.pace}`) : ''}
      placement="top"
    >
      <Stack direction="row" alignItems="baseline" gap={0.5}>
        <Box
          sx={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            backgroundColor: paceColor(theme, plan.pace),
            alignSelf: 'center',
          }}
        />
        <Typography variant="body2" color="text.secondary">
          {t('budgetYear.plan.freeNow')}
        </Typography>
        <Typography
          variant="body2"
          fontWeight={700}
          sx={{ color: plan.free_now < 0 ? 'error.main' : 'text.primary' }}
        >
          {formatNumberAsCurrency.invoke(plan.free_now)}
        </Typography>
      </Stack>
    </Tooltip>
  );
};
