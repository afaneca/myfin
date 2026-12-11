import { alpha, useTheme } from '@mui/material';
import Chip from '@mui/material/Chip';
import { useTranslation } from 'react-i18next';
import type { AnnouncementTag } from './announcements.ts';

const AnnouncementTagChip = ({ tag }: { tag: AnnouncementTag }) => {
  const theme = useTheme();
  const { t } = useTranslation();
  const color = {
    new: theme.palette.primary.main,
    improved: theme.palette.secondary.main,
    experimental: theme.palette.warning.main,
  }[tag];

  return (
    <Chip
      label={t(`whatsNew.tags.${tag}`)}
      size="small"
      sx={{
        height: 22,
        fontWeight: 600,
        fontSize: '0.72rem',
        color,
        backgroundColor: alpha(color, 0.16),
        border: `1px solid ${alpha(color, 0.3)}`,
      }}
    />
  );
};

export default AnnouncementTagChip;
