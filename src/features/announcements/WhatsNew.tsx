import { useEffect, useState } from 'react';
import CampaignOutlined from '@mui/icons-material/CampaignOutlined';
import {
  Badge,
  Box,
  Button,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Popover,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { useTranslation } from 'react-i18next';
import { useUserData } from '../../providers/UserProvider.tsx';
import { useUpdateAnnouncementSettings } from '../../services/auth/authHooks.ts';
import AnnouncementTagChip from './AnnouncementTagChip.tsx';
import CommunityCard from './CommunityCard.tsx';
import {
  type Announcement,
  announcements,
  LATEST_ANNOUNCEMENT_ID,
} from './announcements.ts';
import { formatAnnouncementDate } from './formatAnnouncementDate.ts';
import WhatsNewDialog from './WhatsNewDialog.tsx';

type DialogState = {
  announcements: Announcement[];
  initialIndex: number;
  isAfterLogin: boolean;
};

/** Top bar button with the list of announcements; also opens the unseen ones by itself after login. */
const WhatsNew = () => {
  const { t, i18n } = useTranslation();
  const { userSessionData } = useUserData();
  const updateSettingsRequest = useUpdateAnnouncementSettings();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  // Opening the list marks everything as seen, so what was unread is kept here for the list to show it
  const [unreadIds, setUnreadIds] = useState<number[]>([]);
  const [dialog, setDialog] = useState<DialogState | null>(null);

  // Null for a new user; undefined in sessions started before this setting existed, until the next login
  const lastSeenId = userSessionData?.last_seen_announcement_id;
  const unseen =
    lastSeenId == null ? [] : announcements.filter(({ id }) => id > lastSeenId);

  useEffect(() => {
    if (lastSeenId === null) {
      // New user: start from here instead of showing past announcements
      updateSettingsRequest.mutate({
        last_seen_announcement_id: LATEST_ANNOUNCEMENT_ID,
      });
    } else if (
      unseen.length > 0 &&
      userSessionData?.show_announcements_on_login
    ) {
      setDialog({ announcements: unseen, initialIndex: 0, isAfterLogin: true });
    }
  }, []);

  const markAllAsSeen = () => {
    if (unseen.length === 0) return;
    updateSettingsRequest.mutate({
      last_seen_announcement_id: LATEST_ANNOUNCEMENT_ID,
    });
  };

  const openList = (event: React.MouseEvent<HTMLElement>) => {
    setAnchor(event.currentTarget);
    setUnreadIds(unseen.map(({ id }) => id));
    markAllAsSeen();
  };

  const openAnnouncement = (index: number) => {
    setAnchor(null);
    setDialog({ announcements, initialIndex: index, isAfterLogin: false });
  };

  const closeDialog = (dontShowAfterLogin: boolean) => {
    setDialog(null);
    if (!dontShowAfterLogin) {
      markAllAsSeen();
      return;
    }
    updateSettingsRequest.mutate({
      last_seen_announcement_id: LATEST_ANNOUNCEMENT_ID,
      show_announcements_on_login: false,
    });
  };

  return (
    <>
      <Tooltip title={t('whatsNew.title')}>
        <IconButton
          size="large"
          aria-label={t('whatsNew.title')}
          aria-haspopup="dialog"
          aria-expanded={anchor ? 'true' : undefined}
          onClick={openList}
          color="inherit"
        >
          <Badge badgeContent={unseen.length} color="primary">
            <CampaignOutlined />
          </Badge>
        </IconButton>
      </Tooltip>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: 400, maxHeight: '70vh' } } }}
      >
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          sx={{ px: 2, pt: 1.5 }}
        >
          <Typography variant="subtitle1" component="h2" fontWeight={600}>
            {t('whatsNew.title')}
          </Typography>
          <Button
            size="small"
            disabled={unreadIds.length === 0}
            onClick={() => {
              setUnreadIds([]);
              markAllAsSeen();
            }}
          >
            {t('whatsNew.markAllAsRead')}
          </Button>
        </Stack>
        <Box sx={{ px: 2, pt: 1 }}>
          <CommunityCard />
        </Box>
        <List>
          {announcements.map(({ id, key, tag, date }, index) => {
            const isUnread = unreadIds.includes(id);
            return (
              <ListItemButton
                key={id}
                onClick={() => openAnnouncement(index)}
                sx={{ gap: 1.5 }}
              >
                <Box
                  role={isUnread ? 'img' : undefined}
                  aria-label={isUnread ? t('whatsNew.unread') : undefined}
                  sx={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    flexShrink: 0,
                    backgroundColor: isUnread ? 'primary.main' : 'transparent',
                  }}
                />
                <ListItemText
                  primary={t(`announcements.${key}.title`)}
                  secondary={formatAnnouncementDate(date, i18n.language)}
                  slotProps={{
                    primary: { fontWeight: isUnread ? 700 : 400 },
                    secondary: { variant: 'caption' },
                  }}
                />
                <AnnouncementTagChip tag={tag} />
              </ListItemButton>
            );
          })}
        </List>
      </Popover>
      {dialog && <WhatsNewDialog {...dialog} onClose={closeDialog} />}
    </>
  );
};

export default WhatsNew;
