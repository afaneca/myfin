import { Alert, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import AnnualPlanningToggle from './AnnualPlanningToggle.tsx';

/**
 * Features that are available to try before their official release. Each one is opt-in per user and can still
 * change, so they are grouped here instead of next to the regular settings.
 */
const ExperimentalFeatures = () => {
  const { t } = useTranslation();

  return (
    <Stack gap={3}>
      <Alert severity="info" variant="outlined">
        {t('profile.experimentalFeaturesNote')}
      </Alert>
      <Stack gap={1}>
        <Typography variant="subtitle1" fontWeight={600}>
          {t('profile.annualPlanning')}
        </Typography>
        <AnnualPlanningToggle />
      </Stack>
    </Stack>
  );
};

export default ExperimentalFeatures;
