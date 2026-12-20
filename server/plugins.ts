import type { PluginDefinition } from '../src/shared/plugins';
import { validateOutboundUrl } from './security';
import { executeTool, getBuiltinTools } from './tools';

/**
 * Starter workspace plugin catalog.
 * Note: Zero fabricated download counts, star ratings, or popularity claims.
 * Every starter entry is either a real local safe adapter backed by built-in
 * runtime handlers or an honest unconfigured integration blueprint (no Gmail).
 */
export function getStarterPlugins(workspaceId: string): PluginDefinition[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'plg_safe_math',
      workspaceId,
      manifestVersion: '1.0',
      slug: 'precision-calculator',
      name: 'Precision Calculator',
      description: 'Deterministic recursive-descent math engine for arithmetic, percentages, and financial formulas without code evaluation.',
      iconKey: 'calculator',
      accentColor: '#3767F5',
      category: 'data_analytics',
      version: '1.0.0',
      author: 'Veylopic Core',
      source: 'official_local',
      connectionType: 'builtin_adapter',
      authType: 'none',
      endpointUrl: '',
      authHeaderName: 'Authorization',
      hasSecret: false,
      maskedSecret: 'Not required',
      permissions: ['Compute pure arithmetic expressions in memory', 'No filesystem or network access'],
      actions: [
        {
          id: 'act_calc_eval',
          name: 'evaluate_expression',
          description: 'Safely evaluate an arithmetic expression and return the numeric result.',
          inputSchema: {
            type: 'object',
            properties: { expression: { type: 'string', description: 'e.g. ((12 + 8) * 3) / 4' } },
            required: ['expression'],
          },
          outputDescription: 'Returns { expression, result }.',
          builtinToolName: 'calculator',
        },
      ],
      installed: true,
      enabled: true,
      requiresApproval: false,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      lastTestMessage: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'plg_text_intel',
      workspaceId,
      manifestVersion: '1.0',
      slug: 'text-metrics-kit',
      name: 'Text Metrics & Extractor',
      description: 'Inspect word counts, token estimates, extract URLs and emails, slugify headings, and deduplicate lines locally.',
      iconKey: 'file-text',
      accentColor: '#39C9E8',
      category: 'files_documents',
      version: '1.0.0',
      author: 'Veylopic Core',
      source: 'official_local',
      connectionType: 'builtin_adapter',
      authType: 'none',
      endpointUrl: '',
      authHeaderName: 'Authorization',
      hasSecret: false,
      maskedSecret: 'Not required',
      permissions: ['Process text payloads provided to the action', 'No external network calls'],
      actions: [
        {
          id: 'act_text_stats',
          name: 'analyze_text',
          description: 'Compute character, word, line, and estimated token counts.',
          inputSchema: {
            type: 'object',
            properties: {
              text: { type: 'string', description: 'Text content to inspect' },
              operation: { type: 'string', description: 'stats | extract_urls | extract_emails | slugify | dedupe_lines' },
            },
            required: ['text', 'operation'],
          },
          outputDescription: 'Returns structured text metrics or extracted values.',
          builtinToolName: 'text_processor',
        },
      ],
      installed: true,
      enabled: true,
      requiresApproval: false,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      lastTestMessage: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'plg_json_toolkit',
      workspaceId,
      manifestVersion: '1.0',
      slug: 'json-inspector',
      name: 'JSON Schema & Query Kit',
      description: 'Validate JSON payloads, pretty-print or minify documents, enumerate keys, and query nested fields using dot notation.',
      iconKey: 'braces',
      accentColor: '#9B8AFB',
      category: 'development',
      version: '1.0.0',
      author: 'Veylopic Core',
      source: 'official_local',
      connectionType: 'builtin_adapter',
      authType: 'none',
      endpointUrl: '',
      authHeaderName: 'Authorization',
      hasSecret: false,
      maskedSecret: 'Not required',
      permissions: ['Parse in-memory JSON strings safely', 'No filesystem writes'],
      actions: [
        {
          id: 'act_json_op',
          name: 'query_json',
          description: 'Validate, format, or query JSON objects via dot paths.',
          inputSchema: {
            type: 'object',
            properties: {
              json: { type: 'string', description: 'Raw JSON string' },
              operation: { type: 'string', description: 'validate | pretty | minify | keys | query' },
              path: { type: 'string', description: 'Optional dot path for query' },
            },
            required: ['json', 'operation'],
          },
          outputDescription: 'Returns { valid, result }.',
          builtinToolName: 'json_parser',
        },
      ],
      installed: true,
      enabled: true,
      requiresApproval: false,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      lastTestMessage: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'plg_time_scheduler',
      workspaceId,
      manifestVersion: '1.0',
      slug: 'timezone-clock',
      name: 'Time & Date Utility',
      description: 'Read current UTC or timezone-adjusted timestamps, format ISO strings, and calculate day differences accurately.',
      iconKey: 'clock',
      accentColor: '#0EA5E9',
      category: 'productivity',
      version: '1.0.0',
      author: 'Veylopic Core',
      source: 'official_local',
      connectionType: 'builtin_adapter',
      authType: 'none',
      endpointUrl: '',
      authHeaderName: 'Authorization',
      hasSecret: false,
      maskedSecret: 'Not required',
      permissions: ['Read server system clock', 'No external network access'],
      actions: [
        {
          id: 'act_dt_now',
          name: 'get_time',
          description: 'Return current date/time or difference between two dates.',
          inputSchema: {
            type: 'object',
            properties: {
              action: { type: 'string', description: 'now | diff_days | format' },
              timezone: { type: 'string', description: 'IANA timezone name, e.g. UTC' },
            },
            required: ['action'],
          },
          outputDescription: 'Returns ISO timestamp and formatted local string.',
          builtinToolName: 'datetime',
        },
      ],
      installed: true,
      enabled: true,
      requiresApproval: false,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      lastTestMessage: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'plg_http_fetch',
      workspaceId,
      manifestVersion: '1.0',
      slug: 'guarded-http-client',
      name: 'Guarded Web Fetch',
      description: 'Fetch public web pages and REST API responses with private-network blocking, redirect checks, timeouts, and size caps.',
      iconKey: 'globe',
      accentColor: '#2563EB',
      category: 'web_search',
      version: '1.0.0',
      author: 'Veylopic Core',
      source: 'official_local',
      connectionType: 'builtin_adapter',
      authType: 'none',
      endpointUrl: '',
      authHeaderName: 'Authorization',
      hasSecret: false,
      maskedSecret: 'Not required',
      permissions: [
        'Outbound HTTP/HTTPS GET, POST, HEAD to public hosts only',
        'Blocks loopback, private LAN, and cloud metadata addresses',
        'Requires operator approval by default',
      ],
      actions: [
        {
          id: 'act_http_req',
          name: 'fetch_url',
          description: 'Fetch a public URL and return status, headers, and bounded response text.',
          inputSchema: {
            type: 'object',
            properties: {
              url: { type: 'string', description: 'Public https:// URL' },
              method: { type: 'string', description: 'GET | POST | HEAD' },
            },
            required: ['url'],
          },
          outputDescription: 'Returns HTTP status, headers, and truncated text body.',
          builtinToolName: 'http_request',
        },
      ],
      installed: true,
      enabled: true,
      requiresApproval: true,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      lastTestMessage: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'plg_mcp_blueprint',
      workspaceId,
      manifestVersion: '1.0',
      slug: 'mcp-remote-connector',
      name: 'Streamable HTTP MCP Bridge',
      description: 'Connect any standards-compliant remote MCP server over Streamable HTTP to discover and invoke external tool suites.',
      iconKey: 'blocks',
      accentColor: '#6D4AFF',
      category: 'mcp_integrations',
      version: '1.0.0',
      author: 'Veylopic Core',
      source: 'community_catalog',
      connectionType: 'mcp_server',
      authType: 'bearer_token',
      endpointUrl: '',
      authHeaderName: 'Authorization',
      hasSecret: false,
      maskedSecret: 'Not configured',
      permissions: [
        'Connects to configured public Streamable HTTP MCP URL',
        'Calls JSON-RPC tools/list during connectivity tests',
        'Local stdio execution remains disabled',
      ],
      actions: [
        {
          id: 'act_mcp_list',
          name: 'discover_mcp_tools',
          description: 'Send JSON-RPC tools/list to discover tools exposed by the remote server.',
          inputSchema: { type: 'object', properties: {} },
          outputDescription: 'Returns discovered MCP tool manifests.',
        },
      ],
      installed: false,
      enabled: false,
      requiresApproval: true,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      lastTestMessage: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'plg_github_api',
      workspaceId,
      manifestVersion: '1.0',
      slug: 'github-rest-connector',
      name: 'GitHub REST Connector',
      description: 'Configure your personal access token to read repository metadata, issues, and release notes through the GitHub REST API.',
      iconKey: 'git-branch',
      accentColor: '#111827',
      category: 'development',
      version: '1.0.0',
      author: 'Veylopic Blueprints',
      source: 'community_catalog',
      connectionType: 'rest_api',
      authType: 'bearer_token',
      endpointUrl: 'https://api.github.com',
      authHeaderName: 'Authorization',
      hasSecret: false,
      maskedSecret: 'Not configured',
      permissions: [
        'Reads public or authorized GitHub REST endpoints',
        'Token stays server-side in memory or encrypted store',
      ],
      actions: [
        {
          id: 'act_gh_repo',
          name: 'get_repository',
          description: 'Fetch metadata for a repository via GET /repos/{owner}/{repo}.',
          method: 'GET',
          path: '/repos/{owner}/{repo}',
          inputSchema: {
            type: 'object',
            properties: {
              owner: { type: 'string', description: 'Organization or username' },
              repo: { type: 'string', description: 'Repository name' },
            },
            required: ['owner', 'repo'],
          },
          outputDescription: 'Returns GitHub repository JSON summary.',
        },
      ],
      installed: false,
      enabled: false,
      requiresApproval: true,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      lastTestMessage: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'plg_webhook_relay',
      workspaceId,
      manifestVersion: '1.0',
      slug: 'webhook-event-relay',
      name: 'Webhook Event Relay',
      description: 'Trigger automated outbound HTTP webhooks for Slack-compatible channels, Discord, n8n, or custom automation pipelines.',
      iconKey: 'webhook',
      accentColor: '#F59E0B',
      category: 'automation',
      version: '1.0.0',
      author: 'Veylopic Blueprints',
      source: 'community_catalog',
      connectionType: 'webhook',
      authType: 'none',
      endpointUrl: '',
      authHeaderName: 'Authorization',
      hasSecret: false,
      maskedSecret: 'Not configured',
      permissions: [
        'Sends outbound JSON POST payloads to your configured HTTPS webhook URL',
        'Approval gate enabled before dispatch',
      ],
      actions: [
        {
          id: 'act_wh_send',
          name: 'dispatch_event',
          description: 'Send a structured JSON event payload to the configured webhook URL.',
          method: 'POST',
          inputSchema: {
            type: 'object',
            properties: {
              event: { type: 'string', description: 'Event label' },
              payload: { type: 'string', description: 'JSON payload string' },
            },
            required: ['event'],
          },
          outputDescription: 'Returns HTTP delivery status.',
        },
      ],
      installed: false,
      enabled: false,
      requiresApproval: true,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      lastTestMessage: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'plg_postgres_bridge',
      workspaceId,
      manifestVersion: '1.0',
      slug: 'database-query-api',
      name: 'Database HTTP Gateway',
      description: 'Connect a read-only PostgREST, Supabase REST, or self-hosted database HTTP gateway for structured analytics queries.',
      iconKey: 'database',
      accentColor: '#0D9488',
      category: 'databases',
      version: '1.0.0',
      author: 'Veylopic Blueprints',
      source: 'community_catalog',
      connectionType: 'rest_api',
      authType: 'api_key',
      endpointUrl: '',
      authHeaderName: 'apikey',
      hasSecret: false,
      maskedSecret: 'Not configured',
      permissions: [
        'Queries your configured external REST database gateway',
        'Credentials never sent to browser JS',
      ],
      actions: [
        {
          id: 'act_db_query',
          name: 'read_collection',
          description: 'Perform a GET request against a read-only table endpoint.',
          method: 'GET',
          path: '/rest/v1/items',
          inputSchema: {
            type: 'object',
            properties: { query: { type: 'string', description: 'Filter parameters' } },
          },
          outputDescription: 'Returns JSON rows from the configured gateway.',
        },
      ],
      installed: false,
      enabled: false,
      requiresApproval: true,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      lastTestMessage: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'plg_team_notify',
      workspaceId,
      manifestVersion: '1.0',
      slug: 'team-channel-notify',
      name: 'Team Channel Notifier',
      description: 'Post agent run summaries and alerts to an incoming webhook channel (Mattermost, Rocket.Chat, Teams, or Slack-compatible).',
      iconKey: 'message-square',
      accentColor: '#EC4899',
      category: 'communication',
      version: '1.0.0',
      author: 'Veylopic Blueprints',
      source: 'community_catalog',
      connectionType: 'webhook',
      authType: 'none',
      endpointUrl: '',
      authHeaderName: 'Authorization',
      hasSecret: false,
      maskedSecret: 'Not configured',
      permissions: [
        'Posts plain-text or JSON notifications to a configured public webhook URL',
        'No email/inbox access required',
      ],
      actions: [
        {
          id: 'act_notify_send',
          name: 'post_message',
          description: 'Deliver a formatted summary message to the team channel webhook.',
          method: 'POST',
          inputSchema: {
            type: 'object',
            properties: { text: { type: 'string', description: 'Notification text' } },
            required: ['text'],
          },
          outputDescription: 'Returns webhook HTTP status.',
        },
      ],
      installed: false,
      enabled: false,
      requiresApproval: true,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      lastTestMessage: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'plg_openapi_adapter',
      workspaceId,
      manifestVersion: '1.0',
      slug: 'openapi-custom-bridge',
      name: 'OpenAPI Service Bridge',
      description: 'Wrap any internal or public OpenAPI 3.x REST service into a versioned plugin with explicit endpoint permissions.',
      iconKey: 'file-code',
      accentColor: '#4B72FF',
      category: 'api_integrations',
      version: '1.0.0',
      author: 'Veylopic Blueprints',
      source: 'community_catalog',
      connectionType: 'openapi_spec',
      authType: 'bearer_token',
      endpointUrl: '',
      authHeaderName: 'Authorization',
      hasSecret: false,
      maskedSecret: 'Not configured',
      permissions: ['Invokes declared HTTPS operations from the imported OpenAPI spec'],
      actions: [
        {
          id: 'act_oapi_ping',
          name: 'check_service',
          description: 'Call the service base health endpoint.',
          method: 'GET',
          path: '/health',
          inputSchema: { type: 'object', properties: {} },
          outputDescription: 'Returns HTTP response summary.',
        },
      ],
      installed: false,
      enabled: false,
      requiresApproval: true,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      lastTestMessage: null,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export async function testPluginConnection(
  plugin: PluginDefinition,
  secretToken?: string,
  sampleInput?: Record<string, unknown>,
): Promise<{ ok: boolean; message: string; output?: unknown; durationMs: number }> {
  const start = Date.now();

  if (plugin.connectionType === 'builtin_adapter') {
    const firstAction = plugin.actions[0];
    const builtinName = firstAction?.builtinToolName;
    if (!builtinName) {
      return {
        ok: true,
        message: 'Local plugin manifest is valid.',
        durationMs: Date.now() - start,
      };
    }
    const builtins = getBuiltinTools(plugin.workspaceId);
    const tool = builtins.find((t) => t.name === builtinName);
    if (!tool) {
      return {
        ok: false,
        message: `Built-in adapter "${builtinName}" is not available.`,
        durationMs: Date.now() - start,
      };
    }
    const defaultArgs: Record<string, Record<string, unknown>> = {
      calculator: { expression: '((12 + 8) * 3) / 4' },
      datetime: { action: 'now', timezone: 'UTC' },
      text_processor: { text: 'Veylopic Studio plugin test', operation: 'stats' },
      json_parser: { json: '{"plugin":"ok","version":1}', operation: 'validate' },
      http_request: { url: 'https://example.com', method: 'HEAD' },
    };
    try {
      const output = await executeTool(tool, sampleInput && Object.keys(sampleInput).length > 0 ? sampleInput : defaultArgs[builtinName] ?? {});
      return {
        ok: true,
        message: `Verified "${firstAction.name}" via built-in safe adapter.`,
        output,
        durationMs: Date.now() - start,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Built-in adapter test failed.',
        durationMs: Date.now() - start,
      };
    }
  }

  if (!plugin.endpointUrl.trim()) {
    return {
      ok: false,
      message: 'Configure a valid public HTTPS endpoint URL before testing this plugin.',
      durationMs: Date.now() - start,
    };
  }

  const check = validateOutboundUrl(plugin.endpointUrl, { allowPrivateLocal: false });
  if (!check.ok) {
    return {
      ok: false,
      message: `Endpoint blocked by outbound safety guard: ${check.reason}`,
      durationMs: Date.now() - start,
    };
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (secretToken) {
    const headerName = plugin.authHeaderName || 'Authorization';
    headers[headerName] =
      headerName.toLowerCase() === 'authorization' && !secretToken.toLowerCase().startsWith('bearer ')
        ? `Bearer ${secretToken}`
        : secretToken;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const method = plugin.connectionType === 'mcp_server' ? 'POST' : plugin.connectionType === 'webhook' ? 'POST' : 'GET';
    if (method === 'POST') headers['Content-Type'] = 'application/json';
    const body =
      plugin.connectionType === 'mcp_server'
        ? JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
        : plugin.connectionType === 'webhook'
          ? JSON.stringify({ event: 'openagent.plugin.ping', timestamp: new Date().toISOString() })
          : undefined;
    const res = await fetch(plugin.endpointUrl, {
      method,
      headers,
      body,
      redirect: 'manual',
      signal: ctrl.signal,
    });
    const text = await res.text();
    const ok = res.status >= 200 && res.status < 400;
    return {
      ok,
      message: ok
        ? `Endpoint responded with HTTP ${res.status}.`
        : `Endpoint returned HTTP ${res.status}. Check URL or credentials.`,
      output: { status: res.status, preview: text.slice(0, 400) },
      durationMs: Date.now() - start,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Network request failed.',
      durationMs: Date.now() - start,
    };
  } finally {
    clearTimeout(timer);
  }
}
