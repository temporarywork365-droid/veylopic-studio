import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getBuiltinTools } from './tools';
import { getStarterPlugins } from './plugins';
import type { PluginDefinition } from '../src/shared/plugins';
import type {
  Agent,
  AgentRun,
  KnowledgeDocument,
  McpServer,
  MemoryEntry,
  OpenApiSource,
  ProviderConnectionPublic,
  ProviderId,
  TestCase,
  ToolDefinition,
  WorkflowDefinition,
  Workspace,
} from '../src/shared/types';

export interface StoredProviderConnection extends ProviderConnectionPublic {
  encryptedApiKey: string;
}

export interface StudioDatabase {
  schemaVersion: 1;
  workspaces: Workspace[];
  providers: StoredProviderConnection[];
  agents: Agent[];
  tools: ToolDefinition[];
  plugins: PluginDefinition[];
  mcpServers: McpServer[];
  openApiSources: OpenApiSource[];
  knowledgeDocs: KnowledgeDocument[];
  memories: MemoryEntry[];
  runs: AgentRun[];
  workflows: WorkflowDefinition[];
  testCases: TestCase[];
  auditLogs: Array<{
    id: string;
    workspaceId: string;
    action: string;
    detail: string;
    timestamp: string;
  }>;
}

// Keep session-only secrets strictly in server memory (never written to disk)
const sessionSecrets = new Map<string, string>();
const sessionMcpTokens = new Map<string, string>();
const sessionPluginSecrets = new Map<string, string>();

export function setSessionSecret(providerId: string, apiKey: string): void {
  if (apiKey) sessionSecrets.set(providerId, apiKey);
  else sessionSecrets.delete(providerId);
}

export function getSessionSecret(providerId: string): string | undefined {
  return sessionSecrets.get(providerId);
}

export function setSessionMcpToken(serverId: string, token: string): void {
  if (token) sessionMcpTokens.set(serverId, token);
  else sessionMcpTokens.delete(serverId);
}

export function getSessionMcpToken(serverId: string): string | undefined {
  return sessionMcpTokens.get(serverId);
}

export function setSessionPluginSecret(pluginId: string, secret: string): void {
  if (secret) sessionPluginSecrets.set(pluginId, secret);
  else sessionPluginSecrets.delete(pluginId);
}

export function getSessionPluginSecret(pluginId: string): string | undefined {
  return sessionPluginSecrets.get(pluginId);
}

const DEFAULT_WORKSPACE_ID = 'ws_default';

function createInitialDb(): StudioDatabase {
  const now = new Date().toISOString();
  const sampleWorkflow: WorkflowDefinition = {
    id: 'wf_starter_analysis',
    workspaceId: DEFAULT_WORKSPACE_ID,
    name: 'Text Metrics & Timestamp Pipeline',
    description:
      'Starter deterministic workflow using real built-in tools (no API key required). Runs text analysis, checks length, and appends a UTC timestamp.',
    nodes: [
      {
        id: 'node_start',
        type: 'studioNode',
        position: { x: 40, y: 140 },
        data: { label: 'Start', nodeType: 'start', description: 'Workflow entry point' },
      },
      {
        id: 'node_input',
        type: 'studioNode',
        position: { x: 240, y: 140 },
        data: {
          label: 'User Input',
          nodeType: 'user_input',
          sampleInput:
            'Veylopic Studio lets you build, inspect, and self-host AI agents with your own models and tools.',
          description: 'Input text payload',
        },
      },
      {
        id: 'node_tool',
        type: 'studioNode',
        position: { x: 460, y: 60 },
        data: {
          label: 'Text Stats Tool',
          nodeType: 'tool',
          toolId: 'tool_text_processor',
          toolInputJson: JSON.stringify({ operation: 'stats', text: '{{input}}' }),
          description: 'Computes real word and token metrics',
        },
      },
      {
        id: 'node_cond',
        type: 'studioNode',
        position: { x: 700, y: 140 },
        data: {
          label: 'Has Content?',
          nodeType: 'condition',
          conditionExpression: 'length > 10',
          description: 'Branches on input length > 10 chars',
        },
      },
      {
        id: 'node_output',
        type: 'studioNode',
        position: { x: 940, y: 140 },
        data: { label: 'Output', nodeType: 'output', description: 'Captures final workflow output' },
      },
      {
        id: 'node_end',
        type: 'studioNode',
        position: { x: 1140, y: 140 },
        data: { label: 'End', nodeType: 'end', description: 'Completes execution' },
      },
    ],
    edges: [
      { id: 'e1', source: 'node_start', target: 'node_input' },
      { id: 'e2', source: 'node_input', target: 'node_tool' },
      { id: 'e3', source: 'node_tool', target: 'node_cond' },
      { id: 'e4', source: 'node_cond', target: 'node_output', label: 'pass' },
      { id: 'e5', source: 'node_output', target: 'node_end' },
    ],
    lastRunAt: null,
    lastRunStatus: 'untested',
    createdAt: now,
    updatedAt: now,
  };

  return {
    schemaVersion: 1,
    workspaces: [
      {
        id: DEFAULT_WORKSPACE_ID,
        name: 'Default Workspace',
        description: 'Primary self-hosted workspace for local agents, tools, and workflows.',
        createdAt: now,
      },
    ],
    providers: [],
    agents: [],
    tools: getBuiltinTools(DEFAULT_WORKSPACE_ID),
    plugins: getStarterPlugins(DEFAULT_WORKSPACE_ID),
    mcpServers: [],
    openApiSources: [],
    knowledgeDocs: [],
    memories: [],
    runs: [],
    workflows: [sampleWorkflow],
    testCases: [],
    auditLogs: [],
  };
}

