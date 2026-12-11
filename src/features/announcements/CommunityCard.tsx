import GitHub from '@mui/icons-material/GitHub';
import OpenInNew from '@mui/icons-material/OpenInNew';
import { Box, Card, CardActionArea, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';

const DISCUSSIONS_URL = 'https://github.com/afaneca/myfin/discussions';

/** Link to the project's GitHub Discussions. */
const CommunityCard = () => {
  const { t } = useTranslation();

  return (
    <Card variant="outlined">
      <CardActionArea
        href={DISCUSSIONS_URL}
        target="_blank"
        rel="noopener noreferrer"
        sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5 }}
      >
        <GitHub />
        <Box flexGrow={1}>
          <Typography variant="subtitle2" fontWeight={600}>
            {t('whatsNew.community.title')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('whatsNew.community.description')}
          </Typography>
        </Box>
        <OpenInNew fontSize="small" color="action" />
      </CardActionArea>
    </Card>
  );
};

export default CommunityCard;
