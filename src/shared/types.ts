import { z } from 'zod';

export type ProviderId =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'xai'
  | 'openrouter'
  | 'groq'
  | 'deepseek'
  | 'mistral'
  | 'ollama'
  | 'custom';

export interface ProviderPreset {
  id: ProviderId;
  label: string;
  defaultBaseUrl: string;
  requiresApiKey: boolean;
  supportsModelDiscovery: boolean;
  suggestedModels: string[];
  description: string;
  docsUrl: string;
}

export const PROVIDER_PRESETS: Record<ProviderId, ProviderPreset> = {
  openai: {
    id: 'openai',
    label: 'OpenAI',
    defaultBaseUrl: 'https://api.openai.com/v1',
    requiresApiKey: true,
    supportsModelDiscovery: true,
    suggestedModels: ['gpt-4o', 'gpt-4o-mini', 'o3-mini', 'gpt-4.1'],
    description: 'GPT-4o, GPT-4.1, and reasoning models via the OpenAI API.',
    docsUrl: 'https://platform.openai.com/docs',
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    requiresApiKey: true,
    supportsModelDiscovery: false,
    suggestedModels: ['claude-3-7-sonnet-20250219', 'claude-3-5-sonnet-20241022', 'claude-3-5-haiku-20241022'],
    description: 'Claude models via the Anthropic Messages API.',
    docsUrl: 'https://docs.anthropic.com',
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    requiresApiKey: true,
    supportsModelDiscovery: true,
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    description: 'Gemini models via the Google AI REST API.',
    docsUrl: 'https://ai.google.dev/gemini-api/docs',
  },
  xai: {
    id: 'xai',
    label: 'xAI Grok',
    defaultBaseUrl: 'https://api.x.ai/v1',
    requiresApiKey: true,
    supportsModelDiscovery: true,
    suggestedModels: ['grok-3', 'grok-3-mini', 'grok-2-1212'],
    description: 'Grok models via xAI OpenAI-compatible API.',
    docsUrl: 'https://docs.x.ai',
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    requiresApiKey: true,
    supportsModelDiscovery: true,
    suggestedModels: ['openai/gpt-4o-mini', 'anthropic/claude-3.5-sonnet', 'google/gemini-2.5-flash', 'meta-llama/llama-3.3-70b-instruct'],
    description: 'Unified gateway to hundreds of hosted open & commercial models.',
    docsUrl: 'https://openrouter.ai/docs',
  },
  groq: {
    id: 'groq',
    label: 'Groq',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    requiresApiKey: true,
    supportsModelDiscovery: true,
    suggestedModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'],
    description: 'Ultra-low latency inference for open-weight models.',
    docsUrl: 'https://console.groq.com/docs',
  },
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    requiresApiKey: true,
    supportsModelDiscovery: true,
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    description: 'DeepSeek V3 and R1 models via OpenAI-compatible API.',
    docsUrl: 'https://api-docs.deepseek.com',
  },
  mistral: {
    id: 'mistral',
    label: 'Mistral',
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    requiresApiKey: true,
    supportsModelDiscovery: true,
    suggestedModels: ['mistral-large-latest', 'mistral-small-latest', 'codestral-latest'],
    description: 'Mistral and Codestral models.',
    docsUrl: 'https://docs.mistral.ai',
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama (Local)',
    defaultBaseUrl: 'http://localhost:11434',
    requiresApiKey: false,
    supportsModelDiscovery: true,
    suggestedModels: ['llama3.2', 'qwen2.5-coder', 'mistral', 'deepseek-r1:8b'],
    description: 'Self-hosted local models running on your machine or LAN.',
    docsUrl: 'https://ollama.com',
  },
  custom: {
    id: 'custom',
    label: 'Custom OpenAI-Compatible',
    defaultBaseUrl: '',
    requiresApiKey: false,
    supportsModelDiscovery: true,
    suggestedModels: [],
    description: 'Any vLLM, LM Studio, LiteLLM, or OpenAI-compatible endpoint.',
    docsUrl: 'https://platform.openai.com/docs/api-reference',
  },
};

export interface Workspace {
  id: string;
  name: string;
  description: string;
  createdAt: string;
}

