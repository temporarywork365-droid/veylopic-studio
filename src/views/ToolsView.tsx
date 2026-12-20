import React, { useState } from 'react';
import { FileCode2, Globe, Play, Plus, RefreshCw, Server, Trash2, Wrench } from 'lucide-react';
import { apiFetch, formatDuration } from '../lib/api';
import type { McpServer, OpenApiSource, ToolDefinition } from '../shared/types';
import {
  Button,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  Select,
  StatusLabel,
  Textarea,
} from '../components/ui/Primitives';

interface ToolsViewProps {
  initialTab?: 'mcp' | 'library';
  tools: ToolDefinition[];
  mcpServers: McpServer[];
  openApiSources: OpenApiSource[];
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', msg: string) => void;
}

const SAMPLE_TEST_INPUTS: Record<string, Record<string, unknown>> = {
  calculator: { expression: '((12 + 8) * 3) / 4' },
  datetime: { action: 'now', timezone: 'UTC' },
  text_processor: {
    text: 'Veylopic Studio enables local agents and visual workflows. Visit https://example.com',
    operation: 'stats',
  },
  json_parser: { json: '{"agent":"research","tools":["calc","json"]}', operation: 'query', path: 'tools.1' },
  http_request: { url: 'https://httpbin.org/get', method: 'GET' },
};

const SAMPLE_OPENAPI = JSON.stringify(
  {
    openapi: '3.0.3',
    info: { title: 'Sample Public Status API', version: '1.0.0' },
    servers: [{ url: 'https://api.example.com' }],
    paths: {
      '/v1/status': {
        get: { operationId: 'getStatus', summary: 'Check service status' },
      },
      '/v1/items': {
        get: {
          operationId: 'listItems',
          summary: 'List items by category',
          parameters: [{ name: 'category', in: 'query', required: false, description: 'Filter category' }],
        },
      },
    },
  },
  null,
  2,
);

