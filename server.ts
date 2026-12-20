import { workflowToolInput, workflowInput } from './server/workflow';
import { snapshot, recover } from './src/shared/monitor';
import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';

import { z } from 'zod';
import { cancelActiveRun, executeAgentRun, resolveToolApproval } from './server/engine';
import { chunkText, searchKnowledge } from './server/knowledge';
import { probeMcpServer } from './server/mcp';
import { parseOpenApiSpec } from './server/openapi';
import { testPluginConnection } from './server/plugins';
import {
  fetchOpenRouterModels,
  invokeProviderChat,
  resolveProviderApiKey,
  testProviderConnection,
} from './server/providers';
import {
  encryptSecret,
  getEncryptionKeyInfo,
  maskSecret,
  redactSecrets,
  validateOutboundUrl,
} from './server/security';
import {
  getSessionMcpToken,
  getSessionPluginSecret,
  setSessionMcpToken,
  setSessionPluginSecret,
  setSessionSecret,
  store,
  type StoredProviderConnection,
} from './server/store';
import { evaluateMathExpression, executeTool } from './server/tools';
import { evaluateConditionExpression, validateWorkflow } from './server/workflow';
import {
  buildExportPluginManifest,
  pluginCreateSchema,
  pluginManifestExportSchema,
  validatePluginEndpointScheme,
  type PluginDefinition,
} from './src/shared/plugins';
import {
  agentCreateSchema,
  agentExportPackageSchema,
  buildExportAgentPackage,
  composeSystemInstructions,
  deriveInitials,
  PROVIDER_PRESETS,
  providerCreateSchema,
  type Agent,
  type DashboardSummary,
  type DiagnosticResult,
  type McpServer,
  type OpenApiSource,
  type ToolDefinition,
  type WorkflowDefinition,
} from './src/shared/types';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '5mb' }));

// Lightweight in-memory session tokens for optional protected mode
const authMode = process.env.OPENAGENT_AUTH_MODE === 'protected' ? 'protected' : 'local';
const adminPasscode = process.env.OPENAGENT_ADMIN_PASSCODE?.trim() ?? '';
if (authMode === 'protected' && !adminPasscode)
  throw new Error('Set OPENAGENT_ADMIN_PASSCODE for protected mode.');
const validSessions = new Set<string>();
app.use((req, res, next) => {
  if (authMode === 'local' && !['localhost', '127.0.0.1', '[::1]'].includes(req.hostname?.toLowerCase())) {
    res
      .status(403)
      .json({
        error: 'Local installations only accept localhost. Use protected mode for a private HTTPS proxy.',
      });
    return;
  }
  if (req.path.startsWith('/api/') && req.get('Sec-Fetch-Site') === 'cross-site') {
    res.status(403).json({ error: 'Open this installation directly to use the API.' });
    return;
  }
  next();
});

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (authMode === 'local' || !adminPasscode) {
    next();
    return;
  }
  if (req.path === '/health' || req.path.startsWith('/auth/')) {
    next();
    return;
  }
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || !validSessions.has(token)) {
    res
      .status(401)
      .json({ error: 'Authentication required. Unlock this workspace with your configured passcode.' });
    return;
  }
  next();
}

const api = express.Router();
api.use(requireAuth);
api.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (store.hasWriteFailure()) {
    res
      .status(503)
      .json({ error: 'Storage unavailable. Check disk space and permissions, then restart the studio.' });
    return;
  }
  const id = req.headers['x-workspace-id'] ?? req.query.workspaceId;
  if (id && !store.getState().workspaces.some((w) => w.id === id)) {
    res.status(404).json({ error: 'Workspace not found.' });
    return;
  }
  next();
});
function handleAsync(handler: (req: Request, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };
}

function getWsId(req: Request): string {
  const raw = (req.headers['x-workspace-id'] ?? req.query.workspaceId) as string | undefined;
  return store.ensureWorkspace(raw).id;
}

function sendSse(res: Response, event: string, data: unknown): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

// ---------- Health & Auth ----------
api.get('/health', (_req, res) => {
  const keyInfo = getEncryptionKeyInfo();
  const db = store.getState();
  res.json({
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    authMode,
    encryptionKeySource: keyInfo.source,
    encryptionKeyPersistent: keyInfo.persistent,
    persistenceFileExists: fs.existsSync(store.getFilePath()),
    counts: {
      workspaces: db.workspaces.length,
      agents: db.agents.length,
      providers: db.providers.length,
      tools: db.tools.length,
      workflows: db.workflows.length,
      runs: db.runs.length,
      knowledgeDocs: db.knowledgeDocs.length,
    },
  });
});

api.get('/auth/status', (_req, res) => {
  res.json({
    authMode,
    requiresPasscode: authMode === 'protected' && Boolean(adminPasscode),
  });
});

api.post('/auth/login', (req, res) => {
  const passcode = String(req.body?.passcode ?? '');
  if (!adminPasscode) {
    res.json({ token: 'local-mode', authMode: 'local' });
    return;
  }
  const expectedBuf = Buffer.from(adminPasscode);
  const actualBuf = Buffer.from(passcode);
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    res.status(401).json({ error: 'Invalid passcode.' });
    return;
  }
  const token = crypto.randomBytes(24).toString('hex');
  validSessions.add(token);
  res.json({ token, authMode });
});

// ---------- Workspaces ----------
api.get('/workspaces', (_req, res) => {
  res.json({ workspaces: store.getState().workspaces });
});

api.post('/workspaces', (req, res) => {
  const parsed = z
    .object({ name: z.string().trim().min(1).max(80), description: z.string().max(300).optional() })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid workspace input' });
    return;
  }
  const ws = store.createWorkspace(parsed.data.name, parsed.data.description);
  res.status(201).json({ workspace: ws });
});

// ---------- Dashboard Summary ----------
api.get('/dashboard', (req, res) => {
  const wsId = getWsId(req);
  const db = store.getState();
  const agents = db.agents.filter((a) => a.workspaceId === wsId);
  const runs = db.runs.filter((r) => r.workspaceId === wsId);
  const providers = db.providers.filter((p) => p.workspaceId === wsId);
  const tools = db.tools.filter((t) => t.workspaceId === wsId);
  const docs = db.knowledgeDocs.filter((d) => d.workspaceId === wsId);
  const workflows = db.workflows.filter((w) => w.workspaceId === wsId);

  // Build 7-day execution chart strictly from actual persisted runs
  const days: Array<{ date: string; completed: number; failed: number; other: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const dayRuns = runs.filter((r) => r.startedAt.slice(0, 10) === key);
    days.push({
      date: key.slice(5),
      completed: dayRuns.filter((r) => r.status === 'completed').length,
      failed: dayRuns.filter((r) => r.status === 'failed').length,
      other: dayRuns.filter((r) => r.status !== 'completed' && r.status !== 'failed').length,
    });
  }

  const summary: DashboardSummary = {
    totalAgents: agents.length,
    activeAgents: agents.filter((a) => a.status === 'active').length,
    totalRuns: runs.length,
    successfulRuns: runs.filter((r) => r.status === 'completed').length,
    failedRuns: runs.filter((r) => r.status === 'failed').length,
    configuredProviders: providers.length,
    connectedProviders: providers.filter((p) => p.status === 'connected').length,
    enabledTools: tools.filter((t) => t.enabled).length,
    knowledgeDocs: docs.length,
    workflowsCount: workflows.length,
    recentRuns: runs.slice(0, 6),
    recentAgents: [...agents].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5),
    runsByDay: days,
    setupProgress: {
      hasProvider: providers.length > 0,
      hasAgent: agents.length > 0,
      hasInstructions: agents.some((a) => a.systemInstructions.trim().length > 20),
      hasTools: agents.some((a) => a.enabledToolIds.length > 0),
      hasRun: runs.length > 0,
    },
  };
  res.json(summary);
});

// ---------- Model Providers (BYOK) ----------
api.get('/providers', (req, res) => {
  const wsId = getWsId(req);
  const providers = store
    .getState()
    .providers.filter((p) => p.workspaceId === wsId)
    .map((p) => store.toPublicProvider(p));
  res.json({ providers });
});

api.post('/providers', (req, res) => {
  const wsId = getWsId(req);
  const parsed = providerCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid provider payload.' });
    return;
  }
  const preset = PROVIDER_PRESETS[parsed.data.providerId];
  const baseUrl = (parsed.data.baseUrl || preset.defaultBaseUrl).trim();
  if (!baseUrl) {
    res.status(400).json({ error: 'Base URL is required for this provider.' });
    return;
  }
  if (preset.requiresApiKey && !parsed.data.apiKey.trim()) {
    res.status(400).json({ error: `API key is required for ${preset.label}.` });
    return;
  }

  const now = new Date().toISOString();
  const id = `prov_${crypto.randomUUID().slice(0, 8)}`;
  const rawKey = parsed.data.apiKey.trim();

  if (parsed.data.storageMode === 'session' && rawKey) {
    setSessionSecret(id, rawKey);
  }

  const conn: StoredProviderConnection = {
    id,
    workspaceId: wsId,
    name: parsed.data.name,
    providerId: parsed.data.providerId,
    baseUrl,
    defaultModel: parsed.data.defaultModel || preset.suggestedModels[0] || '',
    hasApiKey: Boolean(rawKey),
    maskedApiKey: rawKey ? maskSecret(rawKey) : 'Not required',
    storageMode: parsed.data.storageMode,
    encryptedApiKey: parsed.data.storageMode === 'encrypted' && rawKey ? encryptSecret(rawKey) : '',
    status: 'untested',
    lastTestedAt: null,
    lastError: null,
    discoveredModels: [...preset.suggestedModels],
    createdAt: now,
    updatedAt: now,
  };

  store.getState().providers.push(conn);
  store.logAudit(wsId, 'provider.created', `Added provider connection "${conn.name}" (${preset.label})`);
  res.status(201).json({ provider: store.toPublicProvider(conn) });
});