export interface ProviderConnectionPublic {
  id: string;
  workspaceId: string;
  name: string;
  providerId: ProviderId;
  baseUrl: string;
  defaultModel: string;
  hasApiKey: boolean;
  maskedApiKey: string;
  storageMode: 'encrypted' | 'session';
  status: 'untested' | 'connected' | 'error';
  lastTestedAt: string | null;
  lastError: string | null;
  discoveredModels: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AgentInstructionsSections {
  role: string;
  goal: string;
  behaviour: string;
  responseStyle: string;
  rules: string;
  limitations: string;
  toolUseInstructions: string;
}

export interface AgentSafetyConfig {
  requireApprovalForHttp: boolean;
  requireApprovalForWebhooks: boolean;
  allowShellExecution: false;
  allowedDomains: string[];
  maxToolCallsPerRun: number;
}

export interface AgentMemoryConfig {
  conversationMemory: boolean;
  sessionMemory: boolean;
  persistentMemory: boolean;
  maxContextMessages: number;
}

export interface Agent {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  avatarColor: string;
  avatarInitials: string;
  status: 'active' | 'disabled' | 'archived';
  version: number;
  externalEndpoint: string | null;
  systemInstructions: string;
  instructionSections: AgentInstructionsSections;
  providerConnectionId: string | null;
  modelName: string;
  temperature: number;
  maxOutputTokens: number;
  maxSteps: number;
  timeoutSeconds: number;
  enabledToolIds: string[];
  enabledPluginIds?: string[];
  iconKey?: string;
  knowledgeDocumentIds: string[];
  memoryConfig: AgentMemoryConfig;
  safetyConfig: AgentSafetyConfig;
  templateId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ToolCategory = 'builtin' | 'mcp' | 'openapi' | 'webhook' | 'custom';

export interface ToolParameterProperty {
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  description: string;
  enum?: string[];
  default?: unknown;
}

export interface ToolDefinition {
  id: string;
  workspaceId: string;
  name: string;
  displayName: string;
  description: string;
  category: ToolCategory;
  enabled: boolean;
  requiresApproval: boolean;
  inputSchema: {
    type: 'object';
    properties: Record<string, ToolParameterProperty>;
    required?: string[];
  };
  outputDescription: string;
  config: Record<string, unknown>;
  sourceId?: string;
  executionCount: number;
  lastTestedAt: string | null;
  lastTestStatus: 'untested' | 'passed' | 'failed';
  createdAt: string;
}

export interface McpServer {
  id: string;
  workspaceId: string;
  name: string;
  transport: 'streamable_http';
  url: string;
  authHeaderName: string;
  hasAuthToken: boolean;
  maskedAuthToken: string;
  status: 'untested' | 'connected' | 'error';
  discoveredTools: Array<{
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
    enabled: boolean;
  }>;
  lastCheckedAt: string | null;
  lastError: string | null;
  createdAt: string;
}

export interface OpenApiSource {
  id: string;
  workspaceId: string;
  name: string;
  baseUrl: string;
  specVersion: string;
  operations: Array<{
    operationId: string;
    method: string;
    path: string;
    summary: string;
    parameters: Array<{ name: string; in: string; required: boolean; description: string }>;
    enabled: boolean;
  }>;
  createdAt: string;
}

export interface KnowledgeDocument {
  id: string;
  workspaceId: string;
  title: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  status: 'indexed' | 'error';
  chunkCount: number;
  chunks: Array<{
    id: string;
    index: number;
    content: string;
    tokenEstimate: number;
  }>;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryEntry {
  id: string;
  workspaceId: string;
  agentId: string;
  scope: 'session' | 'persistent';
  key: string;
  value: string;
  createdAt: string;
  updatedAt: string;
}

export type RunStatus =
  | 'idle'
  | 'queued'
  | 'running'
  | 'waiting_approval'
  | 'executing_tool'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface RunEvent {
  id: string;
  timestamp: string;
  type:
    | 'status'
    | 'model_start'
    | 'model_delta'
    | 'model_done'
    | 'tool_call'
    | 'tool_approval_required'
    | 'tool_result'
    | 'knowledge_retrieved'
    | 'error'
    | 'done';
  message: string;
  data?: Record<string, unknown>;
}

export interface ToolInvocationRecord {
  id: string;
  toolId: string;
  toolName: string;
  input: Record<string, unknown>;
  output?: unknown;
  error?: string;
  status: 'pending' | 'waiting_approval' | 'running' | 'completed' | 'failed' | 'denied';
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
}

export interface AgentRun {
  id: string;
  workspaceId: string;
  agentId: string;
  agentName: string;
  agentVersion: number;
  providerConnectionId: string | null;
  providerLabel: string;
  modelName: string;
  status: RunStatus;
  input: string;
  output: string;
  error: string | null;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  usage: {
    promptTokens: number | null;
    completionTokens: number | null;
    totalTokens: number | null;
  } | null;
  toolInvocations: ToolInvocationRecord[];
  events: RunEvent[];
  source: 'playground' | 'workflow' | 'test_suite' | 'retry';
}

export type WorkflowNodeType =
  | 'start'
  | 'user_input'
  | 'agent'
  | 'model'
  | 'tool'
  | 'condition'
  | 'output'
  | 'end';

export interface WorkflowNodeData {
  label: string;
  nodeType: WorkflowNodeType;
  description?: string;
  agentId?: string;
  providerConnectionId?: string;
  modelName?: string;
  prompt?: string;
  toolId?: string;
  toolInputJson?: string;
  conditionExpression?: string;
  sampleInput?: string;
  executionStatus?: 'idle' | 'running' | 'completed' | 'failed' | 'skipped';
  lastOutput?: string;
  durationMs?: number;
  lastError?: string;
}

export interface WorkflowDefinition {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  nodes: Array<{
    id: string;
    type: string;
    position: { x: number; y: number };
    data: WorkflowNodeData;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    sourceHandle?: string | null;
    targetHandle?: string | null;
    label?: string;
  }>;
  lastRunAt: string | null;
  lastRunStatus: 'untested' | 'completed' | 'failed';
  createdAt: string;
  updatedAt: string;
}

export interface TestCase {
  id: string;
  workspaceId: string;
  agentId: string;
  name: string;
  prompt: string;
  assertionType: 'contains' | 'not_contains' | 'regex' | 'tool_called' | 'non_empty';
  expectedValue: string;
  lastStatus: 'untested' | 'passed' | 'failed';
  lastOutput: string | null;
  lastError: string | null;
  lastDurationMs: number | null;
  lastRunAt: string | null;
  createdAt: string;
}

export interface DiagnosticResult {
  id: string;
  name: string;
  category: string;
  status: 'not_configured' | 'not_tested' | 'running' | 'passed' | 'failed' | 'warning';
  message: string;
  details?: string;
  suggestedFix?: string;
  durationMs: number | null;
  testedAt: string;
}

export interface DashboardSummary {
  totalAgents: number;
  activeAgents: number;
  totalRuns: number;
  successfulRuns: number;
  failedRuns: number;
  configuredProviders: number;
  connectedProviders: number;
  enabledTools: number;
  knowledgeDocs: number;
  workflowsCount: number;
  recentRuns: AgentRun[];
  recentAgents: Agent[];
  runsByDay: Array<{ date: string; completed: number; failed: number; other: number }>;
  setupProgress: {
    hasProvider: boolean;
    hasAgent: boolean;
    hasInstructions: boolean;
    hasTools: boolean;
    hasRun: boolean;
  };
}

export interface ExportAgentPackage {
  schemaVersion: '1.0';
  kind: 'openagent.agent';
  exportedAt: string;
  secretsIncluded: false;
  note: string;
  agent: {
    name: string;
    description: string;
    avatarColor: string;
    avatarInitials: string;
    systemInstructions: string;
    instructionSections: AgentInstructionsSections;
    modelName: string;
    temperature: number;
    maxOutputTokens: number;
    maxSteps: number;
    timeoutSeconds: number;
    enabledToolIds: string[];
    memoryConfig: AgentMemoryConfig;
    safetyConfig: AgentSafetyConfig;
  };
}

export interface ExportWorkflowPackage {
  schemaVersion: '1.0';
  kind: 'openagent.workflow';
  exportedAt: string;
  secretsIncluded: false;
  workflow: {
    name: string;
    description: string;
    nodes: WorkflowDefinition['nodes'];
    edges: WorkflowDefinition['edges'];
  };
}

export const agentCreateSchema = z.object({
  name: z.string().trim().min(1, 'Agent name is required').max(100),
  description: z.string().trim().max(500).default(''),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#2563EB'),
  avatarInitials: z.string().trim().min(1).max(3).optional(),
  status: z.enum(['active', 'disabled', 'archived']).default('active'),
  externalEndpoint: z.string().url().nullable().optional(),
  systemInstructions: z.string().max(32000).default(''),
  instructionSections: z
    .object({
      role: z.string().default(''),
      goal: z.string().default(''),
      behaviour: z.string().default(''),
      responseStyle: z.string().default(''),
      rules: z.string().default(''),
      limitations: z.string().default(''),
      toolUseInstructions: z.string().default(''),
    })
    .optional(),
  providerConnectionId: z.string().nullable().default(null),
  modelName: z.string().trim().max(150).default(''),
  temperature: z.number().min(0).max(2).default(0.4),
  maxOutputTokens: z.number().int().min(64).max(32768).default(2048),
  maxSteps: z.number().int().min(1).max(25).default(6),
  timeoutSeconds: z.number().int().min(5).max(300).default(60),
  enabledToolIds: z.array(z.string()).default([]),
  enabledPluginIds: z.array(z.string()).optional(),
  iconKey: z.string().max(40).optional(),
  knowledgeDocumentIds: z.array(z.string()).default([]),
  memoryConfig: z
    .object({
      conversationMemory: z.boolean().default(true),
      sessionMemory: z.boolean().default(true),
      persistentMemory: z.boolean().default(false),
      maxContextMessages: z.number().int().min(2).max(100).default(20),
    })
    .optional(),
  safetyConfig: z
    .object({
      requireApprovalForHttp: z.boolean().default(true),
      requireApprovalForWebhooks: z.boolean().default(true),
      allowShellExecution: z.literal(false).default(false),
      allowedDomains: z.array(z.string()).default([]),
      maxToolCallsPerRun: z.number().int().min(1).max(30).default(8),
    })
    .optional(),
  templateId: z.string().nullable().optional(),
});

export const providerCreateSchema = z.object({
  name: z.string().trim().min(1, 'Connection name is required').max(80),
  providerId: z.enum([
    'openai',
    'anthropic',
    'gemini',
    'xai',
    'openrouter',
    'groq',
    'deepseek',
    'mistral',
    'ollama',
    'custom',
  ]),
  apiKey: z.string().max(500).optional().default(''),
  baseUrl: z.string().trim().max(500).optional().default(''),
  defaultModel: z.string().trim().max(150).optional().default(''),
  storageMode: z.enum(['encrypted', 'session']).default('encrypted'),
});

export const agentExportPackageSchema = z.object({
  schemaVersion: z.literal('1.0'),
  kind: z.literal('openagent.agent'),
  exportedAt: z.string(),
  secretsIncluded: z.literal(false),
  note: z.string().optional(),
  agent: z.object({
    name: z.string().min(1).max(100),
    description: z.string().max(500).default(''),
    avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#2563EB'),
    avatarInitials: z.string().min(1).max(3).default('OA'),
    systemInstructions: z.string().max(32000).default(''),
    instructionSections: z.object({
      role: z.string().default(''),
      goal: z.string().default(''),
      behaviour: z.string().default(''),
      responseStyle: z.string().default(''),
      rules: z.string().default(''),
      limitations: z.string().default(''),
      toolUseInstructions: z.string().default(''),
    }),
    modelName: z.string().max(150).default(''),
    temperature: z.number().min(0).max(2).default(0.4),
    maxOutputTokens: z.number().int().min(64).max(32768).default(2048),
    maxSteps: z.number().int().min(1).max(25).default(6),
    timeoutSeconds: z.number().int().min(5).max(300).default(60),
    enabledToolIds: z.array(z.string()).default([]),
    memoryConfig: z.object({
      conversationMemory: z.boolean().default(true),
      sessionMemory: z.boolean().default(true),
      persistentMemory: z.boolean().default(false),
      maxContextMessages: z.number().int().min(2).max(100).default(20),
    }),
    safetyConfig: z.object({
      requireApprovalForHttp: z.boolean().default(true),
      requireApprovalForWebhooks: z.boolean().default(true),
      allowShellExecution: z.literal(false).default(false),
      allowedDomains: z.array(z.string()).default([]),
      maxToolCallsPerRun: z.number().int().min(1).max(30).default(8),
    }),
  }),
});

export function buildExportAgentPackage(agent: Agent): ExportAgentPackage {
  return {
    schemaVersion: '1.0',
    kind: 'openagent.agent',
    exportedAt: new Date().toISOString(),
    secretsIncluded: false,
    note: 'No API keys or credentials are included. Reconnect a model provider after importing.',
    agent: {
      name: agent.name,
      description: agent.description,
      avatarColor: agent.avatarColor,
      avatarInitials: agent.avatarInitials,
      systemInstructions: agent.systemInstructions,
      instructionSections: { ...agent.instructionSections },
      modelName: agent.modelName,
      temperature: agent.temperature,
      maxOutputTokens: agent.maxOutputTokens,
      maxSteps: agent.maxSteps,
      timeoutSeconds: agent.timeoutSeconds,
      enabledToolIds: [...agent.enabledToolIds],
      memoryConfig: { ...agent.memoryConfig },
      safetyConfig: { ...agent.safetyConfig, allowShellExecution: false },
    },
  };
}

export function composeSystemInstructions(sections: AgentInstructionsSections): string {
  const parts: string[] = [];
  if (sections.role.trim()) parts.push(`Role:\n${sections.role.trim()}`);
  if (sections.goal.trim()) parts.push(`Goal:\n${sections.goal.trim()}`);
  if (sections.behaviour.trim()) parts.push(`Behaviour:\n${sections.behaviour.trim()}`);
  if (sections.responseStyle.trim()) parts.push(`Response Style:\n${sections.responseStyle.trim()}`);
  if (sections.rules.trim()) parts.push(`Rules:\n${sections.rules.trim()}`);
  if (sections.limitations.trim()) parts.push(`Limitations:\n${sections.limitations.trim()}`);
  if (sections.toolUseInstructions.trim()) parts.push(`Tool Usage:\n${sections.toolUseInstructions.trim()}`);
  return parts.join('\n\n');
}

export function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'OA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
