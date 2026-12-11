import {
  AppsOutlined,
  ContentCopy,
  DeleteOutline,
  DnsOutlined,
  KeyOutlined,
  OpenInNew,
} from '@mui/icons-material';
import {
  Alert,
  alpha,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  IconButton,
  InputAdornment,
  InputLabel,
  Link,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import GenericConfirmationDialog from '../../components/GenericConfirmationDialog.tsx';
import {
  AlertSeverity,
  useSnackbar,
} from '../../providers/SnackbarProvider.tsx';
import {
  useCreateMcpToken,
  useRevokeMcpConnection,
  useSetMcpAccessMode,
  useSetMcpEnabled,
} from '../../services/mcp/mcpHooks.ts';
import {
  CreatedMcpToken,
  McpAccessMode,
  McpConnection,
  McpSettings as McpSettingsData,
} from '../../services/mcp/mcpServices.ts';
import { convertUnixTimestampToDateString } from '../../utils/dateUtils.ts';

const useCopyToClipboard = () => {
  const { t } = useTranslation();
  const snackbar = useSnackbar();
  return (text: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() =>
        snackbar.showSnackbar(t('profile.mcp.copied'), AlertSeverity.SUCCESS),
      )
      .catch(() =>
        snackbar.showSnackbar(
          t('common.somethingWentWrongTryAgain'),
          AlertSeverity.ERROR,
        ),
      );
  };
};

const ConnectionList = ({
  connections,
  emptyText,
}: {
  connections: McpConnection[];
  emptyText: string;
}) => {
  const { t } = useTranslation();
  const snackbar = useSnackbar();
  const setAccessModeRequest = useSetMcpAccessMode();
  const revokeRequest = useRevokeMcpConnection();
  const [connectionToRevoke, setConnectionToRevoke] =
    useState<McpConnection | null>(null);

  const showError = () =>
    snackbar.showSnackbar(
      t('common.somethingWentWrongTryAgain'),
      AlertSeverity.ERROR,
    );

  const changeAccessMode = (connection: McpConnection, mode: McpAccessMode) => {
    if (mode === connection.access_mode) return;
    setAccessModeRequest.mutate(
      { grantId: connection.grant_id, accessMode: mode },
      { onError: showError },
    );
  };

  const revoke = () => {
    if (!connectionToRevoke) return;
    revokeRequest.mutate(connectionToRevoke.grant_id, {
      onSuccess: () =>
        snackbar.showSnackbar(t('profile.mcp.revoked'), AlertSeverity.SUCCESS),
      onError: showError,
    });
    setConnectionToRevoke(null);
  };

  if (connections.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        {emptyText}
      </Typography>
    );
  }

  return (
    <>
      <List disablePadding>
        {connections.map((connection, index) => (
          <ListItem
            key={connection.grant_id}
            disableGutters
            divider={index < connections.length - 1}
          >
            <Stack
              direction="row"
              flexWrap="wrap"
              alignItems="center"
              justifyContent="space-between"
              columnGap={2}
              rowGap={0.5}
              sx={{ width: '100%' }}
            >
              <ListItemText
                primary={connection.name}
                secondary={
                  connection.last_used_timestamp
                    ? t('profile.mcp.lastUsed', {
                        date: convertUnixTimestampToDateString(
                          connection.last_used_timestamp,
                        ),
                      })
                    : t('profile.mcp.neverUsed')
                }
                sx={{ flex: '1 1 160px', minWidth: 0, my: 0.5 }}
                primaryTypographyProps={{ sx: { wordBreak: 'break-word' } }}
              />
              <Stack
                direction="row"
                alignItems="center"
                gap={1}
                sx={{ ml: 'auto' }}
              >
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={connection.access_mode}
                  disabled={setAccessModeRequest.isPending}
                  onChange={(_, mode: McpAccessMode | null) =>
                    mode && changeAccessMode(connection, mode)
                  }
                  aria-label={t('profile.mcp.accessMode')}
                  sx={{ '& .MuiToggleButton-root': { whiteSpace: 'nowrap' } }}
                >
                  <ToggleButton value="full">
                    {t('profile.mcp.accessFull')}
                  </ToggleButton>
                  <ToggleButton value="read_only">
                    {t('profile.mcp.accessReadOnly')}
                  </ToggleButton>
                </ToggleButtonGroup>
                <Tooltip title={t('profile.mcp.revoke')}>
                  <IconButton
                    aria-label={t('profile.mcp.revoke')}
                    onClick={() => setConnectionToRevoke(connection)}
                  >
                    <DeleteOutline />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Stack>
          </ListItem>
        ))}
      </List>
      <GenericConfirmationDialog
        isOpen={connectionToRevoke !== null}
        onClose={() => setConnectionToRevoke(null)}
        onNegativeClick={() => setConnectionToRevoke(null)}
        onPositiveClick={revoke}
        titleText={t('profile.mcp.revokeTitle', {
          name: connectionToRevoke?.name ?? '',
        })}
        descriptionText={t('profile.mcp.revokeDescription')}
        alert={t('profile.mcp.revokeAlert')}
        positiveText={t('profile.mcp.revoke')}
      />
    </>
  );
};