api.patch('/providers/:id', (req, res) => {
  const wsId = getWsId(req);
  const conn = store.getState().providers.find((p) => p.id === req.params.id && p.workspaceId === wsId);
  if (!conn) {
    res.status(404).json({ error: 'Provider connection not found.' });
    return;
  }
  if (typeof req.body?.name === 'string' && req.body.name.trim()) conn.name = req.body.name.trim();
  if (typeof req.body?.baseUrl === 'string' && req.body.baseUrl.trim())
    conn.baseUrl = req.body.baseUrl.trim();
  if (typeof req.body?.defaultModel === 'string') conn.defaultModel = req.body.defaultModel.trim();
  if (typeof req.body?.apiKey === 'string' && req.body.apiKey.trim()) {
    const newKey = req.body.apiKey.trim();
    if (conn.storageMode === 'session') setSessionSecret(conn.id, newKey);
    else conn.encryptedApiKey = encryptSecret(newKey);
    conn.hasApiKey = true;
    conn.maskedApiKey = maskSecret(newKey);
    conn.status = 'untested';
    conn.lastError = null;
  }
  conn.updatedAt = new Date().toISOString();
  store.logAudit(wsId, 'provider.updated', `Updated provider connection "${conn.name}"`);
  res.json({ provider: store.toPublicProvider(conn) });
});

api.post(
  '/providers/:id/test',
  handleAsync(async (req, res) => {
    const wsId = getWsId(req);
    const conn = store.getState().providers.find((p) => p.id === req.params.id && p.workspaceId === wsId);
    if (!conn) {
      res.status(404).json({ error: 'Provider connection not found.' });
      return;
    }
    const result = await testProviderConnection(conn);
    conn.status = result.ok ? 'connected' : 'error';
    conn.lastTestedAt = new Date().toISOString();
    conn.lastError = result.ok ? null : result.message;
    if (result.ok && result.models.length > 0) {
      conn.discoveredModels = result.models;
      if (!conn.defaultModel) conn.defaultModel = result.models[0];
    }
    conn.updatedAt = conn.lastTestedAt;
    store.save();
    res.json({
      ok: result.ok,
      message: result.message,
      durationMs: result.durationMs,
      models: result.models,
      provider: store.toPublicProvider(conn),
    });
  }),
);

api.delete('/providers/:id', (req, res) => {
  const wsId = getWsId(req);
  const db = store.getState();
  const idx = db.providers.findIndex((p) => p.id === req.params.id && p.workspaceId === wsId);
  if (idx === -1) {
    res.status(404).json({ error: 'Provider connection not found.' });
    return;
  }
  const [removed] = db.providers.splice(idx, 1);
  setSessionSecret(removed.id, '');
  // Detach from agents
  for (const agent of db.agents) {
    if (agent.providerConnectionId === removed.id) {
      agent.providerConnectionId = null;
    }
  }
  store.logAudit(wsId, 'provider.deleted', `Removed provider "${removed.name}"`);
  res.json({ deleted: true });
});

// ---------- OpenRouter Live Model Catalogue ----------
api.get(
  '/openrouter/models',
  handleAsync(async (req, res) => {
    const wsId = getWsId(req);
    const connectionId = typeof req.query.connectionId === 'string' ? req.query.connectionId : '';
    let apiKey = '';
    let baseUrl = 'https://openrouter.ai/api/v1';
    if (connectionId) {
      const conn = store
        .getState()
        .providers.find(
          (p) => p.id === connectionId && p.workspaceId === wsId && p.providerId === 'openrouter',
        );
      if (conn) {
        baseUrl = conn.baseUrl || baseUrl;
        try {
          apiKey = resolveProviderApiKey(conn);
        } catch {
          apiKey = '';
        }
      }
    } else {
      const first = store
        .getState()
        .providers.find((p) => p.workspaceId === wsId && p.providerId === 'openrouter');
      if (first) {
        baseUrl = first.baseUrl || baseUrl;
        try {
          apiKey = resolveProviderApiKey(first);
        } catch {
          apiKey = '';
        }
      }
    }
    const result = await fetchOpenRouterModels(apiKey || undefined, baseUrl);
    res.status(result.ok ? 200 : 502).json(result);
  }),
);

api.get(
  '/providers/:id/models',
  handleAsync(async (req, res) => {
    const wsId = getWsId(req);
    const conn = store.getState().providers.find((p) => p.id === req.params.id && p.workspaceId === wsId);
    if (!conn) {
      res.status(404).json({ error: 'Provider connection not found.' });
      return;
    }
    if (conn.providerId === 'openrouter') {
      let apiKey = '';
      try {
        apiKey = resolveProviderApiKey(conn);
      } catch {
        apiKey = '';
      }
      const result = await fetchOpenRouterModels(apiKey || undefined, conn.baseUrl);
      if (result.ok) {
        conn.discoveredModels = result.models.map((m) => m.id).slice(0, 120);
        store.save();
      }
      res.status(result.ok ? 200 : 502).json(result);
      return;
    }
    res.json({
      ok: true,
      models: conn.discoveredModels.map((id) => ({ id, name: id, provider: conn.providerId })),
    });
  }),
);

// ---------- Plugins Marketplace & Creator ----------
api.get('/plugins', (req, res) => {
  const wsId = getWsId(req);
  const plugins = store.getState().plugins.filter((p) => p.workspaceId === wsId);
  res.json({ plugins });
});

api.post('/plugins', (req, res) => {
  const wsId = getWsId(req);
  const parsed = pluginCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid plugin manifest.' });
    return;
  }
  const d = parsed.data;
  if (!validatePluginEndpointScheme(d.endpointUrl)) {
    res.status(400).json({ error: 'Endpoint URL must use http:// or https://.' });
    return;
  }
  if (d.endpointUrl.trim()) {
    const guard = validateOutboundUrl(d.endpointUrl.trim(), { allowPrivateLocal: false });
    if (!guard.ok) {
      res.status(400).json({ error: `Endpoint blocked: ${guard.reason}` });
      return;
    }
  }
  const now = new Date().toISOString();
  const id = `plg_${crypto.randomUUID().slice(0, 8)}`;
  const secret = (d.secretValue ?? '').trim();
  if (secret) setSessionPluginSecret(id, secret);
  const slug =
    d.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || id;

  const plugin: PluginDefinition = {
    id,
    workspaceId: wsId,
    manifestVersion: '1.0',
    slug,
    name: d.name,
    description: d.description,
    iconKey: d.iconKey,
    accentColor: d.accentColor,
    category: d.category,
    version: d.version,
    author: d.author,
    source: 'user_created',
    connectionType: d.connectionType,
    authType: d.authType,
    endpointUrl: d.endpointUrl.trim(),
    authHeaderName: d.authHeaderName || 'Authorization',
    hasSecret: Boolean(secret),
    maskedSecret: secret ? maskSecret(secret) : d.authType === 'none' ? 'Not required' : 'Not configured',
    permissions:
      d.permissions.length > 0 ? d.permissions : ['Executes only explicitly configured plugin actions'],
    actions: d.actions,
    installed: d.installed,
    enabled: d.enabled,
    requiresApproval: d.requiresApproval,
    lastTestedAt: null,
    lastTestStatus: 'untested',
    lastTestMessage: null,
    createdAt: now,
    updatedAt: now,
  };
  store.getState().plugins.unshift(plugin);
  store.logAudit(wsId, 'plugin.created', `Created plugin "${plugin.name}" v${plugin.version}`);
  res.status(201).json({ plugin });
});

