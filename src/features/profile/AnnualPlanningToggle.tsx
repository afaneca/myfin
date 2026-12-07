import { FormControlLabel, Stack, Switch, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import {
  AlertSeverity,
  useSnackbar,
} from '../../providers/SnackbarProvider.tsx';
import { useUserData } from '../../providers/UserProvider.tsx';
import { useSetAnnualPlanning } from '../../services/auth/authHooks.ts';

const AnnualPlanningToggle = () => {
  const { t } = useTranslation();
  const snackbar = useSnackbar();
  const { userSessionData, partiallyUpdateUserSessionData } = useUserData();
  const setAnnualPlanningRequest = useSetAnnualPlanning();
  const enabled = Boolean(userSessionData?.annual_planning_enabled);

  const onChange = (checked: boolean) => {
    setAnnualPlanningRequest.mutate(checked, {
      onSuccess: (data) => {
        partiallyUpdateUserSessionData({
          annual_planning_enabled: data.annual_planning_enabled,
        });
      },
      onError: () => {
        snackbar.showSnackbar(
          t('common.somethingWentWrongTryAgain'),
          AlertSeverity.ERROR,
        );
      },
    });
  };

  return (
    <Stack gap={1}>
      <Typography variant="body2" color="text.secondary">
        {t('profile.annualPlanningDescription')}
      </Typography>
      <FormControlLabel
        control={
          <Switch
            checked={enabled}
            disabled={setAnnualPlanningRequest.isPending}
            onChange={(_, checked) => onChange(checked)}
          />
        }
        label={t('profile.annualPlanningSwitch')}
      />
    </Stack>
  );
};

export default AnnualPlanningToggle;