const CreateTokenForm = ({
  onCreated,
}: {
  onCreated: (token: CreatedMcpToken) => void;
}) => {
  const { t } = useTranslation();
  const snackbar = useSnackbar();
  const createTokenRequest = useCreateMcpToken();
  const [name, setName] = useState('');
  const [accessMode, setAccessMode] = useState<McpAccessMode>('read_only');

  const submit = () => {
    if (!name.trim()) return;
    createTokenRequest.mutate(
      { name: name.trim(), accessMode },
      {
        onSuccess: (token) => {
          setName('');
          setAccessMode('read_only');
          onCreated(token);
        },
        onError: () =>
          snackbar.showSnackbar(
            t('common.somethingWentWrongTryAgain'),
            AlertSeverity.ERROR,
          ),
      },
    );
  };

  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      gap={1}
      alignItems={{ xs: 'stretch', sm: 'center' }}
    >
      <TextField
        size="small"
        label={t('profile.mcp.tokenName')}
        placeholder={t('profile.mcp.tokenNamePlaceholder')}
        value={name}
        inputProps={{ maxLength: 100 }}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') submit();
        }}
        sx={{ flexGrow: 1 }}
      />
      <FormControl size="small" sx={{ minWidth: 150 }}>
        <InputLabel id="mcp-token-access-label">
          {t('profile.mcp.accessMode')}
        </InputLabel>
        <Select
          labelId="mcp-token-access-label"
          label={t('profile.mcp.accessMode')}
          value={accessMode}
          onChange={(event) =>
            setAccessMode(event.target.value as McpAccessMode)
          }
        >
          <MenuItem value="read_only">
            {t('profile.mcp.accessReadOnly')}
          </MenuItem>
          <MenuItem value="full">{t('profile.mcp.accessFull')}</MenuItem>
        </Select>
      </FormControl>
      <Button
        variant="contained"
        onClick={submit}
        disabled={!name.trim() || createTokenRequest.isPending}
      >
        {t('profile.mcp.createToken')}
      </Button>
    </Stack>
  );
};

