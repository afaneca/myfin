import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  FormControlLabel,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Paper,
  Stack,
  Typography,
  useTheme,
} from '@mui/material';
import { CheckCircleOutline, EditOutlined } from '@mui/icons-material';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ROUTE_AUTH, ROUTE_PROFILE } from '../../providers/RoutesProvider.tsx';
import { useAuthStatus } from '../../services/auth/authHooks.ts';
import {
  useApproveOAuthAuthorization,
  useDenyOAuthAuthorization,
  useDescribeOAuthAuthorization,
  useGetMcpSettings,
  useSetMcpEnabled,
} from '../../services/mcp/mcpHooks.ts';
import { OAuthAuthorizationParams } from '../../services/mcp/mcpServices.ts';
import { savePostLoginRedirect } from '../../utils/postLoginRedirect.ts';

const redirectHost = (redirectUri: string) => {
  try {
    const url = new URL(redirectUri);
    return url.host || url.protocol.replace(':', '');
  } catch {
    return redirectUri;
  }
};

/** True when the page is shown inside a frame, including frames from another origin. */
const isFramed = () => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

/**
 * Where an MCP app sends the user to approve its access. The API's /oauth/authorize validates the
 * request and redirects here with the original parameters; approving returns the user to the app.
 */
const OAuthApproval = () => {
  const theme = useTheme();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const params: OAuthAuthorizationParams = useMemo(
    () => Object.fromEntries(searchParams.entries()),
    [searchParams],
  );
  const [allowChanges, setAllowChanges] = useState(false);
  const [isLeaving, setLeaving] = useState(false);
  const framed = useMemo(isFramed, []);

  const authStatus = useAuthStatus(true);
  const isAuthenticated = authStatus.isAuthenticated === true;
  const settings = useGetMcpSettings(isAuthenticated);
  const mcpEnabled = isAuthenticated && settings.data?.enabled === true;
  const details = useDescribeOAuthAuthorization(params, mcpEnabled);
  const setMcpEnabled = useSetMcpEnabled();
  const approveRequest = useApproveOAuthAuthorization();
  const denyRequest = useDenyOAuthAuthorization();

  useEffect(() => {
    if (framed) return;
    if (!authStatus.isFetching && authStatus.isAuthenticated !== true) {
      savePostLoginRedirect(`${location.pathname}${location.search}`);
      navigate(ROUTE_AUTH);
    }
  }, [authStatus.isFetching, authStatus.isAuthenticated]);

  const leaveTo = (url: string) => {
    setLeaving(true);
    window.location.assign(url);
  };

  const approve = () =>
    approveRequest.mutate(
      { params, allowChanges },
      { onSuccess: (data) => leaveTo(data.redirect_url) },
    );

  const deny = () =>
    denyRequest.mutate(params, {
      onSuccess: (data) => leaveTo(data.redirect_url),
    });

  const isBusy = approveRequest.isPending || denyRequest.isPending || isLeaving;

  const renderContent = () => {
    // The server also forbids framing; this covers proxies that drop that header
    if (framed) {
      return <Alert severity="error">{t('oauthApproval.framed')}</Alert>;
    }
    if (!isAuthenticated || settings.isLoading) {
      return <CircularProgress sx={{ alignSelf: 'center' }} />;
    }
    if (settings.isError || settings.data === null) {
      return <Alert severity="error">{t('oauthApproval.unavailable')}</Alert>;
    }
    if (settings.data && !settings.data.enabled) {
      return (
        <Stack gap={2}>
          <Alert severity="info">{t('oauthApproval.mcpOff')}</Alert>
          <Stack direction="row" gap={1} justifyContent="flex-end">
            <Button onClick={() => navigate(ROUTE_PROFILE)}>
              {t('oauthApproval.goToProfile')}
            </Button>
            <Button
              variant="contained"
              disabled={setMcpEnabled.isPending}
              onClick={() => setMcpEnabled.mutate(true)}
            >
              {t('oauthApproval.turnOn')}
            </Button>
          </Stack>
        </Stack>
      );
    }
    if (details.isLoading) {
      return <CircularProgress sx={{ alignSelf: 'center' }} />;
    }
    if (details.isError || !details.data) {
      return (
        <Alert severity="error">{t('oauthApproval.invalidRequest')}</Alert>
      );
    }

    const appName = details.data.client_name;
    return (
      <Stack gap={2}>
        <Typography variant="h5" component="h1">
          {t('oauthApproval.title', { app: appName })}
        </Typography>
        <Typography color="text.secondary">
          {t('oauthApproval.subtitle', {
            app: appName,
            host: redirectHost(details.data.redirect_uri),
          })}
        </Typography>
        <List dense disablePadding>
          <ListItem disableGutters>
            <ListItemIcon sx={{ minWidth: 36 }}>
              <CheckCircleOutline color="primary" />
            </ListItemIcon>
            <ListItemText primary={t('oauthApproval.readData')} />
          </ListItem>
          <ListItem disableGutters>
            <ListItemIcon sx={{ minWidth: 36 }}>
              <EditOutlined color={allowChanges ? 'primary' : 'disabled'} />
            </ListItemIcon>
            <ListItemText
              primary={
                <FormControlLabel
                  sx={{ m: 0 }}
                  control={
                    <Checkbox
                      size="small"
                      checked={allowChanges}
                      onChange={(_, checked) => setAllowChanges(checked)}
                    />
                  }
                  label={t('oauthApproval.allowChanges')}
                />
              }
              secondary={t('oauthApproval.allowChangesHelp')}
            />
          </ListItem>
        </List>
        <Typography variant="body2" color="text.secondary">
          {t('oauthApproval.revokeHint')}
        </Typography>
        {(approveRequest.isError || denyRequest.isError) && (
          <Alert severity="error">
            {t('common.somethingWentWrongTryAgain')}
          </Alert>
        )}
        <Stack direction="row" gap={1} justifyContent="flex-end">
          <Button onClick={deny} disabled={isBusy}>
            {t('oauthApproval.deny')}
          </Button>
          <Button variant="contained" onClick={approve} disabled={isBusy}>
            {t('oauthApproval.allow')}
          </Button>
        </Stack>
      </Stack>
    );
  };

  return (
    <Box
      display="flex"
      justifyContent="center"
      alignItems="center"
      minHeight="100vh"
      p={2}
    >
      <Paper
        elevation={0}
        sx={{
          p: theme.spacing(4),
          width: '100%',
          maxWidth: 520,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {renderContent()}
      </Paper>
    </Box>
  );
};

export default OAuthApproval;
