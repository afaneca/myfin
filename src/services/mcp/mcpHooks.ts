import { useMutation, useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { queryClient } from '../../data/react-query.ts';
import McpServices, {
  McpAccessMode,
  McpServerStatus,
  McpSettings,
  OAuthAuthorizationParams,
} from './mcpServices.ts';

export const QUERY_KEY_MCP_SETTINGS = 'QUERY_KEY_MCP_SETTINGS';
const QUERY_KEY_MCP_SERVER_STATUS = 'QUERY_KEY_MCP_SERVER_STATUS';
const QUERY_KEY_OAUTH_AUTHORIZATION = 'QUERY_KEY_OAUTH_AUTHORIZATION';

const invalidateSettings = () =>
  queryClient.invalidateQueries({ queryKey: [QUERY_KEY_MCP_SETTINGS] });

/**
 * Whether this server offers MCP. An API without the status endpoint (before MCP) counts as
 * disabled.
 */
export function useGetMcpServerStatus() {
  async function getServerStatus(): Promise<McpServerStatus> {
    try {
      return (await McpServices.getServerStatus()).data.status;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return 'disabled';
      }
      throw error;
    }
  }

  return useQuery({
    queryKey: [QUERY_KEY_MCP_SERVER_STATUS],
    queryFn: getServerStatus,
  });
}

/**
 * MCP settings for the signed-in user, or null when the server has MCP turned off for everyone
 * (the endpoints don't exist then).
 */
export function useGetMcpSettings(enabled = true) {
  async function getSettings(): Promise<McpSettings | null> {
    try {
      return (await McpServices.getSettings()).data;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return null;
      }
      throw error;
    }
  }

  return useQuery({
    queryKey: [QUERY_KEY_MCP_SETTINGS],
    queryFn: getSettings,
    enabled,
  });
}

export function useSetMcpEnabled() {
  return useMutation({
    mutationFn: async (enabled: boolean) =>
      (await McpServices.setEnabled(enabled)).data,
    onSuccess: (data) => {
      queryClient.setQueryData([QUERY_KEY_MCP_SETTINGS], data);
    },
  });
}

export function useSetMcpAccessMode() {
  return useMutation({
    mutationFn: async (request: {
      grantId: number;
      accessMode: McpAccessMode;
    }) =>
      (await McpServices.setAccessMode(request.grantId, request.accessMode))
        .data,
    onSettled: invalidateSettings,
  });
}

export function useRevokeMcpConnection() {
  return useMutation({
    mutationFn: async (grantId: number) =>
      (await McpServices.revoke(grantId)).data,
    onSettled: invalidateSettings,
  });
}

export function useCreateMcpToken() {
  return useMutation({
    mutationFn: async (request: { name: string; accessMode: McpAccessMode }) =>
      (await McpServices.createToken(request.name, request.accessMode)).data,
    onSettled: invalidateSettings,
  });
}

export function useDescribeOAuthAuthorization(
  params: OAuthAuthorizationParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [QUERY_KEY_OAUTH_AUTHORIZATION, params],
    queryFn: async () => (await McpServices.describeAuthorization(params)).data,
    enabled,
  });
}

export function useApproveOAuthAuthorization() {
  return useMutation({
    mutationFn: async (request: {
      params: OAuthAuthorizationParams;
      allowChanges: boolean;
    }) =>
      (
        await McpServices.approveAuthorization(
          request.params,
          request.allowChanges,
        )
      ).data,
  });
}

export function useDenyOAuthAuthorization() {
  return useMutation({
    mutationFn: async (params: OAuthAuthorizationParams) =>
      (await McpServices.denyAuthorization(params)).data,
  });
}
