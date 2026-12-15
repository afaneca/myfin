import Link from '@mui/material/Link';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useTranslation } from 'react-i18next';
import PercentageChip from '../../components/PercentageChip.tsx';
import { PeriodReturnMetrics } from '../../services/invest/investServices.ts';
import { getPersonalReturn } from './personalReturn.ts';
import { RETURN_WARNINGS_DOCS_URL } from './stabilityIssues.ts';

/**
 * The main return figure for a single asset. The time-weighted return stays in the details, and
 * is shown here only when there is no personal return, e.g. for units received for free.
 */
const PersonalReturnChip = (props: {
  hideIcon?: boolean;
  metrics?: PeriodReturnMetrics;
}) => {
  const { t } = useTranslation();
  const personalReturn = getPersonalReturn(props.metrics);
  const timeWeighted = props.metrics?.portfolio_return.cumulative_percentage;

  if (
    !personalReturn &&
    (timeWeighted === null || timeWeighted === undefined)
  ) {
    return (
      <Typography color="text.secondary" variant="caption">
        -
      </Typography>
    );
  }

  const tooltip = !personalReturn
    ? 'investments.returnMetrics.timeWeightedChipFallback'
    : personalReturn.perYear
      ? 'investments.returnMetrics.personalReturnChipPerYear'
      : 'investments.returnMetrics.personalReturnChipPeriod';

  return (
    <Tooltip
      arrow
      title={
        personalReturn ? (
          t(tooltip)
        ) : (
          <>
            {t(tooltip)}{' '}
            <Link
              color="inherit"
              href={RETURN_WARNINGS_DOCS_URL}
              rel="noopener"
              target="_blank"
            >
              {t('investments.returnMetrics.learnMore')}
            </Link>
          </>
        )
      }
    >
      <span>
        <PercentageChip
          hideIcon={props.hideIcon}
          labelSuffix={
            personalReturn?.perYear
              ? t('investments.returnMetrics.perYearSuffix')
              : undefined
          }
          percentage={personalReturn?.percentage ?? (timeWeighted as number)}
          sx={{ '& .MuiChip-label': { fontSize: '0.9em' } }}
        />
      </span>
    </Tooltip>
  );
};

export default PersonalReturnChip;