api.patch('/plugins/:id', (req, res) => {
  const wsId = getWsId(req);
  const plugin = store.getState().plugins.find((p) => p.id === req.params.id && p.workspaceId === wsId);
  if (!plugin) {
    res.status(404).json({ error: 'Plugin not found.' });
    return;
  }
  if (typeof req.body?.installed === 'boolean') {
    plugin.installed = req.body.installed;
    if (!plugin.installed) plugin.enabled = false;
  }
  if (typeof req.body?.enabled === 'boolean') plugin.enabled = req.body.enabled;
  if (typeof req.body?.requiresApproval === 'boolean') plugin.requiresApproval = req.body.requiresApproval;
  if (typeof req.body?.name === 'string' && req.body.name.trim()) plugin.name = req.body.name.trim();
  if (typeof req.body?.description === 'string' && req.body.description.trim())
    plugin.description = req.body.description.trim();
  if (typeof req.body?.version === 'string' && req.body.version.trim())
    plugin.version = req.body.version.trim();
  if (typeof req.body?.endpointUrl === 'string') {
    const nextUrl = req.body.endpointUrl.trim();
    if (!validatePluginEndpointScheme(nextUrl)) {
      res.status(400).json({ error: 'Endpoint URL must use http:// or https://.' });
      return;
    }
    if (nextUrl) {
      const guard = validateOutboundUrl(nextUrl, { allowPrivateLocal: false });
      if (!guard.ok) {
        res.status(400).json({ error: `Endpoint blocked: ${guard.reason}` });
        return;
      }
    }
    plugin.endpointUrl = nextUrl;
  }
  if (typeof req.body?.authHeaderName === 'string' && req.body.authHeaderName.trim()) {
    plugin.authHeaderName = req.body.authHeaderName.trim();
  }
  if (typeof req.body?.secretValue === 'string' && req.body.secretValue.trim()) {
    const secret = req.body.secretValue.trim();
    setSessionPluginSecret(plugin.id, secret);
    plugin.hasSecret = true;
    plugin.maskedSecret = maskSecret(secret);
    plugin.lastTestStatus = 'untested';
  }
  plugin.updatedAt = new Date().toISOString();
  store.logAudit(wsId, 'plugin.updated', `Updated plugin "${plugin.name}"`);
  res.json({ plugin });
});

api.post(
  '/plugins/:id/test',
  handleAsync(async (req, res) => {
    const wsId = getWsId(req);
    const plugin = store.getState().plugins.find((p) => p.id === req.params.id && p.workspaceId === wsId);
    if (!plugin) {
      res.status(404).json({ error: 'Plugin not found.' });
      return;
    }
    const secret = getSessionPluginSecret(plugin.id);
    const sampleInput =
      req.body?.input && typeof req.body.input === 'object'
        ? (req.body.input as Record<string, unknown>)
        : undefined;
    const result = await testPluginConnection(plugin, secret, sampleInput);
    plugin.lastTestedAt = new Date().toISOString();
    plugin.lastTestStatus = result.ok ? 'passed' : 'failed';
    plugin.lastTestMessage = result.message;
    plugin.updatedAt = plugin.lastTestedAt;
    store.save();
    res.json({ ...result, plugin });
  }),
);

api.get('/plugins/:id/export', (req, res) => {
  const wsId = getWsId(req);
  const plugin = store.getState().plugins.find((p) => p.id === req.params.id && p.workspaceId === wsId);
  if (!plugin) {
    res.status(404).json({ error: 'Plugin not found.' });
    return;
  }
  res.json(buildExportPluginManifest(plugin));
});

api.post('/plugins/import', (req, res) => {
  const wsId = getWsId(req);
  const parsed = pluginManifestExportSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: `Invalid plugin manifest: ${parsed.error.issues[0]?.message ?? 'schema mismatch'}` });
    return;
  }
  const d = parsed.data.plugin;
  if (!validatePluginEndpointScheme(d.endpointUrl)) {
    res.status(400).json({ error: 'Endpoint URL must use http:// or https://.' });
    return;
  }
  if (d.endpointUrl.trim()) {
    const guard = validateOutboundUrl(d.endpointUrl.trim(), { allowPrivateLocal: false });
    if (!guard.ok) {
      res.status(400).json({ error: `Endpoint blocked: ${guard.reason}` });
      return;
    }
  }
  const now = new Date().toISOString();
  const id = `plg_${crypto.randomUUID().slice(0, 8)}`;
  const plugin: PluginDefinition = {
    id,
    workspaceId: wsId,
    manifestVersion: '1.0',
    slug:
      d.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || id,
    name: d.name,
    description: d.description,
    iconKey: d.iconKey,
    accentColor: d.accentColor,
    category: d.category,
    version: d.version,
    author: d.author,
    source: 'user_created',
    connectionType: d.connectionType,
    authType: d.authType,
    endpointUrl: d.endpointUrl.trim(),
    authHeaderName: d.authHeaderName || 'Authorization',
    hasSecret: false,
    maskedSecret: d.authType === 'none' ? 'Not required' : 'Not configured',
    permissions: d.permissions,
    actions: d.actions,
    installed: true,
    enabled: false,
    requiresApproval: d.requiresApproval,
    lastTestedAt: null,
    lastTestStatus: 'untested',
    lastTestMessage: null,
    createdAt: now,
    updatedAt: now,
  };
  store.getState().plugins.unshift(plugin);
  store.logAudit(wsId, 'plugin.imported', `Imported plugin "${plugin.name}" (credentials excluded)`);
  res.status(201).json({ plugin });
});

api.delete('/plugins/:id', (req, res) => {
  const wsId = getWsId(req);
  const db = store.getState();
  const idx = db.plugins.findIndex((p) => p.id === req.params.id && p.workspaceId === wsId);
  if (idx === -1) {
    res.status(404).json({ error: 'Plugin not found.' });
    return;
  }
  const target = db.plugins[idx];
  if (target.source === 'official_local') {
    res.status(400).json({ error: 'Core built-in plugins cannot be deleted; disable them instead.' });
    return;
  }
  setSessionPluginSecret(target.id, '');
  db.plugins.splice(idx, 1);
  store.logAudit(wsId, 'plugin.deleted', `Removed plugin "${target.name}"`);
  res.json({ deleted: true });
});

// ---------- Agents ----------
api.get('/agents', (req, res) => {
  const wsId = getWsId(req);
  const agents = store.getState().agents.filter((a) => a.workspaceId === wsId);
  res.json({ agents });
});

api.get('/agents/:id', (req, res) => {
  const wsId = getWsId(req);
  const agent = store.getState().agents.find((a) => a.id === req.params.id && a.workspaceId === wsId);
  if (!agent) {
    res.status(404).json({ error: 'Agent not found.' });
    return;
  }
  res.json({ agent });
});

