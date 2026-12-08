import { Chip, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import Grid from '@mui/material/Grid';
import { useTranslation } from 'react-i18next';
import {
  useGetAnnualPlanConfig,
  useGetAnnualPlanOverview,
} from '../../../services/budget/budgetHooks.ts';
import { useGetCategories } from '../../../services/category/CategoryHooks.tsx';
import { useFormatNumberAsCurrency } from '../../../utils/textHooks.ts';

type Props = {
  categoryId: bigint;
  year: number;
};

/** The category's Year planner setup (margin, what is free and its surplus rules), shown in its budget tooltip. */
const YearPlanTooltipSection = ({ categoryId, year }: Props) => {
  const { t } = useTranslation();
  const formatNumberAsCurrency = useFormatNumberAsCurrency();
  const overview = useGetAnnualPlanOverview(year).data;
  const enabled = overview?.enabled === true;
  const config = useGetAnnualPlanConfig(year, enabled).data;
  const categories = useGetCategories().data;

  if (!overview?.enabled || !config) return null;

  const id = categoryId.toString();
  const planned = overview.categories.find(
    (category) => category.category_id.toString() === id,
  );
  const outgoing = config.routes.filter(
    (route) => route.source_category_id.toString() === id,
  );
  const incoming = config.routes.filter(
    (route) => route.destination_category_id.toString() === id,
  );
  if (!planned && outgoing.length === 0 && incoming.length === 0) return null;

  const nameOf = (otherId: bigint) =>
    categories?.find(
      (category) => category.category_id.toString() === otherId.toString(),
    )?.name ?? '-';

  const row = (label: string, value: ReactNode) => (
    <>
      <Grid size={6}>
        <Typography variant="caption">{label}</Typography>
      </Grid>
      <Grid sx={{ textAlign: 'right' }} size={6}>
        {value}
      </Grid>
    </>
  );

  return (
    <>
      <Typography
        variant="overline"
        color="text.secondary"
        sx={{ display: 'block', mt: 1, lineHeight: 2 }}
      >
        {t('budgetDetails.yearPlan.title')}
      </Typography>
      <Grid container spacing={1} size={12} sx={{ mb: 1 }}>
        {planned && (
          <>
            {row(
              t('budgetDetails.yearPlan.margin'),
              <Chip
                size="small"
                label={formatNumberAsCurrency.invoke(planned.margin)}
              />,
            )}
            {row(
              t('budgetDetails.yearPlan.freeNow'),
              <Chip
                size="small"
                color={planned.free_now < 0 ? 'error' : 'success'}
                variant="outlined"
                label={formatNumberAsCurrency.invoke(planned.free_now)}
              />,
            )}
            {row(
              t('budgetDetails.yearPlan.surplus'),
              <Typography variant="caption">
                {planned.keep_surplus
                  ? t('budgetDetails.yearPlan.staysInCategory')
                  : t('budgetDetails.yearPlan.leavesBudget')}
              </Typography>,
            )}
          </>
        )}
        {(outgoing.length > 0 || incoming.length > 0) && (
          <Grid size={12}>
            <Typography variant="caption" color="text.secondary">
              {t('budgetDetails.yearPlan.rules')}
            </Typography>
            <Stack gap={0.25}>
              {outgoing.map((route) => (
                <Typography
                  key={`out-${route.destination_category_id.toString()}`}
                  variant="caption"
                >
                  {t('budgetDetails.yearPlan.ruleOut', {
                    category: nameOf(route.destination_category_id),
                    percent: route.percent,
                  })}
                </Typography>
              ))}
              {incoming.map((route) => (
                <Typography
                  key={`in-${route.source_category_id.toString()}`}
                  variant="caption"
                >
                  {t('budgetDetails.yearPlan.ruleIn', {
                    category: nameOf(route.source_category_id),
                    percent: route.percent,
                  })}
                </Typography>
              ))}
            </Stack>
          </Grid>
        )}
      </Grid>
    </>
  );
};

export default YearPlanTooltipSection;