export const ToolsView: React.FC<ToolsViewProps> = ({
  initialTab = 'library',
  tools,
  mcpServers,
  openApiSources,
  onRefresh,
  onToast,
}) => {
  const [tab, setTab] = useState<'library' | 'mcp' | 'openapi' | 'webhooks'>(initialTab);
  const [testTool, setTestTool] = useState<ToolDefinition | null>(null);
  const [testInputJson, setTestInputJson] = useState('{}');
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  // Webhook/Custom tool modal
  const [createOpen, setCreateOpen] = useState(false);
  const [tName, setTName] = useState('');
  const [tDisplay, setTDisplay] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tUrl, setTUrl] = useState('');
  const [tMethod, setTMethod] = useState('POST');

  // MCP form
  const [mcpOpen, setMcpOpen] = useState(false);
  const [mcpName, setMcpName] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpToken, setMcpToken] = useState('');
  const [probingId, setProbingId] = useState<string | null>(null);

  // OpenAPI form
  const [oapiOpen, setOapiOpen] = useState(false);
  const [oapiSpec, setOapiSpec] = useState(SAMPLE_OPENAPI);
  const [oapiName, setOapiName] = useState('');

  const openTester = (tool: ToolDefinition) => {
    setTestTool(tool);
    setTestInputJson(JSON.stringify(SAMPLE_TEST_INPUTS[tool.name] ?? {}, null, 2));
    setTestOutput(null);
  };

  const runToolTest = async () => {
    if (!testTool) return;
    setTesting(true);
    setTestOutput(null);
    try {
      const parsed = JSON.parse(testInputJson);
      const res = await apiFetch<{ ok: boolean; output?: unknown; error?: string; durationMs: number }>(
        `/tools/${testTool.id}/test`,
        { method: 'POST', body: JSON.stringify({ input: parsed }) },
      );
      await onRefresh();
      if (res.ok) {
        setTestOutput(JSON.stringify(res.output, null, 2));
        onToast('success', `Tool "${testTool.displayName}" passed in ${formatDuration(res.durationMs)}.`);
      } else {
        setTestOutput(`Error: ${res.error}`);
        onToast('error', res.error || 'Tool test failed.');
      }
    } catch (err) {
      setTestOutput(`Error: ${err instanceof Error ? err.message : 'Invalid JSON input'}`);
      onToast('error', err instanceof Error ? err.message : 'Invalid JSON input.');
    } finally {
      setTesting(false);
    }
  };

  const toggleToolEnabled = async (tool: ToolDefinition) => {
    try {
      await apiFetch(`/tools/${tool.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !tool.enabled }),
      });
      await onRefresh();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/tools', {
        method: 'POST',
        body: JSON.stringify({
          name: tName.trim(),
          displayName: tDisplay.trim(),
          description: tDesc.trim(),
          category: 'webhook',
          requiresApproval: true,
          inputSchema: {
            type: 'object',
            properties: {
              payload: { type: 'string', description: 'JSON string or message sent to the webhook.' },
            },
          },
          config: { url: tUrl.trim(), method: tMethod, timeoutMs: 10000 },
        }),
      });
      await onRefresh();
      setCreateOpen(false);
      setTName('');
      setTDisplay('');
      setTDesc('');
      setTUrl('');
      onToast('success', 'Webhook tool registered with approval gate enabled.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create webhook.');
    }
  };

  const handleAddMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/mcp', {
        method: 'POST',
        body: JSON.stringify({ name: mcpName.trim(), url: mcpUrl.trim(), authToken: mcpToken.trim() }),
      });
      await onRefresh();
      setMcpOpen(false);
      setMcpName('');
      setMcpUrl('');
      setMcpToken('');
      onToast('success', 'MCP server registered. Click Probe to discover tools.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to register MCP server.');
    }
  };

  const handleProbeMcp = async (srv: McpServer) => {
    setProbingId(srv.id);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(`/mcp/${srv.id}/probe`, {
        method: 'POST',
      });
      await onRefresh();
      onToast(res.ok ? 'success' : 'error', res.message);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'MCP probe failed.');
    } finally {
      setProbingId(null);
    }
  };

  const handleImportOpenApi = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/openapi/import', {
        method: 'POST',
        body: JSON.stringify({ name: oapiName.trim(), spec: oapiSpec }),
      });
      await onRefresh();
      setOapiOpen(false);
      setOapiName('');
      onToast('success', 'OpenAPI specification parsed and imported.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'OpenAPI import failed.');
    }
  };

  const handleRegisterOps = async (src: OpenApiSource) => {
    try {
      const res = await apiFetch<{ createdCount: number }>(`/openapi/${src.id}/register-tools`, {
        method: 'POST',
        body: JSON.stringify({ operationIds: src.operations.map((o) => o.operationId) }),
      });
      await onRefresh();
      setTab('library');
      onToast('success', `Registered ${res.createdCount} tool(s) from "${src.name}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Registration failed.');
    }
  };

  const webhookTools = tools.filter((t) => t.category === 'webhook' || t.category === 'custom');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Tool library
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage real built-in tools, guarded webhooks, Streamable HTTP MCP servers, and OpenAPI
            integrations.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <Button variant="secondary" size="sm" onClick={() => setMcpOpen(true)}>
            <Server className="w-3.5 h-3.5" />
            Add MCP server
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setOapiOpen(true)}>
            <FileCode2 className="w-3.5 h-3.5" />
            Import OpenAPI
          </Button>
          <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            New webhook
          </Button>
        </div>
      </div>

      {/* Category tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start overflow-x-auto w-fit max-w-full">
        {[
          { id: 'library', label: `All tools (${tools.length})` },
          { id: 'mcp', label: `MCP servers (${mcpServers.length})` },
          { id: 'openapi', label: `OpenAPI (${openApiSources.length})` },
          { id: 'webhooks', label: `Webhooks (${webhookTools.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {(tab === 'library' || tab === 'webhooks') && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {(tab === 'webhooks' ? webhookTools : tools).length === 0 ? (
            <div className="md:col-span-2 xl:col-span-3">
              <EmptyState
                icon={<Globe className="w-5 h-5" />}
                title="No webhook tools yet"
                description="Register a guarded outbound webhook endpoint with timeout limits and approval gates."
                action={
                  <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
                    Create webhook tool
                  </Button>
                }
              />
            </div>
          ) : (
            (tab === 'webhooks' ? webhookTools : tools).map((tool) => (
              <div
                key={tool.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                        {tool.displayName}
                      </h3>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {tool.name} · {tool.category}
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={tool.enabled}
                        onChange={() => void toggleToolEnabled(tool)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span className="text-slate-600 dark:text-slate-400">
                        {tool.enabled ? 'On' : 'Off'}
                      </span>
                    </label>
                  </div>
                  <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {tool.description}
                  </p>
                  <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <StatusLabel status={tool.lastTestStatus} />
                    <span aria-hidden="true">·</span>
                    <span>{tool.executionCount} calls</span>
                    {tool.requiresApproval && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Approval required</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <Button variant="secondary" size="sm" onClick={() => openTester(tool)}>
                    <Play className="w-3.5 h-3.5" />
                    Test tool
                  </Button>
                  {tool.category !== 'builtin' && (
                    <button
                      type="button"
                      onClick={() => {
                        void apiFetch(`/tools/${tool.id}`, { method: 'DELETE' }).then(() => {
                          void onRefresh();
                          onToast('success', `Deleted "${tool.displayName}".`);
                        });
                      }}
                      aria-label={`Delete ${tool.displayName}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'mcp' && (
        <div className="space-y-4">
          {mcpServers.length === 0 ? (
            <EmptyState
              icon={<Server className="w-5 h-5" />}
              title="No MCP servers registered"
              description="Connect remote Streamable HTTP MCP servers to discover tools dynamically. Local stdio execution is disabled by default for security."
              action={
                <Button variant="primary" size="sm" onClick={() => setMcpOpen(true)}>
                  Register MCP server
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {mcpServers.map((srv) => (
                <div
                  key={srv.id}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                        {srv.name}
                      </h3>
                      <div className="text-xs text-slate-500 font-mono truncate">{srv.url}</div>
                    </div>
                    <StatusLabel status={srv.status} />
                  </div>
                  {srv.lastError && <p className="text-xs text-red-600 dark:text-red-400">{srv.lastError}</p>}
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Streamable HTTP · {srv.discoveredTools.length} discovered tools
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={probingId === srv.id}
                      onClick={() => void handleProbeMcp(srv)}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Probe tools
                    </Button>
                    <button
                      type="button"
                      onClick={() => void apiFetch(`/mcp/${srv.id}`, { method: 'DELETE' }).then(onRefresh)}
                      aria-label={`Delete MCP server ${srv.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'openapi' && (
        <div className="space-y-4">
          {openApiSources.length === 0 ? (
            <EmptyState
              icon={<FileCode2 className="w-5 h-5" />}
              title="No OpenAPI specs imported"
              description="Paste any OpenAPI 3.x or Swagger 2.0 JSON specification to discover operations and turn them into callable tools."
              action={
                <Button variant="primary" size="sm" onClick={() => setOapiOpen(true)}>
                  Import OpenAPI JSON
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {openApiSources.map((src) => (
                <div
                  key={src.id}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">{src.name}</h3>
                      <div className="text-xs text-slate-500 font-mono">
                        OpenAPI {src.specVersion} · {src.baseUrl || 'No base URL'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void apiFetch(`/openapi/${src.id}`, { method: 'DELETE' }).then(onRefresh)
                      }
                      aria-label={`Delete ${src.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-40 overflow-y-auto">
                    {src.operations.map((op) => (
                      <div key={op.operationId} className="py-1.5 flex items-center gap-2">
                        <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 w-12">
                          {op.method}
                        </span>
                        <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                          {op.path}
                        </span>
                        <span className="text-slate-400 truncate ml-auto">{op.summary}</span>
                      </div>
                    ))}
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => void handleRegisterOps(src)}>
                    <Wrench className="w-3.5 h-3.5" />
                    Register {src.operations.length} operation(s) as tools
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Test Tool Modal */}
      <Modal
        open={Boolean(testTool)}
        onClose={() => setTestTool(null)}
        title={`Test tool: ${testTool?.displayName ?? ''}`}
        description={testTool?.description}
      >
        <div className="space-y-4">
          <div>
            <FieldLabel htmlFor="tool-input-json" label="Input JSON arguments" />
            <Textarea
              id="tool-input-json"
              rows={5}
              className="font-mono text-xs"
              value={testInputJson}
              onChange={(e) => setTestInputJson(e.target.value)}
            />
          </div>
          <Button variant="primary" loading={testing} onClick={() => void runToolTest()}>
            <Play className="w-3.5 h-3.5" />
            Execute tool
          </Button>
          {testOutput !== null && (
            <div>
              <FieldLabel label="Real execution output" />
              <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs overflow-x-auto max-h-60">
                {testOutput}
              </pre>
            </div>
          )}
        </div>
      </Modal>

      {/* New Webhook Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Register webhook tool">
        <form onSubmit={(e) => void handleCreateWebhook(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="wh-name" label="Tool identifier" hint="letters, numbers, underscore" />
              <Input
                id="wh-name"
                placeholder="notify_slack"
                value={tName}
                onChange={(e) => setTName(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="wh-display" label="Display name" />
              <Input
                id="wh-display"
                placeholder="Notify Slack"
                value={tDisplay}
                onChange={(e) => setTDisplay(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="wh-desc" label="Description" />
            <Input
              id="wh-desc"
              placeholder="Send an alert payload to an external endpoint"
              value={tDesc}
              onChange={(e) => setTDesc(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <FieldLabel htmlFor="wh-url" label="Public HTTPS URL" />
              <Input
                id="wh-url"
                type="url"
                placeholder="https://example.com/webhook"
                value={tUrl}
                onChange={(e) => setTUrl(e.target.value)}
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="wh-method" label="Method" />
              <Select id="wh-method" value={tMethod} onChange={(e) => setTMethod(e.target.value)}>
                <option value="POST">POST</option>
                <option value="GET">GET</option>
                <option value="PUT">PUT</option>
              </Select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Register webhook
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add MCP Modal */}
      <Modal open={mcpOpen} onClose={() => setMcpOpen(false)} title="Register MCP server (Streamable HTTP)">
        <form onSubmit={(e) => void handleAddMcp(e)} className="space-y-4">
          <div>
            <FieldLabel htmlFor="mcp-name" label="Server name" />
            <Input
              id="mcp-name"
              value={mcpName}
              onChange={(e) => setMcpName(e.target.value)}
              placeholder="Internal Docs MCP"
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="mcp-url" label="Streamable HTTP endpoint URL" />
            <Input
              id="mcp-url"
              type="url"
              value={mcpUrl}
              onChange={(e) => setMcpUrl(e.target.value)}
              placeholder="https://mcp.example.com/mcp"
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="mcp-tok" label="Bearer token (optional, session-only)" />
            <Input
              id="mcp-tok"
              type="password"
              value={mcpToken}
              onChange={(e) => setMcpToken(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setMcpOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Add server
            </Button>
          </div>
        </form>
      </Modal>

      {/* Import OpenAPI Modal */}
      <Modal
        open={oapiOpen}
        onClose={() => setOapiOpen(false)}
        title="Import OpenAPI specification"
        maxWidth="max-w-xl"
      >
        <form onSubmit={(e) => void handleImportOpenApi(e)} className="space-y-4">
          <div>
            <FieldLabel htmlFor="oapi-name" label="Display name (optional)" />
            <Input
              id="oapi-name"
              value={oapiName}
              onChange={(e) => setOapiName(e.target.value)}
              placeholder="Uses spec info.title if blank"
            />
          </div>
          <div>
            <FieldLabel htmlFor="oapi-spec" label="OpenAPI 3.x / Swagger 2.0 JSON" />
            <Textarea
              id="oapi-spec"
              rows={10}
              className="font-mono text-xs"
              value={oapiSpec}
              onChange={(e) => setOapiSpec(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setOapiOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Parse & import
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