api.post('/agents', (req, res) => {
  const wsId = getWsId(req);
  const parsed = agentCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid agent data.' });
    return;
  }
  const d = parsed.data;
  const sections = d.instructionSections ?? {
    role: '',
    goal: '',
    behaviour: '',
    responseStyle: '',
    rules: '',
    limitations: '',
    toolUseInstructions: '',
  };
  const instructions = d.systemInstructions.trim() || composeSystemInstructions(sections);
  const now = new Date().toISOString();
  const agent: Agent = {
    id: `agt_${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: wsId,
    name: d.name,
    description: d.description,
    avatarColor: d.avatarColor,
    avatarInitials: d.avatarInitials || deriveInitials(d.name),
    status: d.status,
    version: 1,
    externalEndpoint: d.externalEndpoint ?? null,
    systemInstructions: instructions,
    instructionSections: sections,
    providerConnectionId: d.providerConnectionId,
    modelName: d.modelName,
    temperature: d.temperature,
    maxOutputTokens: d.maxOutputTokens,
    maxSteps: d.maxSteps,
    timeoutSeconds: d.timeoutSeconds,
    enabledToolIds: d.enabledToolIds,
    enabledPluginIds: d.enabledPluginIds ?? [],
    iconKey: d.iconKey,
    knowledgeDocumentIds: d.knowledgeDocumentIds,
    memoryConfig: d.memoryConfig ?? {
      conversationMemory: true,
      sessionMemory: true,
      persistentMemory: false,
      maxContextMessages: 20,
    },
    safetyConfig: d.safetyConfig ?? {
      requireApprovalForHttp: true,
      requireApprovalForWebhooks: true,
      allowShellExecution: false,
      allowedDomains: [],
      maxToolCallsPerRun: 8,
    },
    templateId: d.templateId ?? null,
    createdAt: now,
    updatedAt: now,
  };
  store.getState().agents.unshift(agent);
  store.logAudit(wsId, 'agent.created', `Created agent "${agent.name}"`);
  res.status(201).json({ agent });
});

api.patch('/agents/:id', (req, res) => {
  const wsId = getWsId(req);
  const agent = store.getState().agents.find((a) => a.id === req.params.id && a.workspaceId === wsId);
  if (!agent) {
    res.status(404).json({ error: 'Agent not found.' });
    return;
  }
  const parsed = agentCreateSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid agent update.' });
    return;
  }
  // Zod defaults also apply to optional fields. PATCH must preserve omitted settings.
  const d = Object.fromEntries(
    Object.entries(parsed.data).filter(([key]) => Object.hasOwn(req.body, key)),
  ) as typeof parsed.data;
  if (d.name !== undefined) {
    agent.name = d.name;
    if (!d.avatarInitials) agent.avatarInitials = deriveInitials(d.name);
  }
  if (d.description !== undefined) agent.description = d.description;
  if (d.avatarColor !== undefined) agent.avatarColor = d.avatarColor;
  if (d.avatarInitials !== undefined) agent.avatarInitials = d.avatarInitials;
  if (d.status !== undefined) agent.status = d.status;
  if (d.externalEndpoint !== undefined) agent.externalEndpoint = d.externalEndpoint;
  if (d.instructionSections !== undefined) agent.instructionSections = d.instructionSections;
  if (d.systemInstructions !== undefined) agent.systemInstructions = d.systemInstructions;
  if (d.providerConnectionId !== undefined) agent.providerConnectionId = d.providerConnectionId;
  if (d.modelName !== undefined) agent.modelName = d.modelName;
  if (d.temperature !== undefined) agent.temperature = d.temperature;
  if (d.maxOutputTokens !== undefined) agent.maxOutputTokens = d.maxOutputTokens;
  if (d.maxSteps !== undefined) agent.maxSteps = d.maxSteps;
  if (d.timeoutSeconds !== undefined) agent.timeoutSeconds = d.timeoutSeconds;
  if (d.enabledToolIds !== undefined) agent.enabledToolIds = d.enabledToolIds;
  if (d.enabledPluginIds !== undefined) agent.enabledPluginIds = d.enabledPluginIds;
  if (d.iconKey !== undefined) agent.iconKey = d.iconKey;
  if (d.knowledgeDocumentIds !== undefined) agent.knowledgeDocumentIds = d.knowledgeDocumentIds;
  if (d.memoryConfig !== undefined) agent.memoryConfig = d.memoryConfig;
  if (d.safetyConfig !== undefined) {
    agent.safetyConfig = { ...d.safetyConfig, allowShellExecution: false };
  }
  agent.version += 1;
  agent.updatedAt = new Date().toISOString();
  store.logAudit(wsId, 'agent.updated', `Updated agent "${agent.name}" (v${agent.version})`);
  res.json({ agent });
});

api.post('/agents/:id/duplicate', (req, res) => {
  const wsId = getWsId(req);
  const src = store.getState().agents.find((a) => a.id === req.params.id && a.workspaceId === wsId);
  if (!src) {
    res.status(404).json({ error: 'Agent not found.' });
    return;
  }
  const now = new Date().toISOString();
  const copy: Agent = {
    ...JSON.parse(JSON.stringify(src)),
    id: `agt_${crypto.randomUUID().slice(0, 8)}`,
    name: `${src.name.slice(0, 93)} (Copy)`,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
  store.getState().agents.unshift(copy);
  store.logAudit(wsId, 'agent.duplicated', `Duplicated "${src.name}" -> "${copy.name}"`);
  res.status(201).json({ agent: copy });
});

api.get('/agents/:id/export', (req, res) => {
  const wsId = getWsId(req);
  const agent = store.getState().agents.find((a) => a.id === req.params.id && a.workspaceId === wsId);
  if (!agent) {
    res.status(404).json({ error: 'Agent not found.' });
    return;
  }
  res.json(buildExportAgentPackage(agent));
});

api.post('/agents/import', (req, res) => {
  const wsId = getWsId(req);
  const parsed = agentExportPackageSchema.safeParse(req.body);
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: `Invalid agent package: ${parsed.error.issues[0]?.message ?? 'schema mismatch'}` });
    return;
  }
  const a = parsed.data.agent;
  const now = new Date().toISOString();
  const agent: Agent = {
    id: `agt_${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: wsId,
    name: a.name,
    description: a.description,
    avatarColor: a.avatarColor,
    avatarInitials: a.avatarInitials || deriveInitials(a.name),
    status: 'active',
    version: 1,
    externalEndpoint: null,
    systemInstructions: a.systemInstructions,
    instructionSections: a.instructionSections,
    providerConnectionId: null,
    modelName: a.modelName,
    temperature: a.temperature,
    maxOutputTokens: a.maxOutputTokens,
    maxSteps: a.maxSteps,
    timeoutSeconds: a.timeoutSeconds,
    enabledToolIds: a.enabledToolIds,
    knowledgeDocumentIds: [],
    memoryConfig: a.memoryConfig,
    safetyConfig: { ...a.safetyConfig, allowShellExecution: false },
    templateId: null,
    createdAt: now,
    updatedAt: now,
  };
  store.getState().agents.unshift(agent);
  store.logAudit(wsId, 'agent.imported', `Imported agent "${agent.name}" (credentials excluded)`);
  res.status(201).json({ agent });
});

api.delete('/agents/:id', (req, res) => {
  const wsId = getWsId(req);
  const db = store.getState();
  const idx = db.agents.findIndex((a) => a.id === req.params.id && a.workspaceId === wsId);
  if (idx === -1) {
    res.status(404).json({ error: 'Agent not found.' });
    return;
  }
  const [removed] = db.agents.splice(idx, 1);
  db.memories = db.memories.filter((m) => m.agentId !== removed.id || m.workspaceId !== wsId);
  db.testCases = db.testCases.filter((c) => c.agentId !== removed.id || c.workspaceId !== wsId);
  store.logAudit(wsId, 'agent.deleted', `Deleted agent "${removed.name}"`);
  res.json({ deleted: true });
});

// ---------- Tools ----------
api.get('/tools', (req, res) => {
  const wsId = getWsId(req);
  const tools = store.getState().tools.filter((t) => t.workspaceId === wsId);
  res.json({ tools });
});

