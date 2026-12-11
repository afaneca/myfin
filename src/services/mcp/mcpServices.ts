import { axios } from '../../data/axios.ts';

export type McpAccessMode = 'full' | 'read_only';

export type McpConnection = {
  grant_id: number;
  name: string;
  client_id: string | null;
  access_mode: McpAccessMode;
  created_timestamp: number;
  last_used_timestamp: number | null;
};

/** enabled; disabled (MCP_ENABLED=false); not_configured (the server URLs aren't set). */
export type McpServerStatus = 'enabled' | 'disabled' | 'not_configured';

export type McpSettings = {
  enabled: boolean;
  mcp_url: string;
  apps: McpConnection[];
  tokens: McpConnection[];
};

export type CreatedMcpToken = {
  grant_id: number;
  name: string;
  access_mode: McpAccessMode;
  token: string;
};

/** The query parameters an MCP app sent to /oauth/authorize, passed through unchanged. */
export type OAuthAuthorizationParams = Record<string, string>;

export type OAuthAuthorizationDetails = {
  client_id: string;
  client_name: string;
  redirect_uri: string;
  requested_scopes: string[];
};

const getServerStatus = () =>
  axios.get<{ status: McpServerStatus }>('/user/mcp-status/');

const getSettings = () => axios.get<McpSettings>('/user/mcp/');

const setEnabled = (enabled: boolean) =>
  axios.put<McpSettings>('/user/mcp/', { enabled });

const setAccessMode = (grantId: number, accessMode: McpAccessMode) =>
  axios.put<string>(`/user/mcp/grants/${grantId}`, { access_mode: accessMode });

const revoke = (grantId: number) =>
  axios.delete<string>(`/user/mcp/grants/${grantId}`);

const createToken = (name: string, accessMode: McpAccessMode) =>
  axios.post<CreatedMcpToken>('/user/mcp/tokens', {
    name,
    access_mode: accessMode,
  });

const describeAuthorization = (params: OAuthAuthorizationParams) =>
  axios.post<OAuthAuthorizationDetails>('/user/mcp/oauth/describe', params);

const approveAuthorization = (
  params: OAuthAuthorizationParams,
  allowChanges: boolean,
) =>
  axios.post<{ redirect_url: string }>('/user/mcp/oauth/approve', {
    ...params,
    allow_changes: allowChanges,
  });

const denyAuthorization = (params: OAuthAuthorizationParams) =>
  axios.post<{ redirect_url: string }>('/user/mcp/oauth/deny', params);

export default {
  getServerStatus,
  getSettings,
  setEnabled,
  setAccessMode,
  revoke,
  createToken,
  describeAuthorization,
  approveAuthorization,
  denyAuthorization,
};
