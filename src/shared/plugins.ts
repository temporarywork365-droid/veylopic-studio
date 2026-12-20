import { z } from 'zod';

export type PluginCategory =
  | 'web_search'
  | 'development'
  | 'data_analytics'
  | 'productivity'
  | 'files_documents'
  | 'databases'
  | 'automation'
  | 'communication'
  | 'custom'
  | 'mcp_integrations'
  | 'api_integrations';

export const PLUGIN_CATEGORIES: Array<{ id: PluginCategory; label: string }> = [
  { id: 'web_search', label: 'Web & Search' },
  { id: 'development', label: 'Development' },
  { id: 'data_analytics', label: 'Data & Analytics' },
  { id: 'productivity', label: 'Productivity' },
  { id: 'files_documents', label: 'Files & Documents' },
  { id: 'databases', label: 'Databases' },
  { id: 'automation', label: 'Automation' },
  { id: 'communication', label: 'Communication' },
  { id: 'mcp_integrations', label: 'MCP Integrations' },
  { id: 'api_integrations', label: 'API Integrations' },
  { id: 'custom', label: 'Custom Plugins' },
];

export type PluginConnectionType =
  | 'builtin_adapter'
  | 'mcp_server'
  | 'rest_api'
  | 'openapi_spec'
  | 'webhook'
  | 'custom_tool_adapter';

export type PluginAuthType = 'none' | 'api_key' | 'bearer_token' | 'oauth_configured';

export interface PluginAction {
  id: string;
  name: string;
  description: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  path?: string;
  inputSchema: Record<string, unknown>;
  outputDescription: string;
  builtinToolName?: string;
}

export interface PluginDefinition {
  id: string;
  workspaceId: string;
  manifestVersion: '1.0';
  slug: string;
  name: string;
  description: string;
  iconKey: string;
  accentColor: string;
  category: PluginCategory;
  version: string;
  author: string;
  source: 'official_local' | 'community_catalog' | 'user_created';
  connectionType: PluginConnectionType;
  authType: PluginAuthType;
  endpointUrl: string;
  authHeaderName: string;
  hasSecret: boolean;
  maskedSecret: string;
  permissions: string[];
  actions: PluginAction[];
  installed: boolean;
  enabled: boolean;
  requiresApproval: boolean;
  lastTestedAt: string | null;
  lastTestStatus: 'untested' | 'passed' | 'failed';
  lastTestMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OpenRouterModelInfo {
  id: string;
  name: string;
  provider: string;
  description: string;
  contextLength: number | null;
  pricingPromptPerMillion: number | null;
  pricingCompletionPerMillion: number | null;
  supportsTools: boolean;
  supportsVision: boolean;
  supportsReasoning: boolean;
  supportsStructuredOutputs: boolean;
}

export const pluginActionSchema = z.object({
  id: z.string().min(1).max(80),
  name: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{2,64}$/, 'Action name must use letters, numbers, underscores, or hyphens.'),
  description: z.string().trim().min(1).max(400),
  method: z.enum(['GET', 'POST', 'PUT', 'DELETE', 'PATCH']).optional(),
  path: z.string().max(300).optional(),
  inputSchema: z.record(z.string(), z.unknown()).default({ type: 'object', properties: {} }),
  outputDescription: z.string().max(400).default('JSON response object.'),
  builtinToolName: z.string().max(64).optional(),
});

export const pluginCreateSchema = z.object({
  name: z.string().trim().min(2, 'Plugin name must be at least 2 characters.').max(80),
  description: z.string().trim().min(4, 'Plugin description is required.').max(500),
  iconKey: z.string().trim().default('plug'),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#3767F5'),
  category: z.enum([
    'web_search',
    'development',
    'data_analytics',
    'productivity',
    'files_documents',
    'databases',
    'automation',
    'communication',
    'custom',
    'mcp_integrations',
    'api_integrations',
  ]),
  version: z.string().trim().regex(/^\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?$/, 'Use semantic versioning like 1.0.0.').default('1.0.0'),
  author: z.string().trim().min(1).max(80).default('Workspace Author'),
  connectionType: z.enum([
    'builtin_adapter',
    'mcp_server',
    'rest_api',
    'openapi_spec',
    'webhook',
    'custom_tool_adapter',
  ]),
  authType: z.enum(['none', 'api_key', 'bearer_token', 'oauth_configured']).default('none'),
  endpointUrl: z.string().trim().max(500).default(''),
  authHeaderName: z.string().trim().max(80).default('Authorization'),
  secretValue: z.string().max(500).optional().default(''),
  permissions: z.array(z.string().trim().min(1).max(160)).default([]),
  actions: z.array(pluginActionSchema).min(1, 'Define at least one plugin action.'),
  requiresApproval: z.boolean().default(true),
  installed: z.boolean().default(true),
  enabled: z.boolean().default(true),
});

export const pluginManifestExportSchema = z.object({
  manifestVersion: z.literal('1.0'),
  kind: z.literal('openagent.plugin'),
  exportedAt: z.string(),
  secretsIncluded: z.literal(false),
  plugin: pluginCreateSchema.omit({ secretValue: true }),
});

export function buildExportPluginManifest(plugin: PluginDefinition) {
  return {
    manifestVersion: '1.0' as const,
    kind: 'openagent.plugin' as const,
    exportedAt: new Date().toISOString(),
    secretsIncluded: false as const,
    plugin: {
      name: plugin.name,
      description: plugin.description,
      iconKey: plugin.iconKey,
      accentColor: plugin.accentColor,
      category: plugin.category,
      version: plugin.version,
      author: plugin.author,
      connectionType: plugin.connectionType,
      authType: plugin.authType,
      endpointUrl: plugin.endpointUrl,
      authHeaderName: plugin.authHeaderName,
      permissions: [...plugin.permissions],
      actions: plugin.actions.map((a) => ({ ...a })),
      requiresApproval: plugin.requiresApproval,
      installed: true,
      enabled: false,
    },
  };
}

export function validatePluginEndpointScheme(url: string): boolean {
  if (!url.trim()) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