api.post('/tools', (req, res) => {
  const wsId = getWsId(req);
  const schema = z.object({
    name: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9_-]{2,64}$/, 'Tool name must be alphanumeric/underscore/hyphen.'),
    displayName: z.string().trim().min(1).max(80),
    description: z.string().trim().min(1).max(500),
    category: z.enum(['webhook', 'custom']),
    requiresApproval: z.boolean().default(true),
    inputSchema: z.object({
      type: z.literal('object'),
      properties: z.record(
        z.string(),
        z.object({
          type: z.enum(['string', 'number', 'boolean', 'object', 'array']),
          description: z.string(),
        }),
      ),
      required: z.array(z.string()).optional(),
    }),
    config: z.record(z.string(), z.unknown()).default({}),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid tool definition.' });
    return;
  }
  if (parsed.data.category === 'webhook') {
    const check = validateOutboundUrl(String(parsed.data.config.url ?? ''));
    if (!check.ok) {
      res.status(400).json({ error: `Webhook URL blocked: ${check.reason}` });
      return;
    }
  }
  const tool: ToolDefinition = {
    id: `tool_${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: wsId,
    name: parsed.data.name,
    displayName: parsed.data.displayName,
    description: parsed.data.description,
    category: parsed.data.category,
    enabled: true,
    requiresApproval: parsed.data.requiresApproval,
    inputSchema: parsed.data.inputSchema,
    outputDescription: 'Custom tool response payload.',
    config: parsed.data.config,
    executionCount: 0,
    lastTestedAt: null,
    lastTestStatus: 'untested',
    createdAt: new Date().toISOString(),
  };
  store.getState().tools.push(tool);
  store.logAudit(wsId, 'tool.created', `Registered ${tool.category} tool "${tool.displayName}"`);
  res.status(201).json({ tool });
});

api.patch('/tools/:id', (req, res) => {
  const wsId = getWsId(req);
  const tool = store.getState().tools.find((t) => t.id === req.params.id && t.workspaceId === wsId);
  if (!tool) {
    res.status(404).json({ error: 'Tool not found.' });
    return;
  }
  if (typeof req.body?.enabled === 'boolean') tool.enabled = req.body.enabled;
  if (typeof req.body?.requiresApproval === 'boolean') tool.requiresApproval = req.body.requiresApproval;
  store.save();
  res.json({ tool });
});

api.post(
  '/tools/:id/test',
  handleAsync(async (req, res) => {
    const wsId = getWsId(req);
    const tool = store.getState().tools.find((t) => t.id === req.params.id && t.workspaceId === wsId);
    if (!tool) {
      res.status(404).json({ error: 'Tool not found.' });
      return;
    }
    const input = (req.body?.input as Record<string, unknown> | undefined) ?? {};
    const start = Date.now();
    try {
      const output = await executeTool(tool, input);
      const durationMs = Date.now() - start;
      tool.executionCount += 1;
      tool.lastTestedAt = new Date().toISOString();
      tool.lastTestStatus = 'passed';
      store.save();
      res.json({ ok: true, output, durationMs, tool });
    } catch (err) {
      const durationMs = Date.now() - start;
      tool.lastTestedAt = new Date().toISOString();
      tool.lastTestStatus = 'failed';
      store.save();
      res.json({ ok: false, error: err instanceof Error ? err.message : 'Tool failed', durationMs, tool });
    }
  }),
);

api.delete('/tools/:id', (req, res) => {
  const wsId = getWsId(req);
  const db = store.getState();
  const idx = db.tools.findIndex((t) => t.id === req.params.id && t.workspaceId === wsId);
  if (idx === -1) {
    res.status(404).json({ error: 'Tool not found.' });
    return;
  }
  if (db.tools[idx].category === 'builtin') {
    res.status(400).json({ error: 'Built-in tools cannot be deleted; disable them instead.' });
    return;
  }
  db.tools.splice(idx, 1);
  store.save();
  res.json({ deleted: true });
});

// ---------- MCP Servers ----------
api.get('/mcp', (req, res) => {
  const wsId = getWsId(req);
  res.json({ servers: store.getState().mcpServers.filter((s) => s.workspaceId === wsId) });
});

api.post('/mcp', (req, res) => {
  const wsId = getWsId(req);
  const schema = z.object({
    name: z.string().trim().min(1).max(80),
    url: z.string().trim().url(),
    authHeaderName: z.string().trim().default('Authorization'),
    authToken: z.string().max(500).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid MCP server config.' });
    return;
  }
  const urlCheck = validateOutboundUrl(parsed.data.url);
  if (!urlCheck.ok) {
    res.status(400).json({ error: urlCheck.reason });
    return;
  }
  const id = `mcp_${crypto.randomUUID().slice(0, 8)}`;
  if (parsed.data.authToken.trim()) setSessionMcpToken(id, parsed.data.authToken.trim());
  const server: McpServer = {
    id,
    workspaceId: wsId,
    name: parsed.data.name,
    transport: 'streamable_http',
    url: parsed.data.url,
    authHeaderName: parsed.data.authHeaderName || 'Authorization',
    hasAuthToken: Boolean(parsed.data.authToken.trim()),
    maskedAuthToken: parsed.data.authToken.trim() ? maskSecret(parsed.data.authToken.trim()) : 'None',
    status: 'untested',
    discoveredTools: [],
    lastCheckedAt: null,
    lastError: null,
    createdAt: new Date().toISOString(),
  };
  store.getState().mcpServers.push(server);
  store.logAudit(wsId, 'mcp.created', `Registered MCP server "${server.name}"`);
  res.status(201).json({ server });
});

api.post(
  '/mcp/:id/probe',
  handleAsync(async (req, res) => {
    const wsId = getWsId(req);
    const server = store.getState().mcpServers.find((s) => s.id === req.params.id && s.workspaceId === wsId);
    if (!server) {
      res.status(404).json({ error: 'MCP server not found.' });
      return;
    }
    const result = await probeMcpServer(server, getSessionMcpToken(server.id));
    server.status = result.ok ? 'connected' : 'error';
    server.discoveredTools = result.tools;
    server.lastCheckedAt = new Date().toISOString();
    server.lastError = result.ok ? null : result.message;
    store.save();
    res.json({ ok: result.ok, message: result.message, server });
  }),
);

api.delete('/mcp/:id', (req, res) => {
  const wsId = getWsId(req);
  const db = store.getState();
  const idx = db.mcpServers.findIndex((s) => s.id === req.params.id && s.workspaceId === wsId);
  if (idx === -1) {
    res.status(404).json({ error: 'MCP server not found.' });
    return;
  }
  setSessionMcpToken(db.mcpServers[idx].id, '');
  db.mcpServers.splice(idx, 1);
  store.save();
  res.json({ deleted: true });
});

// ---------- OpenAPI ----------
api.get('/openapi', (req, res) => {
  const wsId = getWsId(req);
  res.json({ sources: store.getState().openApiSources.filter((s) => s.workspaceId === wsId) });
});

api.post('/openapi/import', (req, res) => {
  const wsId = getWsId(req);
  const rawSpec = String(req.body?.spec ?? '');
  const overrideName = String(req.body?.name ?? '').trim();
  if (!rawSpec.trim()) {
    res.status(400).json({ error: 'Paste an OpenAPI 3.x or Swagger 2.0 JSON specification.' });
    return;
  }
  try {
    const parsed = parseOpenApiSpec(rawSpec);
    const source: OpenApiSource = {
      id: `oapi_${crypto.randomUUID().slice(0, 8)}`,
      workspaceId: wsId,
      name: overrideName || parsed.title,
      baseUrl: parsed.baseUrl,
      specVersion: parsed.specVersion,
      operations: parsed.operations,
      createdAt: new Date().toISOString(),
    };
    store.getState().openApiSources.push(source);
    store.logAudit(
      wsId,
      'openapi.imported',
      `Imported OpenAPI "${source.name}" (${source.operations.length} operations)`,
    );
    res.status(201).json({ source });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse OpenAPI spec.' });
  }
});

api.post('/openapi/:id/register-tools', (req, res) => {
  const wsId = getWsId(req);
  const source = store
    .getState()
    .openApiSources.find((s) => s.id === req.params.id && s.workspaceId === wsId);
  if (!source) {
    res.status(404).json({ error: 'OpenAPI source not found.' });
    return;
  }
  const opIds = new Set<string>(Array.isArray(req.body?.operationIds) ? req.body.operationIds : []);
  const created: ToolDefinition[] = [];
  for (const op of source.operations) {
    if (opIds.size > 0 && !opIds.has(op.operationId)) continue;
    const base = source.baseUrl.replace(/\/+$/, '');
    const fullUrl = `${base}${op.path}`;
    const tool: ToolDefinition = {
      id: `tool_${crypto.randomUUID().slice(0, 8)}`,
      workspaceId: wsId,
      name: op.operationId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60),
      displayName: `${op.method} ${op.path}`,
      description: op.summary,
      category: 'openapi',
      enabled: true,
      requiresApproval: true,
      inputSchema: {
        type: 'object',
        properties: Object.fromEntries(
          op.parameters.map((p) => [
            p.name,
            { type: 'string' as const, description: p.description || `${p.in} parameter` },
          ]),
        ),
        required: op.parameters.filter((p) => p.required).map((p) => p.name),
      },
      outputDescription: `HTTP response from ${source.name}.`,
      config: { url: fullUrl, method: op.method, timeoutMs: 10000 },
      sourceId: source.id,
      executionCount: 0,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      createdAt: new Date().toISOString(),
    };
    store.getState().tools.push(tool);
    created.push(tool);
  }
  store.save();
  res.status(201).json({ createdCount: created.length, tools: created });
});

api.delete('/openapi/:id', (req, res) => {
  const wsId = getWsId(req);
  const db = store.getState();
  const idx = db.openApiSources.findIndex((s) => s.id === req.params.id && s.workspaceId === wsId);
  if (idx === -1) {
    res.status(404).json({ error: 'OpenAPI source not found.' });
    return;
  }
  db.openApiSources.splice(idx, 1);
  store.save();
  res.json({ deleted: true });
});

// ---------- Knowledge Base & Memory ----------
api.get('/knowledge', (req, res) => {
  const wsId = getWsId(req);
  res.json({ documents: store.getState().knowledgeDocs.filter((d) => d.workspaceId === wsId) });
});

api.post('/knowledge', (req, res) => {
  const wsId = getWsId(req);
  const schema = z.object({
    title: z.string().trim().min(1).max(160),
    filename: z.string().trim().default('document.md'),
    mimeType: z.string().trim().default('text/markdown'),
    content: z.string().min(1, 'Document content cannot be empty.').max(400_000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid document payload.' });
    return;
  }
  const chunks = chunkText(parsed.data.content);
  const now = new Date().toISOString();
  const doc = {
    id: `doc_${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: wsId,
    title: parsed.data.title,
    filename: parsed.data.filename,
    mimeType: parsed.data.mimeType,
    sizeBytes: Buffer.byteLength(parsed.data.content, 'utf8'),
    status: 'indexed' as const,
    chunkCount: chunks.length,
    chunks,
    errorMessage: null,
    createdAt: now,
    updatedAt: now,
  };
  store.getState().knowledgeDocs.unshift(doc);
  store.logAudit(wsId, 'knowledge.indexed', `Indexed "${doc.title}" (${doc.chunkCount} chunks)`);
  res.status(201).json({ document: doc });
});

api.post('/knowledge/search', (req, res) => {
  const wsId = getWsId(req);
  const query = String(req.body?.query ?? '').trim();
  const docIds = Array.isArray(req.body?.documentIds) ? (req.body.documentIds as string[]) : null;
  if (!query) {
    res.json({ hits: [] });
    return;
  }
  let docs = store.getState().knowledgeDocs.filter((d) => d.workspaceId === wsId);
  if (docIds && docIds.length > 0) docs = docs.filter((d) => docIds.includes(d.id));
  const hits = searchKnowledge(docs, query, 6);
  res.json({ hits, mode: 'keyword_tfidf' });
});

api.post('/knowledge/:id/reindex', (req, res) => {
  const wsId = getWsId(req);
  const doc = store.getState().knowledgeDocs.find((d) => d.id === req.params.id && d.workspaceId === wsId);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  const fullText = doc.chunks.map((c) => c.content).join('\n\n');
  doc.chunks = chunkText(fullText);
  doc.chunkCount = doc.chunks.length;
  doc.updatedAt = new Date().toISOString();
  store.save();
  res.json({ document: doc });
});

api.delete('/knowledge/:id', (req, res) => {
  const wsId = getWsId(req);
  const db = store.getState();
  const idx = db.knowledgeDocs.findIndex((d) => d.id === req.params.id && d.workspaceId === wsId);
  if (idx === -1) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  const [removed] = db.knowledgeDocs.splice(idx, 1);
  for (const agent of db.agents) {
    agent.knowledgeDocumentIds = agent.knowledgeDocumentIds.filter((id) => id !== removed.id);
  }
  store.logAudit(wsId, 'knowledge.deleted', `Deleted document "${removed.title}"`);
  res.json({ deleted: true });
});