class StudioStore {
  private dataDir: string;
  private filePath: string;
  private db: StudioDatabase;
  private writeFailed = false;
  hasWriteFailure() {
    return this.writeFailed;
  }

  constructor() {
    this.dataDir = path.resolve(process.env.OPENAGENT_DATA_DIR || './data');
    this.filePath = path.join(this.dataDir, 'openagent.db.json');
    this.db = this.load();
  }

  getFilePath(): string {
    return this.filePath;
  }

  getDataDir(): string {
    return this.dataDir;
  }

  private load(): StudioDatabase {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as StudioDatabase;
        if (
          parsed &&
          parsed.schemaVersion === 1 &&
          Array.isArray(parsed.workspaces) &&
          parsed.workspaces.length
        ) {
          // Ensure built-in tools & starter plugins exist for every workspace
          parsed.tools ??= [];
          parsed.plugins ??= [];
          const existingIds = new Set(parsed.tools.map((t) => `${t.workspaceId}:${t.id}`));
          const existingPluginIds = new Set(parsed.plugins.map((p) => `${p.workspaceId}:${p.id}`));
          for (const ws of parsed.workspaces) {
            for (const bt of getBuiltinTools(ws.id)) {
              if (!existingIds.has(`${ws.id}:${bt.id}`)) {
                parsed.tools.push(bt);
              }
            }
            for (const sp of getStarterPlugins(ws.id)) {
              if (!existingPluginIds.has(`${ws.id}:${sp.id}`)) {
                parsed.plugins.push(sp);
              }
            }
          }
          // Ensure array defaults
          parsed.providers ??= [];
          parsed.agents ??= [];
          parsed.mcpServers ??= [];
          parsed.openApiSources ??= [];
          parsed.knowledgeDocs ??= [];
          parsed.memories = (parsed.memories ?? []).filter((m) => m.scope !== 'session');
          parsed.runs ??= [];
          parsed.workflows ??= [];
          parsed.testCases ??= [];
          parsed.auditLogs ??= [];
          for (const [key, value] of Object.entries(createInitialDb())) {
            if (Array.isArray(value) && !Array.isArray(parsed[key as keyof StudioDatabase]))
              throw new Error('Invalid workspace collection');
          }
          return parsed;
        }
        throw new Error('Unknown workspace format');
      }
    } catch (cause) {
      throw new Error(
        'Cannot load the existing workspace. Preserve the data directory and restore a valid backup before restarting.',
        { cause },
      );
    }
    const fresh = createInitialDb();
    this.persist(fresh);
    return fresh;
  }

  private persist(target: StudioDatabase = this.db): void {
    if (this.writeFailed) throw new Error('Storage unavailable until restart');
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(
        tmpPath,
        JSON.stringify({ ...target, memories: target.memories.filter((m) => m.scope === 'persistent') }),
        { encoding: 'utf8', mode: 0o600, flush: true },
      );
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      this.writeFailed = true;
      throw new Error(
        'Workspace save failed. Check available disk space and file permissions, then restart.',
        { cause: err },
      );
    }
  }

  save(): void {
    this.persist(this.db);
  }

  getState(): StudioDatabase {
    return this.db;
  }

  logAudit(workspaceId: string, action: string, detail: string): void {
    this.db.auditLogs.unshift({
      id: `aud_${crypto.randomUUID().slice(0, 8)}`,
      workspaceId,
      action,
      detail,
      timestamp: new Date().toISOString(),
    });
    if (this.db.auditLogs.length > 200) {
      this.db.auditLogs = this.db.auditLogs.slice(0, 200);
    }
    this.save();
  }

  toPublicProvider(p: StoredProviderConnection): ProviderConnectionPublic {
    const { encryptedApiKey: _omit, ...pub } = p;
    void _omit;
    return {
      ...pub,
      hasApiKey: p.storageMode === 'session' ? Boolean(getSessionSecret(p.id)) : Boolean(p.encryptedApiKey),
    };
  }

  ensureWorkspace(workspaceId?: string): Workspace {
    const found = this.db.workspaces.find((w) => w.id === workspaceId);
    return found ?? this.db.workspaces[0];
  }

  createWorkspace(name: string, description = ''): Workspace {
    const ws: Workspace = {
      id: `ws_${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      description: description.trim(),
      createdAt: new Date().toISOString(),
    };
    this.db.workspaces.push(ws);
    for (const bt of getBuiltinTools(ws.id)) {
      this.db.tools.push(bt);
    }
    for (const sp of getStarterPlugins(ws.id)) {
      this.db.plugins.push(sp);
    }
    this.logAudit(ws.id, 'workspace.created', `Created workspace "${ws.name}"`);
    return ws;
  }

  getProviderPresetModel(providerId: ProviderId): string {
    const defaults: Record<ProviderId, string> = {
      openai: 'gpt-4o-mini',
      anthropic: 'claude-3-5-sonnet-20241022',
      gemini: 'gemini-2.5-flash',
      xai: 'grok-3-mini',
      openrouter: 'openai/gpt-4o-mini',
      groq: 'llama-3.3-70b-versatile',
      deepseek: 'deepseek-chat',
      mistral: 'mistral-small-latest',
      ollama: 'llama3.2',
      custom: '',
    };
    return defaults[providerId];
  }
}

export const store = new StudioStore();