const NewTokenDialog = ({
  token,
  onClose,
}: {
  token: CreatedMcpToken | null;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  const copy = useCopyToClipboard();

  return (
    <Dialog open={token !== null} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{t('profile.mcp.newTokenTitle')}</DialogTitle>
      <DialogContent>
        <Stack gap={2} sx={{ pt: 1 }}>
          <Alert severity="warning">{t('profile.mcp.newTokenWarning')}</Alert>
          <TextField
            label={token?.name}
            value={token?.token ?? ''}
            fullWidth
            InputProps={{
              readOnly: true,
              sx: { fontFamily: 'monospace' },
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    aria-label={t('profile.mcp.copy')}
                    onClick={() => token && copy(token.token)}
                    edge="end"
                  >
                    <ContentCopy />
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />
          <Typography variant="body2" color="text.secondary">
            {t('profile.mcp.newTokenUsage')}
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('profile.mcp.done')}</Button>
      </DialogActions>
    </Dialog>
  );
};

export const MCP_SETUP_GUIDE_URL = 'https://myfinbudget.com/goto/wiki-mcp';

/** Link to the wiki page on MCP: setup, the tools apps get and troubleshooting. */
const McpGuideLink = () => {
  const { t } = useTranslation();
  return (
    <Link
      href={MCP_SETUP_GUIDE_URL}
      target="_blank"
      rel="noopener"
      variant="body2"
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}
    >
      {t('profile.mcp.guideLink')}
      <OpenInNew sx={{ fontSize: '1rem' }} />
    </Link>
  );
};

/** One area of the MCP card, set apart from the others. */
const McpSection = ({
  icon,
  title,
  help,
  children,
}: {
  icon: ReactNode;
  title: string;
  help: string;
  children: ReactNode;
}) => {
  const theme = useTheme();
  return (
    <Paper
      variant="outlined"
      sx={{
        p: { xs: 1.5, sm: 2 },
        backgroundImage: 'none',
        bgcolor:
          theme.palette.mode === 'dark'
            ? alpha(theme.palette.text.primary, 0.04)
            : 'background.paper',
      }}
    >
      <Stack gap={1}>
        <Stack direction="row" alignItems="center" gap={1}>
          <Stack sx={{ color: 'primary.main' }}>{icon}</Stack>
          <Typography variant="subtitle1" fontWeight={600}>
            {title}
          </Typography>
        </Stack>
        <Typography variant="body2" color="text.secondary">
          {help}
        </Typography>
        {children}
      </Stack>
    </Paper>
  );
};

/** Shown instead of the settings when the server doesn't have the MCP URLs set. */
export const McpSetupNote = () => {
  const { t } = useTranslation();
  return (
    <Alert severity="info" variant="outlined">
      {t('profile.mcp.notConfigured')}{' '}
      <Link href={MCP_SETUP_GUIDE_URL} target="_blank" rel="noopener">
        {t('profile.mcp.setupGuide')}
      </Link>
    </Alert>
  );
};

/** Explains what turning MCP on means before it is turned on. */
const EnableMcpDialog = ({
  isOpen,
  onCancel,
  onConfirm,
}: {
  isOpen: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) => {
  const { t } = useTranslation();
  const points = [
    t('profile.mcp.enableAccess'),
    t('profile.mcp.enableNetwork'),
    t('profile.mcp.enableLog'),
    t('profile.mcp.enableTurnOff'),
  ];
  return (
    <Dialog
      open={isOpen}
      onClose={onCancel}
      aria-labelledby="enable-mcp-title"
      maxWidth="sm"
      fullWidth
    >
      <DialogTitle id="enable-mcp-title">
        {t('profile.mcp.enableTitle')}
      </DialogTitle>
      <DialogContent>
        <List disablePadding sx={{ listStyleType: 'disc', pl: 2.5 }}>
          {points.map((point) => (
            <ListItem
              key={point}
              disableGutters
              sx={{ display: 'list-item', py: 0.5 }}
            >
              <Typography variant="body2" color="text.secondary">
                {point}
              </Typography>
            </ListItem>
          ))}
        </List>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>{t('common.cancel')}</Button>
        <Button onClick={onConfirm} variant="contained" autoFocus>
          {t('profile.mcp.enableConfirm')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const McpSettings = ({ settings }: { settings: McpSettingsData }) => {
  const { t } = useTranslation();
  const snackbar = useSnackbar();
  const copy = useCopyToClipboard();
  const setEnabledRequest = useSetMcpEnabled();
  const [isDisableDialogOpen, setDisableDialogOpen] = useState(false);
  const [isEnableDialogOpen, setEnableDialogOpen] = useState(false);
  const [newToken, setNewToken] = useState<CreatedMcpToken | null>(null);

  const setEnabled = (enabled: boolean) => {
    setEnabledRequest.mutate(enabled, {
      onError: () =>
        snackbar.showSnackbar(
          t('common.somethingWentWrongTryAgain'),
          AlertSeverity.ERROR,
        ),
    });
  };

  const onToggle = (checked: boolean) => {
    const hasConnections =
      settings.apps.length > 0 || settings.tokens.length > 0;
    if (checked) {
      setEnableDialogOpen(true);
    } else if (hasConnections) {
      setDisableDialogOpen(true);
    } else {
      setEnabled(false);
    }
  };

  return (
    <Stack gap={2}>
      <Stack gap={1} alignItems="flex-start">
        <Typography variant="body2" color="text.secondary">
          {t('profile.mcp.description')}
        </Typography>
        <McpGuideLink />
        <FormControlLabel
          control={
            <Switch
              checked={settings.enabled}
              disabled={setEnabledRequest.isPending}
              onChange={(_, checked) => onToggle(checked)}
            />
          }
          label={t('profile.mcp.enableSwitch')}
        />
      </Stack>
      {settings.enabled && (
        <>
          <McpSection
            icon={<DnsOutlined />}
            title={t('profile.mcp.serverAddress')}
            help={t('profile.mcp.serverAddressHelp')}
          >
            <TextField
              size="small"
              value={settings.mcp_url}
              fullWidth
              InputProps={{
                readOnly: true,
                sx: { fontFamily: 'monospace' },
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      aria-label={t('profile.mcp.copy')}
                      onClick={() => copy(settings.mcp_url)}
                      edge="end"
                    >
                      <ContentCopy />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
          </McpSection>
          <McpSection
            icon={<AppsOutlined />}
            title={t('profile.mcp.connectedApps')}
            help={t('profile.mcp.accessModeHelp')}
          >
            <ConnectionList
              connections={settings.apps}
              emptyText={t('profile.mcp.noApps')}
            />
          </McpSection>
          <McpSection
            icon={<KeyOutlined />}
            title={t('profile.mcp.manualTokens')}
            help={t('profile.mcp.manualTokensHelp')}
          >
            <ConnectionList
              connections={settings.tokens}
              emptyText={t('profile.mcp.noTokens')}
            />
            <CreateTokenForm onCreated={setNewToken} />
          </McpSection>
        </>
      )}
      <NewTokenDialog token={newToken} onClose={() => setNewToken(null)} />
      <EnableMcpDialog
        isOpen={isEnableDialogOpen}
        onCancel={() => setEnableDialogOpen(false)}
        onConfirm={() => {
          setEnableDialogOpen(false);
          setEnabled(true);
        }}
      />
      <GenericConfirmationDialog
        isOpen={isDisableDialogOpen}
        onClose={() => setDisableDialogOpen(false)}
        onNegativeClick={() => setDisableDialogOpen(false)}
        onPositiveClick={() => {
          setDisableDialogOpen(false);
          setEnabled(false);
        }}
        titleText={t('profile.mcp.disableTitle')}
        descriptionText={t('profile.mcp.disableDescription')}
        alert={t('profile.mcp.disableAlert')}
        positiveText={t('profile.mcp.disableConfirm')}
      />
    </Stack>
  );
};

export default McpSettings;