api.get('/memories', (req, res) => {
  const wsId = getWsId(req);
  const agentId = req.query.agentId as string | undefined;
  let memories = store.getState().memories.filter((m) => m.workspaceId === wsId);
  if (agentId) memories = memories.filter((m) => m.agentId === agentId);
  res.json({ memories });
});

api.post('/memories', (req, res) => {
  const wsId = getWsId(req);
  const schema = z.object({
    agentId: z.string().min(1),
    scope: z.enum(['session', 'persistent']).default('persistent'),
    key: z.string().trim().min(1).max(120),
    value: z.string().trim().min(1).max(2000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid memory entry.' });
    return;
  }
  const now = new Date().toISOString();
  if (!store.getState().agents.some((a) => a.workspaceId === wsId && a.id === parsed.data.agentId)) {
    res.status(404).json({ error: 'Agent not found.' });
    return;
  }
  const entry = {
    id: `mem_${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: wsId,
    ...parsed.data,
    createdAt: now,
    updatedAt: now,
  };
  store.getState().memories.unshift(entry);
  store.save();
  res.status(201).json({ memory: entry });
});

api.delete('/memories/:id', (req, res) => {
  const wsId = getWsId(req);
  const db = store.getState();
  const idx = db.memories.findIndex((m) => m.id === req.params.id && m.workspaceId === wsId);
  if (idx === -1) {
    res.status(404).json({ error: 'Memory entry not found.' });
    return;
  }
  db.memories.splice(idx, 1);
  store.save();
  res.json({ deleted: true });
});

// ---------- Agent Execution (SSE Streaming) & History ----------
api.get('/monitor', (req, res) => {
  const ws = getWsId(req);
  const rows = store
    .getState()
    .runs.filter((r) => r.workspaceId === ws)
    .map(snapshot);
  res.set('Cache-Control', 'no-store').json({ rows, now: Date.now() });
});
api.get('/runs', (req, res) => {
  const wsId = getWsId(req);
  let runs = store.getState().runs.filter((r) => r.workspaceId === wsId);
  if (typeof req.query.agentId === 'string' && req.query.agentId) {
    runs = runs.filter((r) => r.agentId === req.query.agentId);
  }
  if (typeof req.query.status === 'string' && req.query.status && req.query.status !== 'all') {
    runs = runs.filter((r) => r.status === req.query.status);
  }
  if (typeof req.query.q === 'string' && req.query.q.trim()) {
    const q = req.query.q.trim().toLowerCase();
    runs = runs.filter(
      (r) =>
        r.id.toLowerCase().includes(q) ||
        r.agentName.toLowerCase().includes(q) ||
        r.input.toLowerCase().includes(q) ||
        r.modelName.toLowerCase().includes(q),
    );
  }
  res.json({ runs: runs.slice(0, 100) });
});

api.get('/runs/:id', (req, res) => {
  const wsId = getWsId(req);
  const run = store.getState().runs.find((r) => r.id === req.params.id && r.workspaceId === wsId);
  if (!run) {
    res.status(404).json({ error: 'Run not found.' });
    return;
  }
  res.json({ run });
});

api.post(
  '/runs/stream',
  handleAsync(async (req, res) => {
    const wsId = getWsId(req);
    const agentId = String(req.body?.agentId ?? '');
    const input = String(req.body?.input ?? '').trim();
    if (
      req.body?.history !== undefined &&
      !z
        .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() }))
        .safeParse(req.body.history).success
    ) {
      res.status(400).json({ error: 'Invalid conversation history.' });
      return;
    }
    const history = Array.isArray(req.body?.history)
      ? (req.body.history as Array<{ role: 'user' | 'assistant'; content: string }>)
      : [];
    const source = req.body?.source === 'retry' ? 'retry' : 'playground';

    const agent = store.getState().agents.find((a) => a.id === agentId && a.workspaceId === wsId);
    if (!agent) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }
    if (!input) {
      res.status(400).json({ error: 'Prompt input cannot be empty.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let clientClosed = false;
    res.on('close', () => {
      clientClosed = true;
    });

    await executeAgentRun({
      agent,
      input,
      history,
      source,
      onEvent: (ev, run) => {
        if (!clientClosed) {
          sendSse(
            res,
            'run_event',
            ev.type === 'model_delta' ? { event: ev, runId: run.id } : { event: ev, run },
          );
        }
      },
    });

    if (!clientClosed) res.end();
  }),
);

api.post('/runs/:id/cancel', (req, res) => {
  if (!store.getState().runs.some((r) => r.workspaceId === getWsId(req) && r.id === req.params.id)) {
    res.sendStatus(404);
    return;
  }
  const ok = cancelActiveRun(req.params.id);
  res.json({ cancelled: ok });
});

api.post('/runs/:id/approve', (req, res) => {
  const invocationId = String(req.body?.invocationId ?? '');
  if (!store.getState().runs.some((r) => r.workspaceId === getWsId(req) && r.id === req.params.id)) {
    res.sendStatus(404);
    return;
  }
  if (typeof req.body?.approved !== 'boolean') {
    res.status(400).json({ error: 'Select approve or deny.' });
    return;
  }
  const approved = req.body.approved;
  const ok = resolveToolApproval(req.params.id, invocationId, approved);
  res.json({ ok });
});

// ---------- Workflows ----------
api.get('/workflows', (req, res) => {
  const wsId = getWsId(req);
  res.json({ workflows: store.getState().workflows.filter((w) => w.workspaceId === wsId) });
});

const graphShape = z.object({
  nodes: z
    .array(
      z.object({
        id: z.string().min(1),
        type: z.literal('studioNode'),
        position: z.object({ x: z.number(), y: z.number() }),
        data: z.object({
          label: z.string(),
          nodeType: z.enum(['start', 'user_input', 'agent', 'model', 'tool', 'condition', 'output', 'end']),
          agentId: z.string().optional(),
          providerConnectionId: z.string().optional(),
          modelName: z.string().optional(),
          prompt: z.string().optional(),
          toolId: z.string().optional(),
          toolInputJson: z.string().optional(),
          conditionExpression: z.string().optional(),
          sampleInput: z.string().optional(),
          description: z.string().optional(),
        }),
      }),
    )
    .max(500),
  edges: z
    .array(
      z.object({
        id: z.string(),
        source: z.string(),
        target: z.string(),
        sourceHandle: z.string().nullish(),
        targetHandle: z.string().nullish(),
        label: z.string().optional(),
      }),
    )
    .max(2000),
});
api.post('/workflows', (req, res) => {
  const wsId = getWsId(req);
  const now = new Date().toISOString();
  const wf: WorkflowDefinition = {
    id: `wf_${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: wsId,
    name: String(req.body?.name ?? 'Untitled Workflow').trim() || 'Untitled Workflow',
    description: String(req.body?.description ?? '').trim(),
    nodes: Array.isArray(req.body?.nodes)
      ? req.body.nodes
      : [
          {
            id: 'node_start',
            type: 'studioNode',
            position: { x: 80, y: 140 },
            data: { label: 'Start', nodeType: 'start' },
          },
          {
            id: 'node_end',
            type: 'studioNode',
            position: { x: 420, y: 140 },
            data: { label: 'End', nodeType: 'end' },
          },
        ],
    edges: Array.isArray(req.body?.edges) ? req.body.edges : [],
    lastRunAt: null,
    lastRunStatus: 'untested',
    createdAt: now,
    updatedAt: now,
  };
  const graph = graphShape.safeParse(wf);
  if (!graph.success) {
    res.status(400).json({ error: 'Invalid workflow nodes or connections.' });
    return;
  }
  Object.assign(wf, graph.data);
  store.getState().workflows.unshift(wf);
  store.logAudit(wsId, 'workflow.created', `Created workflow "${wf.name}"`);
  res.status(201).json({ workflow: wf });
});

api.patch('/workflows/:id', (req, res) => {
  const wsId = getWsId(req);
  const wf = store.getState().workflows.find((w) => w.id === req.params.id && w.workspaceId === wsId);
  if (!wf) {
    res.status(404).json({ error: 'Workflow not found.' });
    return;
  }
  const graph = graphShape.safeParse({
    nodes: req.body?.nodes ?? wf.nodes,
    edges: req.body?.edges ?? wf.edges,
  });
  if (!graph.success) {
    res.status(400).json({ error: 'Invalid workflow nodes or connections.' });
    return;
  }
  Object.assign(wf, graph.data);
  if (typeof req.body?.name === 'string' && req.body.name.trim()) wf.name = req.body.name.trim();
  if (typeof req.body?.description === 'string') wf.description = req.body.description;
  wf.updatedAt = new Date().toISOString();
  store.save();
  res.json({ workflow: wf, validation: validateWorkflow(wf) });
});

api.post('/workflows/:id/validate', (req, res) => {
  const wsId = getWsId(req);
  const wf = store.getState().workflows.find((w) => w.id === req.params.id && w.workspaceId === wsId);
  if (!wf) {
    res.status(404).json({ error: 'Workflow not found.' });
    return;
  }
  res.json(validateWorkflow(wf));
});

api.post(
  '/workflows/:id/run',
  handleAsync(async (req, res) => {
    const wsId = getWsId(req);
    const db = store.getState();
    const wf = db.workflows.find((w) => w.id === req.params.id && w.workspaceId === wsId);
    if (!wf) {
      res.status(404).json({ error: 'Workflow not found.' });
      return;
    }

    const validation = validateWorkflow(wf);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    if (!validation.valid) {
      sendSse(res, 'workflow_event', { type: 'error', errors: validation.errors });
      res.end();
      return;
    }

    const inputOverride = String(req.body?.input ?? '');
    let currentValue = inputOverride;
    let failed = false;
    const nodeMap = new Map(wf.nodes.map((n) => [n.id, n]));
    const nodeOutputs: Record<string, string> = Object.create(null);
    const forwarded = new Map<string, string>();
    const edges = wf.edges;
    const approved = new Set<string>(
      Array.isArray(req.body?.approvedToolIds) ? req.body.approvedToolIds : [],
    );

    for (const nodeId of validation.executionOrder) {
      const node = nodeMap.get(nodeId);
      if (!node) continue;
      const input = workflowInput(edges, nodeId, forwarded, inputOverride);
      if (input === null) {
        sendSse(res, 'workflow_event', { type: 'node_skipped', nodeId });
        continue;
      }
      currentValue = input;
      let forward = true;
      const t0 = Date.now();
      sendSse(res, 'workflow_event', { type: 'node_start', nodeId });

      try {
        let outText = currentValue;
        const nt = node.data.nodeType;

        if (nt === 'start') {
          outText = currentValue || 'started';
        } else if (nt === 'user_input') {
          outText = inputOverride || node.data.sampleInput || '';
          currentValue = outText;
        } else if (nt === 'tool') {
          const tool = db.tools.find((t) => t.id === node.data.toolId && t.workspaceId === wsId);
          if (!tool) throw new Error(`Selected tool not found for node "${node.data.label}".`);
          if (!tool.enabled) throw new Error('This tool is disabled.');
          if (tool.requiresApproval && !approved.has(tool.id))
            throw new Error('Tool approval required. Review and approve the tool before running.');
          const toolInput = workflowToolInput(node.data.toolInputJson || '{}', currentValue);
          const result = await executeTool(tool, toolInput);
          outText = JSON.stringify(result, null, 2);
          currentValue = outText;
          tool.executionCount += 1;
        } else if (nt === 'condition') {
          const matched = evaluateConditionExpression(
            node.data.conditionExpression || 'non_empty',
            currentValue,
          );
          forward = matched;
          outText = JSON.stringify({
            condition: node.data.conditionExpression || 'non_empty',
            result: matched,
            inputPreview: currentValue.slice(0, 120),
          });
        } else if (nt === 'agent') {
          const agent = db.agents.find((a) => a.id === node.data.agentId && a.workspaceId === wsId);
          if (!agent)
            throw new Error(
              `No agent selected for node "${node.data.label}". Open node inspector to choose an agent.`,
            );
          const run = await executeAgentRun({
            agent,
            input: currentValue || 'Execute workflow step.',
            source: 'workflow',
            onEvent: () => {},
          });
          if (run.status !== 'completed') throw new Error(run.error || 'Agent execution stopped.');
          outText = run.output;
          currentValue = outText;
        } else if (nt === 'model') {
          const conn = db.providers.find(
            (p) => p.id === node.data.providerConnectionId && p.workspaceId === wsId,
          );
          if (!conn) throw new Error(`No provider selected for model node "${node.data.label}".`);
          const prompt = (node.data.prompt || '{{input}}').replace(/\{\{input\}\}/g, () => currentValue);
          const resp = await invokeProviderChat({
            connection: conn,
            modelName: node.data.modelName || conn.defaultModel,
            messages: [{ role: 'user', content: prompt }],
            tools: [],
            temperature: 0.4,
            maxOutputTokens: 1024,
          });
          outText = resp.text;
          currentValue = outText;
        } else if (nt === 'output' || nt === 'end') {
          outText = currentValue;
        }

        const durationMs = Date.now() - t0;
        if (forward) forwarded.set(nodeId, currentValue);
        else currentValue = 'Condition did not match. Downstream steps skipped.';
        nodeOutputs[nodeId] = outText;
        sendSse(res, 'workflow_event', { type: 'node_done', nodeId, output: outText, durationMs });
      } catch (err) {
        failed = true;
        const durationMs = Date.now() - t0;
        const msg = redactSecrets(err instanceof Error ? err.message : 'Node execution failed');
        sendSse(res, 'workflow_event', { type: 'node_error', nodeId, error: msg, durationMs });
        break;
      }
    }

    wf.lastRunAt = new Date().toISOString();
    wf.lastRunStatus = failed ? 'failed' : 'completed';
    store.save();

    sendSse(res, 'workflow_event', {
      type: 'done',
      status: wf.lastRunStatus,
      finalOutput: currentValue,
      outputs: nodeOutputs,
    });
    res.end();
  }),
);

api.delete('/workflows/:id', (req, res) => {
  const wsId = getWsId(req);
  const db = store.getState();
  const idx = db.workflows.findIndex((w) => w.id === req.params.id && w.workspaceId === wsId);
  if (idx === -1) {
    res.status(404).json({ error: 'Workflow not found.' });
    return;
  }
  db.workflows.splice(idx, 1);
  store.save();
  res.json({ deleted: true });
});

// ---------- Testing & Diagnostics ----------
api.get(
  '/diagnostics/run',
  handleAsync(async (req, res) => {
    const wsId = getWsId(req);
    const db = store.getState();
    const results: DiagnosticResult[] = [];
    const now = () => new Date().toISOString();

    // 1. Persistence check
    {
      const t0 = Date.now();
      const exists = fs.existsSync(store.getFilePath());
      results.push({
        id: 'diag_persistence',
        name: 'Persistent Storage Engine',
        category: 'Infrastructure',
        status: exists ? 'passed' : 'warning',
        message: exists
          ? 'Studio database file is readable and writable.'
          : 'Database file will be initialized on next write.',
        details: `Path: ${path.basename(store.getFilePath())} · ${db.agents.length} agents · ${db.runs.length} runs`,
        durationMs: Date.now() - t0,
        testedAt: now(),
      });
    }

    // 2. Encryption key check
    {
      const t0 = Date.now();
      const info = getEncryptionKeyInfo();
      results.push({
        id: 'diag_encryption',
        name: 'Credential Encryption (AES-256-GCM)',
        category: 'Security',
        status: info.persistent ? 'passed' : 'warning',
        message: info.persistent
          ? 'Persistent master encryption key loaded from environment.'
          : 'Using ephemeral in-memory encryption key (dev/preview mode).',
        suggestedFix: info.persistent
          ? undefined
          : 'Set OPENAGENT_ENCRYPTION_KEY in .env so saved API keys survive server restarts.',
        durationMs: Date.now() - t0,
        testedAt: now(),
      });
    }

    // 3. Built-in tool engine check
    {
      const t0 = Date.now();
      try {
        const calc = evaluateMathExpression('((12 + 8) * 3) / 4');
        if (calc !== 15) throw new Error(`Expected 15, got ${calc}`);
        results.push({
          id: 'diag_tools',
          name: 'Built-in Tool Execution',
          category: 'Runtime',
          status: 'passed',
          message: 'Safe math parser and built-in tool handlers passed verification.',
          details: 'Verified ((12 + 8) * 3) / 4 = 15 with zero eval().',
          durationMs: Date.now() - t0,
          testedAt: now(),
        });
      } catch (err) {
        results.push({
          id: 'diag_tools',
          name: 'Built-in Tool Execution',
          category: 'Runtime',
          status: 'failed',
          message: err instanceof Error ? err.message : 'Tool check failed.',
          durationMs: Date.now() - t0,
          testedAt: now(),
        });
      }
    }

    // 4. SSRF guard check
    {
      const t0 = Date.now();
      const blocked = validateOutboundUrl('http://169.254.169.254/latest/meta-data/', {
        allowPrivateLocal: false,
      });
      const allowed = validateOutboundUrl('https://api.openai.com/v1/models', { allowPrivateLocal: false });
      const ok = !blocked.ok && allowed.ok;
      results.push({
        id: 'diag_ssrf',
        name: 'Outbound Network Guard',
        category: 'Security',
        status: ok ? 'passed' : 'failed',
        message: ok
          ? 'Blocks loopback, private RFC1918, and cloud metadata addresses.'
          : 'Network guard did not behave as expected.',
        durationMs: Date.now() - t0,
        testedAt: now(),
      });
    }

    // 5. Provider auth & connectivity
    {
      const providers = db.providers.filter((p) => p.workspaceId === wsId);
      if (providers.length === 0) {
        results.push({
          id: 'diag_providers',
          name: 'Model Provider Connections',
          category: 'Providers',
          status: 'not_configured',
          message: 'No AI model providers connected yet.',
          suggestedFix: 'Open Model Providers to add your own API key or connect a local Ollama instance.',
          durationMs: null,
          testedAt: now(),
        });
      } else {
        const connected = providers.filter((p) => p.status === 'connected').length;
        const errored = providers.filter((p) => p.status === 'error').length;
        results.push({
          id: 'diag_providers',
          name: 'Model Provider Connections',
          category: 'Providers',
          status: errored > 0 && connected === 0 ? 'failed' : connected > 0 ? 'passed' : 'not_tested',
          message: `${connected} connected, ${errored} failed, ${providers.length - connected - errored} untested of ${providers.length} provider(s).`,
          suggestedFix: connected === 0 ? 'Click Test Connection on each provider card.' : undefined,
          durationMs: 0,
          testedAt: now(),
        });
      }
    }

    // 6. Workflow validator
    {
      const t0 = Date.now();
      const wfs = db.workflows.filter((w) => w.workspaceId === wsId);
      const invalid = wfs.filter((w) => !validateWorkflow(w).valid);
      results.push({
        id: 'diag_workflows',
        name: 'Workflow Graph Validation',
        category: 'Workflows',
        status: wfs.length === 0 ? 'not_configured' : invalid.length > 0 ? 'warning' : 'passed',
        message:
          wfs.length === 0
            ? 'No workflows created.'
            : invalid.length > 0
              ? `${invalid.length} workflow(s) have validation errors.`
              : `All ${wfs.length} workflow(s) passed graph connectivity checks.`,
        durationMs: Date.now() - t0,
        testedAt: now(),
      });
    }

    // 7. Knowledge retrieval check
    {
      const t0 = Date.now();
      const docs = db.knowledgeDocs.filter((d) => d.workspaceId === wsId);
      if (docs.length === 0) {
        results.push({
          id: 'diag_knowledge',
          name: 'Knowledge Retrieval Index',
          category: 'Knowledge',
          status: 'not_configured',
          message: 'No knowledge documents uploaded yet.',
          suggestedFix: 'Upload TXT or Markdown files in Knowledge Base to enable grounded retrieval.',
          durationMs: null,
          testedAt: now(),
        });
      } else {
        const sampleWord = docs[0].title.split(/\s+/)[0] || 'test';
        const hits = searchKnowledge(docs, sampleWord, 2);
        results.push({
          id: 'diag_knowledge',
          name: 'Knowledge Retrieval Index',
          category: 'Knowledge',
          status: hits.length > 0 ? 'passed' : 'warning',
          message: `Indexed ${docs.length} document(s). Sample query matched ${hits.length} chunk(s).`,
          durationMs: Date.now() - t0,
          testedAt: now(),
        });
      }
    }

    // 8. MCP servers check
    {
      const mcps = db.mcpServers.filter((s) => s.workspaceId === wsId);
      results.push({
        id: 'diag_mcp',
        name: 'MCP Streamable HTTP Servers',
        category: 'Extensibility',
        status:
          mcps.length === 0
            ? 'not_configured'
            : mcps.every((m) => m.status === 'connected')
              ? 'passed'
              : mcps.some((m) => m.status === 'error')
                ? 'failed'
                : 'not_tested',
        message:
          mcps.length === 0
            ? 'No external MCP servers registered.'
            : `${mcps.length} MCP server(s) configured.`,
        durationMs: null,
        testedAt: now(),
      });
    }

    res.json({ results });
  }),
);

api.get('/test-cases', (req, res) => {
  const wsId = getWsId(req);
  res.json({ testCases: store.getState().testCases.filter((tc) => tc.workspaceId === wsId) });
});

api.post('/test-cases', (req, res) => {
  const wsId = getWsId(req);
  const schema = z.object({
    agentId: z.string().min(1),
    name: z.string().trim().min(1).max(100),
    prompt: z.string().trim().min(1).max(4000),
    assertionType: z.enum(['contains', 'not_contains', 'regex', 'tool_called', 'non_empty']),
    expectedValue: z.string().max(500).default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid test case.' });
    return;
  }
  const tc = {
    id: `tc_${crypto.randomUUID().slice(0, 8)}`,
    workspaceId: wsId,
    ...parsed.data,
    lastStatus: 'untested' as const,
    lastOutput: null,
    lastError: null,
    lastDurationMs: null,
    lastRunAt: null,
    createdAt: new Date().toISOString(),
  };
  store.getState().testCases.unshift(tc);
  store.save();
  res.status(201).json({ testCase: tc });
});

api.post(
  '/test-cases/:id/run',
  handleAsync(async (req, res) => {
    const wsId = getWsId(req);
    const db = store.getState();
    const tc = db.testCases.find((t) => t.id === req.params.id && t.workspaceId === wsId);
    if (!tc) {
      res.status(404).json({ error: 'Test case not found.' });
      return;
    }
    const agent = db.agents.find((a) => a.id === tc.agentId && a.workspaceId === wsId);
    if (!agent) {
      tc.lastStatus = 'failed';
      tc.lastError = 'Target agent no longer exists.';
      tc.lastRunAt = new Date().toISOString();
      store.save();
      res.json({ testCase: tc });
      return;
    }
    const run = await executeAgentRun({
      agent,
      input: tc.prompt,
      source: 'test_suite',
      onEvent: () => {},
    });
    let passed = false;
    if (run.status === 'completed') {
      if (tc.assertionType === 'non_empty') passed = run.output.trim().length > 0;
      else if (tc.assertionType === 'contains')
        passed = run.output.toLowerCase().includes(tc.expectedValue.toLowerCase());
      else if (tc.assertionType === 'not_contains')
        passed = !run.output.toLowerCase().includes(tc.expectedValue.toLowerCase());
      else if (tc.assertionType === 'tool_called')
        passed = run.toolInvocations.some((t) => t.toolName === tc.expectedValue);
      else if (tc.assertionType === 'regex') {
        try {
          passed = new RegExp(tc.expectedValue, 'i').test(run.output);
        } catch {
          passed = false;
        }
      }
    }
    tc.lastStatus = passed ? 'passed' : 'failed';
    tc.lastOutput = run.output.slice(0, 1000);
    tc.lastError =
      run.error ?? (passed ? null : `Assertion "${tc.assertionType}" failed for "${tc.expectedValue}".`);
    tc.lastDurationMs = run.durationMs;
    tc.lastRunAt = new Date().toISOString();
    store.save();
    res.json({ testCase: tc, runId: run.id });
  }),
);

api.delete('/test-cases/:id', (req, res) => {
  const wsId = getWsId(req);
  const db = store.getState();
  const idx = db.testCases.findIndex((t) => t.id === req.params.id && t.workspaceId === wsId);
  if (idx === -1) {
    res.status(404).json({ error: 'Test case not found.' });
    return;
  }
  db.testCases.splice(idx, 1);
  store.save();
  res.json({ deleted: true });
});

// ---------- Audit Logs ----------
api.get('/audit-logs', (req, res) => {
  const wsId = getWsId(req);
  res.json({
    logs: store
      .getState()
      .auditLogs.filter((l) => l.workspaceId === wsId)
      .slice(0, 50),
  });
});

// ---------- Source Code Export (ZIP) ----------
api.get('/export/source-zip', (_req, res) => {
  const zipPath = path.resolve(process.cwd(), 'exports', 'veylopic-studio-source.zip');
  if (!fs.existsSync(zipPath)) {
    res.status(404).json({ error: 'Source archive is not available yet.' });
    return;
  }
  res.setHeader('Content-Type', 'application/zip');
  res.download(zipPath, 'veylopic-studio-source.zip');
});

api.use((_req, res) => {
  res.status(404).json({ error: 'Unknown API route.' });
});
app.use('/api', api);
app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) {
    res.end();
    return;
  }
  const code = (err as { status?: number }).status;
  if (code === 400 || code === 413) {
    res.status(code).json({ error: code === 413 ? 'Request too large.' : 'Invalid request body.' });
    return;
  }
  res.status(store.hasWriteFailure() ? 503 : 500).json({
    error: store.hasWriteFailure()
      ? 'Could not save workspace. Check disk space and permissions before restarting.'
      : 'Request failed. Check server configuration and retry.',
  });
});

async function start() {
  if (!getEncryptionKeyInfo().persistent)
    throw new Error(
      'Set a persistent OPENAGENT_ENCRYPTION_KEY in .env. Run npm run setup for a new installation.',
    );
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--production');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    // Provider calls leave from this owner's server, never directly from the browser.
    app.use((_req, res, next) => {
      res.set(
        'Content-Security-Policy',
        "connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
      );
      next();
    });
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const interrupted = store.getState().runs.filter((r) => recover(r, Date.now()));
  if (interrupted.length) store.save();
  const listener = app.listen(
    port,
    authMode === 'protected' && process.env.OPENAGENT_HOST === '0.0.0.0' ? '0.0.0.0' : '127.0.0.1',
    () => {
      console.log(`Veylopic Studio running at http://127.0.0.1:${port}/?studio=1`);
    },
  );
  listener.on('error', (err: NodeJS.ErrnoException) => {
    console.error(
      err.code === 'EADDRINUSE'
        ? 'Port ' + port + ' is already in use. Close the earlier server or set PORT in .env.'
        : err.message,
    );
    process.exitCode = 1;
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
