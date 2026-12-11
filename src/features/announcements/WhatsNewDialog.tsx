import { useState } from 'react';
import ArrowForward from '@mui/icons-material/ArrowForward';
import Close from '@mui/icons-material/Close';
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  MobileStepper,
  Stack,
  Typography,
} from '@mui/material';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import AnnouncementTagChip from './AnnouncementTagChip.tsx';
import type { Announcement } from './announcements.ts';
import { formatAnnouncementDate } from './formatAnnouncementDate.ts';

type Props = {
  /** One page per announcement, in this order. */
  announcements: Announcement[];
  initialIndex?: number;
  /** Opened by itself with the unseen updates, instead of from the list. */
  isAfterLogin: boolean;
  onClose: (dontShowAfterLogin: boolean) => void;
};

const WhatsNewDialog = ({
  announcements,
  initialIndex = 0,
  isAfterLogin,
  onClose,
}: Props) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [index, setIndex] = useState(initialIndex);
  const [dontShowAfterLogin, setDontShowAfterLogin] = useState(false);
  const { key, date, version, tag, image, route } = announcements[index];
  const isLastPage = index === announcements.length - 1;

  const close = () => onClose(dontShowAfterLogin);

  return (
    <Dialog
      open
      onClose={close}
      fullWidth
      maxWidth="sm"
      aria-labelledby="whats-new-dialog-title"
    >
      <DialogTitle id="whats-new-dialog-title" sx={{ pr: 7 }}>
        {t('whatsNew.dialogTitle')}
        {isAfterLogin && (
          <Typography
            component="span"
            variant="body2"
            color="text.secondary"
            display="block"
          >
            {t('whatsNew.updatesSinceLastVisit', {
              count: announcements.length,
            })}
          </Typography>
        )}
      </DialogTitle>
      <IconButton
        aria-label={t('common.close')}
        onClick={close}
        sx={{ position: 'absolute', right: 8, top: 8 }}
      >
        <Close />
      </IconButton>
      <DialogContent>
        {image && (
          <Box
            component="img"
            src={image}
            alt=""
            sx={{
              display: 'block',
              width: '100%',
              aspectRatio: '2 / 1',
              objectFit: 'cover',
              objectPosition: 'top left',
              borderRadius: 2,
              border: 1,
              borderColor: 'divider',
              mb: 2,
            }}
          />
        )}
        <Stack direction="row" alignItems="center" gap={1} mb={1}>
          <AnnouncementTagChip tag={tag} />
          <Typography variant="caption" color="text.secondary">
            {t('whatsNew.versionAndDate', {
              version,
              date: formatAnnouncementDate(date, i18n.language),
            })}
          </Typography>
        </Stack>
        <Typography variant="h6" component="h3" fontWeight={600} gutterBottom>
          {t(`announcements.${key}.title`)}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {t(`announcements.${key}.body`)}
        </Typography>
        {route && (
          <Button
            variant="outlined"
            size="small"
            endIcon={<ArrowForward />}
            onClick={() => {
              close();
              navigate(route);
            }}
            sx={{ mt: 2 }}
          >
            {t(`announcements.${key}.cta`)}
          </Button>
        )}
      </DialogContent>
      <Divider />
      <DialogActions sx={{ px: 3, py: 1.5, flexWrap: 'wrap' }}>
        {isAfterLogin && (
          <FormControlLabel
            control={
              <Checkbox
                size="small"
                checked={dontShowAfterLogin}
                onChange={(_, checked) => setDontShowAfterLogin(checked)}
              />
            }
            label={t('whatsNew.dontShowAfterLogin')}
            slotProps={{ typography: { variant: 'body2' } }}
          />
        )}
        <Box flexGrow={1} />
        {announcements.length > 1 && (
          <MobileStepper
            variant="dots"
            position="static"
            steps={announcements.length}
            activeStep={index}
            backButton={null}
            nextButton={null}
            sx={{ background: 'transparent' }}
          />
        )}
        {index > 0 && (
          <Button onClick={() => setIndex(index - 1)}>
            {t('whatsNew.back')}
          </Button>
        )}
        <Button
          variant="contained"
          onClick={isLastPage ? close : () => setIndex(index + 1)}
        >
          {isLastPage ? t('whatsNew.gotIt') : t('common.next')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default WhatsNewDialog;
