import { FormControlLabel, Switch } from '@mui/material';
import { useTranslation } from 'react-i18next';
import {
  AlertSeverity,
  useSnackbar,
} from '../../providers/SnackbarProvider.tsx';
import { useUserData } from '../../providers/UserProvider.tsx';
import { useUpdateAnnouncementSettings } from '../../services/auth/authHooks.ts';

const WhatsNewToggle = () => {
  const { t } = useTranslation();
  const snackbar = useSnackbar();
  const { userSessionData } = useUserData();
  const updateSettingsRequest = useUpdateAnnouncementSettings();

  const onChange = (checked: boolean) => {
    updateSettingsRequest.mutate(
      { show_announcements_on_login: checked },
      {
        onError: () => {
          snackbar.showSnackbar(
            t('common.somethingWentWrongTryAgain'),
            AlertSeverity.ERROR,
          );
        },
      },
    );
  };

  return (
    <FormControlLabel
      control={
        <Switch
          checked={userSessionData?.show_announcements_on_login ?? true}
          disabled={updateSettingsRequest.isPending}
          onChange={(_, checked) => onChange(checked)}
        />
      }
      label={t('profile.whatsNewSwitch')}
    />
  );
};

export default WhatsNewToggle;
