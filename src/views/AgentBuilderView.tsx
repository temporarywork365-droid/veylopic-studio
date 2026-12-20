import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Brain,
  Check,
  Cpu,
  Download,
  FileText,
  GitBranch,
  Play,
  Puzzle,
  Save,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { ProviderIcon } from '../components/ProviderIcons';
import { apiFetch } from '../lib/api';
import type { PluginDefinition } from '../shared/plugins';
import {
  composeSystemInstructions,
  PROVIDER_PRESETS,
  type Agent,
  type KnowledgeDocument,
  type ProviderConnectionPublic,
  type ToolDefinition,
} from '../shared/types';
import {
  Button,
  EmptyState,
  FieldLabel,
  Input,
  Select,
  StatusLabel,
  Textarea,
} from '../components/ui/Primitives';

interface AgentBuilderViewProps {
  agents: Agent[];
  selectedAgentId: string | null;
  providers: ProviderConnectionPublic[];
  tools: ToolDefinition[];
  plugins: PluginDefinition[];
  knowledgeDocs: KnowledgeDocument[];
  onSelectAgent: (id: string) => void;
  onRefresh: () => Promise<void>;
  onOpenPlayground: (agentId: string) => void;
  onOpenCreateAgent: () => void;
  onNavigate: (view: string) => void;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', msg: string) => void;
}

type BuilderSection =
  | 'overview'
  | 'identity'
  | 'instructions'
  | 'model'
  | 'tools'
  | 'plugins'
  | 'knowledge'
  | 'memory'
  | 'workflow'
  | 'permissions'
  | 'test';

const SECTIONS: Array<{ id: BuilderSection; label: string; icon: React.ReactNode; tone: string }> = [
  { id: 'overview', label: 'Overview', icon: <Bot className="w-4 h-4" />, tone: 'text-[#3767F5]' },
  { id: 'identity', label: 'Identity', icon: <Sparkles className="w-4 h-4" />, tone: 'text-[#9B8AFB]' },
  {
    id: 'instructions',
    label: 'Instructions',
    icon: <FileText className="w-4 h-4" />,
    tone: 'text-indigo-500',
  },
  { id: 'model', label: 'Model', icon: <Cpu className="w-4 h-4" />, tone: 'text-cyan-600' },
  { id: 'tools', label: 'Tools', icon: <Wrench className="w-4 h-4" />, tone: 'text-amber-600' },
  { id: 'plugins', label: 'Plugins', icon: <Puzzle className="w-4 h-4" />, tone: 'text-violet-600' },
  { id: 'knowledge', label: 'Knowledge', icon: <BookOpen className="w-4 h-4" />, tone: 'text-emerald-600' },
  { id: 'memory', label: 'Memory', icon: <Brain className="w-4 h-4" />, tone: 'text-pink-600' },
  { id: 'workflow', label: 'Workflow', icon: <GitBranch className="w-4 h-4" />, tone: 'text-sky-600' },
  {
    id: 'permissions',
    label: 'Permissions',
    icon: <ShieldCheck className="w-4 h-4" />,
    tone: 'text-teal-600',
  },
  { id: 'test', label: 'Test & Run', icon: <Play className="w-4 h-4" />, tone: 'text-blue-600' },
];

const AVATAR_SWATCHES = [
  '#3767F5',
  '#39C9E8',
  '#9B8AFB',
  '#16A34A',
  '#4F46E5',
  '#0EA5E9',
  '#D97706',
  '#E11D48',
];

export const AgentBuilderView: React.FC<AgentBuilderViewProps> = ({
  agents,
  selectedAgentId,
  providers,
  tools,
  plugins,
  knowledgeDocs,
  onSelectAgent,
  onRefresh,
  onOpenPlayground,
  onOpenCreateAgent,
  onNavigate,
  onToast,
}) => {
  const activeAgent = agents.find((a) => a.id === selectedAgentId) ?? agents[0] ?? null;
  const [section, setSection] = useState<BuilderSection>('instructions');
  const [draft, setDraft] = useState<Agent | null>(
    activeAgent ? JSON.parse(JSON.stringify(activeAgent)) : null,
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingConn, setTestingConn] = useState(false);

  useEffect(() => {
    if (activeAgent) {
      setDraft(JSON.parse(JSON.stringify(activeAgent)));
      setDirty(false);
    } else {
      setDraft(null);
    }
  }, [activeAgent?.id, activeAgent?.version]);

  if (!draft) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Agent builder
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Configure identity, instructions, models, tools, plugins, knowledge, memory, and permissions.
          </p>
        </div>
        <EmptyState
          icon={<Bot className="w-5 h-5" />}
          title="Select or create an agent to edit"
          description="You don't have any agents yet. Create your first agent to open the full 3-column studio editor."
          action={
            <Button variant="primary" onClick={onOpenCreateAgent}>
              Create agent
            </Button>
          }
        />
      </div>
    );
  }

  const update = (patch: Partial<Agent>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
    setDirty(true);
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ agent: Agent }>(`/agents/${draft.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: draft.name,
          description: draft.description,
          avatarColor: draft.avatarColor,
          status: draft.status,
          systemInstructions: draft.systemInstructions,
          instructionSections: draft.instructionSections,
          providerConnectionId: draft.providerConnectionId,
          modelName: draft.modelName,
          temperature: draft.temperature,
          maxOutputTokens: draft.maxOutputTokens,
          maxSteps: draft.maxSteps,
          timeoutSeconds: draft.timeoutSeconds,
          enabledToolIds: draft.enabledToolIds,
          enabledPluginIds: draft.enabledPluginIds ?? [],
          knowledgeDocumentIds: draft.knowledgeDocumentIds,
          memoryConfig: draft.memoryConfig,
          safetyConfig: { ...draft.safetyConfig, allowShellExecution: false },
        }),
      });
      await onRefresh();
      setDraft(res.agent);
      setDirty(false);
      onToast('success', `Saved "${res.agent.name}" (v${res.agent.version}).`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestProvider = async () => {
    if (!draft.providerConnectionId) {
      onToast('warning', 'Select a model provider first.');
      return;
    }
    setTestingConn(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        `/providers/${draft.providerConnectionId}/test`,
        {
          method: 'POST',
        },
      );
      await onRefresh();
      onToast(res.ok ? 'success' : 'error', res.message);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setTestingConn(false);
    }
  };

  const handleExport = async () => {
    const pkg = await apiFetch<Record<string, unknown>>(`/agents/${draft.id}/export`);
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draft.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.openagent.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('success', 'Exported agent package (no API keys included).');
  };

  const selectedProvider = providers.find((p) => p.id === draft.providerConnectionId);
  const presetModels = selectedProvider
    ? Array.from(
        new Set([
          ...selectedProvider.discoveredModels,
          ...PROVIDER_PRESETS[selectedProvider.providerId].suggestedModels,
        ]),
      )
    : [];

  const enabledPluginIds = draft.enabledPluginIds ?? [];
  const installedPlugins = plugins.filter((p) => p.installed);

  const initials =
    draft.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') ||
    draft.avatarInitials ||
    'AG';

  return (
    <div data-unsaved={dirty} className="space-y-5">
      {/* Studio IDE Header */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-semibold text-white shrink-0 shadow-xs"
            style={{ backgroundColor: draft.avatarColor }}
          >
            {initials}
          </div>
          <div className="flex items-center gap-3 min-w-0 flex-wrap sm:flex-nowrap">
            <Select
              aria-label="Choose agent to edit"
              value={draft.id}
              onChange={(e) => onSelectAgent(e.target.value)}
              className="w-auto min-w-0 max-w-full sm:min-w-[165px] sm:max-w-[245px] py-1.5 font-semibold"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
              <span>v{draft.version}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  dirty
                    ? 'text-amber-600 dark:text-amber-400 font-medium'
                    : 'text-emerald-600 dark:text-emerald-400'
                }
              >
                {dirty ? 'Unsaved changes' : 'All saved'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <Button
            variant="secondary"
            size="sm"
            disabled={dirty}
            title={dirty ? 'Save changes before exporting' : 'Export agent'}
            onClick={() => void handleExport().catch(() => onToast('error', 'Export failed.'))}
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </Button>
          <Button variant="secondary" size="sm" onClick={() => onOpenPlayground(draft.id)}>
            <Play className="w-3.5 h-3.5" />
            Playground
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={saving}
            disabled={!dirty}
            onClick={() => void handleSave()}
          >
            <Save className="w-3.5 h-3.5" />
            {dirty ? 'Save changes' : 'Saved'}
          </Button>
        </div>
      </div>

      {/* 3-Column IDE Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Section Navigation */}
        <nav
          aria-label="Agent builder sections"
          className="lg:col-span-3 xl:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 p-2 flex lg:flex-col gap-1 overflow-x-auto lg:sticky lg:top-20 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]"
        >
          {SECTIONS.map((s) => {
            const active = section === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSection(s.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#EEF5FF] dark:bg-blue-950/60 text-[#3767F5] dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-[#F8FAFF] dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className={active ? 'text-[#3767F5] dark:text-blue-300' : s.tone}>{s.icon}</span>
                <span>{s.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Center: Active Editor Surface */}
        <div className="lg:col-span-9 xl:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 p-6 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] min-h-[460px]">
          {section === 'overview' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Agent overview</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Configuration snapshot and runtime status.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="b-name" label="Agent name" />
                  <Input id="b-name" value={draft.name} onChange={(e) => update({ name: e.target.value })} />
                </div>
                <div>
                  <FieldLabel htmlFor="b-status" label="Status" />
                  <Select
                    id="b-status"
                    value={draft.status}
                    onChange={(e) => update({ status: e.target.value as Agent['status'] })}
                  >
                    <option value="active">Active</option>
                    <option value="disabled">Disabled</option>
                    <option value="archived">Archived</option>
                  </Select>
                </div>
              </div>
              <div>
                <FieldLabel htmlFor="b-desc" label="Description" />
                <Textarea
                  id="b-desc"
                  rows={3}
                  value={draft.description}
                  onChange={(e) => update({ description: e.target.value })}
                />
              </div>
              <div className="pt-4 border-t border-[#EEF2F8] dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Version</div>
                  <div className="mt-1 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    v{draft.version}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Tools</div>
                  <div className="mt-1 tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {draft.enabledToolIds.length}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Plugins</div>
                  <div className="mt-1 tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {enabledPluginIds.length}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Knowledge</div>
                  <div className="mt-1 tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {draft.knowledgeDocumentIds.length}
                  </div>
                </div>
              </div>
            </div>
          )}

          {section === 'identity' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Agent identity</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Customize how this agent appears across workspaces, cards, and chat conversations.
                </p>
              </div>
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#F8FAFF] dark:bg-slate-800/40 border border-[#E8EDF5] dark:border-slate-800">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center text-lg font-semibold text-white shrink-0 shadow-sm"
                  style={{ backgroundColor: draft.avatarColor }}
                >
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                    {draft.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                    {draft.description || 'Add a concise role description below.'}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="id-name" label="Display name" />
                  <Input id="id-name" value={draft.name} onChange={(e) => update({ name: e.target.value })} />
                </div>
                <div>
                  <FieldLabel htmlFor="id-status" label="Availability" />
                  <Select
                    id="id-status"
                    value={draft.status}
                    onChange={(e) => update({ status: e.target.value as Agent['status'] })}
                  >
                    <option value="active">Active</option>
                    <option value="disabled">Disabled</option>
                    <option value="archived">Archived</option>
                  </Select>
                </div>
              </div>
              <div>
                <FieldLabel label="Agent accent color" hint="Distinct from your model provider icon." />
                <div className="flex items-center gap-2.5 flex-wrap pt-1">
                  {AVATAR_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => update({ avatarColor: c })}
                      aria-label={`Choose accent color ${c}`}
                      className={`w-8 h-8 rounded-xl cursor-pointer transition-all ${
                        draft.avatarColor === c
                          ? 'ring-2 ring-offset-2 ring-[#3767F5] scale-110'
                          : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <FieldLabel htmlFor="id-desc" label="Purpose summary" />
                <Textarea
                  id="id-desc"
                  rows={3}
                  value={draft.description}
                  onChange={(e) => update({ description: e.target.value })}
                  placeholder="Describe what tasks this agent handles best..."
                />
              </div>
            </div>
          )}

          {section === 'instructions' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                    System instructions
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Edit the compiled system prompt or compose from structured guidance blocks.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    update({ systemInstructions: composeSystemInstructions(draft.instructionSections) })
                  }
                >
                  Compose from blocks
                </Button>
              </div>
              <div>
                <FieldLabel htmlFor="b-sys" label="Compiled system prompt" />
                <Textarea
                  id="b-sys"
                  rows={8}
                  className="font-mono text-xs leading-relaxed"
                  value={draft.systemInstructions}
                  onChange={(e) => update({ systemInstructions: e.target.value })}
                  placeholder="Write clear instructions for your agent..."
                />
              </div>
              <div className="pt-4 border-t border-[#EEF2F8] dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4">
                {(
                  [
                    ['role', 'Role'],
                    ['goal', 'Goal'],
                    ['behaviour', 'Behaviour'],
                    ['responseStyle', 'Response style'],
                    ['rules', 'Rules'],
                    ['limitations', 'Limitations'],
                    ['toolUseInstructions', 'Tool-use instructions'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className={key === 'toolUseInstructions' ? 'md:col-span-2' : ''}>
                    <FieldLabel htmlFor={`sec-${key}`} label={label} />
                    <Textarea
                      id={`sec-${key}`}
                      rows={3}
                      value={draft.instructionSections[key]}
                      onChange={(e) =>
                        update({
                          instructionSections: {
                            ...draft.instructionSections,
                            [key]: e.target.value,
                          },
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'model' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                    Model configuration
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pick a connected BYOK provider or browse OpenRouter models.
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => onNavigate('openrouter')}>
                  <ProviderIcon providerId="openrouter" size="xs" />
                  OpenRouter catalog
                </Button>
              </div>

              {providers.length === 0 ? (
                <EmptyState
                  icon={<Cpu className="w-5 h-5" />}
                  title="No model providers connected"
                  description="Add your own API key (OpenAI, Anthropic, Gemini, xAI, OpenRouter, DeepSeek, Mistral, Groq, or local Ollama) before running this agent."
                  action={
                    <Button variant="primary" size="sm" onClick={() => onNavigate('providers')}>
                      Connect provider
                    </Button>
                  }
                />
              ) : (
                <>
                  {/* Quick provider switcher cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {providers.map((p) => {
                      const active = draft.providerConnectionId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            update({
                              providerConnectionId: p.id,
                              modelName: p.defaultModel || draft.modelName,
                            })
                          }
                          className={`text-left rounded-xl border p-3 flex items-center gap-3 transition-all cursor-pointer ${
                            active
                              ? 'border-[#3767F5] bg-[#EEF5FF]/70 dark:bg-blue-950/40 ring-1 ring-[#3767F5]/30'
                              : 'border-[#E8EDF5] dark:border-slate-800 hover:border-[#CFDDF5] bg-white dark:bg-slate-900'
                          }`}
                        >
                          <ProviderIcon providerId={p.providerId} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {p.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {PROVIDER_PRESETS[p.providerId].label}
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 text-[#3767F5] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <FieldLabel htmlFor="m-model" label="Model ID" />
                    <Input
                      id="m-model"
                      list="preset-models-list"
                      value={draft.modelName}
                      onChange={(e) => update({ modelName: e.target.value })}
                      placeholder="Enter model identifier"
                    />
                    <datalist id="preset-models-list">
                      {presetModels.map((m) => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                  </div>

                  {selectedProvider && (
                    <div className="flex items-center justify-between gap-3 py-3 px-4 rounded-xl bg-[#F8FAFF] dark:bg-slate-800/50 border border-[#E8EDF5] dark:border-slate-800">
                      <div className="flex items-center gap-3 min-w-0 text-xs">
                        <ProviderIcon providerId={selectedProvider.providerId} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                            <span>{selectedProvider.name}</span>
                            <StatusLabel status={selectedProvider.status} />
                          </div>
                          <div className="text-slate-500 dark:text-slate-400 font-mono truncate mt-0.5">
                            {selectedProvider.baseUrl}
                          </div>
                        </div>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={testingConn}
                        onClick={() => void handleTestProvider()}
                      >
                        Test
                      </Button>
                    </div>
                  )}
                </>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <FieldLabel
                    htmlFor="m-temp"
                    label={`Temperature (${draft.temperature.toFixed(2)})`}
                    hint="Lower values are more deterministic."
                  />
                  <input
                    id="m-temp"
                    type="range"
                    min="0"
                    max="2"
                    step="0.05"
                    value={draft.temperature}
                    onChange={(e) => update({ temperature: Number(e.target.value) })}
                    className="w-full accent-[#3767F5]"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="m-tokens" label="Max output tokens" />
                  <Input
                    id="m-tokens"
                    type="number"
                    min={64}
                    max={32768}
                    value={draft.maxOutputTokens}
                    onChange={(e) => update({ maxOutputTokens: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="m-steps" label="Max execution steps" />
                  <Input
                    id="m-steps"
                    type="number"
                    min={1}
                    max={25}
                    value={draft.maxSteps}
                    onChange={(e) => update({ maxSteps: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="m-timeout" label="Timeout limit (seconds)" />
                  <Input
                    id="m-timeout"
                    type="number"
                    min={5}
                    max={300}
                    value={draft.timeoutSeconds}
                    onChange={(e) => update({ timeoutSeconds: Number(e.target.value) })}
                  />
                </div>
              </div>
            </div>
          )}

          {section === 'tools' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Agent tools</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Select which workspace tools this agent may call.
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => onNavigate('tools')}>
                  Manage tools
                </Button>
              </div>
              <div className="divide-y divide-[#EEF2F8] dark:divide-slate-800 border border-[#E8EDF5] dark:border-slate-800 rounded-2xl overflow-hidden">
                {tools.map((t) => {
                  const checked = draft.enabledToolIds.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className="flex items-start justify-between gap-4 px-4 py-3.5 hover:bg-[#F8FAFF] dark:hover:bg-slate-800/50 cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? draft.enabledToolIds.filter((id) => id !== t.id)
                              : [...draft.enabledToolIds, t.id];
                            update({ enabledToolIds: next });
                          }}
                          className="mt-1 rounded border-slate-300 text-[#3767F5] focus:ring-[#3767F5]"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            {t.displayName}{' '}
                            <span className="font-mono text-xs text-slate-400 font-normal">({t.name})</span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.description}</p>
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 capitalize">
                        {t.category} {t.requiresApproval ? '· Approval' : ''}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {section === 'plugins' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Agent plugins</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Save plugin selections with this agent. Only enabled tools are callable during a run.
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => onNavigate('plugins')}>
                  Open marketplace
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
              {installedPlugins.length === 0 ? (
                <EmptyState
                  icon={<Puzzle className="w-5 h-5" />}
                  title="No plugins installed"
                  description="Install plugins or build your own in the Plugin Marketplace, then enable them here."
                  action={
                    <Button variant="primary" size="sm" onClick={() => onNavigate('plugins')}>
                      Browse plugins
                    </Button>
                  }
                />
              ) : (
                <div className="divide-y divide-[#EEF2F8] dark:divide-slate-800 border border-[#E8EDF5] dark:border-slate-800 rounded-2xl overflow-hidden">
                  {installedPlugins.map((pl) => {
                    const checked = enabledPluginIds.includes(pl.id);
                    return (
                      <label
                        key={pl.id}
                        className="flex items-start justify-between gap-4 px-4 py-3.5 hover:bg-[#F8FAFF] dark:hover:bg-slate-800/50 cursor-pointer"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = checked
                                ? enabledPluginIds.filter((id) => id !== pl.id)
                                : [...enabledPluginIds, pl.id];
                              update({ enabledPluginIds: next });
                            }}
                            className="mt-1 rounded border-slate-300 text-[#3767F5] focus:ring-[#3767F5]"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {pl.name}{' '}
                              <span className="text-xs font-normal text-slate-400">v{pl.version}</span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                              {pl.description}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <StatusLabel status={pl.enabled ? 'active' : 'disabled'} />
                          <span className="text-[11px] text-slate-400 capitalize">
                            {pl.connectionType.replace('_', ' ')}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {section === 'knowledge' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                    Knowledge sources
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Attach indexed documents. Matching chunks are injected as untrusted reference data.
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => onNavigate('knowledge')}>
                  Upload documents
                </Button>
              </div>
              {knowledgeDocs.length === 0 ? (
                <EmptyState
                  icon={<BookOpen className="w-5 h-5" />}
                  title="No knowledge documents yet"
                  description="Add Markdown or text documents in the Knowledge Base to ground this agent's answers."
                  action={
                    <Button variant="secondary" size="sm" onClick={() => onNavigate('knowledge')}>
                      Open Knowledge Base
                    </Button>
                  }
                />
              ) : (
                <div className="divide-y divide-[#EEF2F8] dark:divide-slate-800 border border-[#E8EDF5] dark:border-slate-800 rounded-2xl overflow-hidden">
                  {knowledgeDocs.map((doc) => {
                    const checked = draft.knowledgeDocumentIds.includes(doc.id);
                    return (
                      <label
                        key={doc.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 cursor-pointer hover:bg-[#F8FAFF] dark:hover:bg-slate-800/50"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = checked
                                ? draft.knowledgeDocumentIds.filter((id) => id !== doc.id)
                                : [...draft.knowledgeDocumentIds, doc.id];
                              update({ knowledgeDocumentIds: next });
                            }}
                            className="rounded border-slate-300 text-[#3767F5] focus:ring-[#3767F5]"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {doc.title}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {doc.filename} · {doc.chunkCount} chunks
                            </div>
                          </div>
                        </div>
                        <StatusLabel status={doc.status} />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {section === 'memory' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Memory settings</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Control what context persists between turns and sessions.
                </p>
              </div>
              {(
                [
                  [
                    'conversationMemory',
                    'Conversation memory',
                    'Include prior messages from the current chat session.',
                  ],
                  ['sessionMemory', 'Session memory', 'Use temporary notes until the server restarts.'],
                  [
                    'persistentMemory',
                    'Persistent agent memory',
                    'Inject saved key-value facts from the Knowledge & Memory page.',
                  ],
                ] as const
              ).map(([key, title, desc]) => (
                <label
                  key={key}
                  className="flex items-start gap-3 p-4 rounded-xl border border-[#E8EDF5] dark:border-slate-800 hover:bg-[#F8FAFF] dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={draft.memoryConfig[key]}
                    onChange={(e) =>
                      update({ memoryConfig: { ...draft.memoryConfig, [key]: e.target.checked } })
                    }
                    className="mt-1 rounded border-slate-300 text-[#3767F5]"
                  />
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{title}</div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{desc}</p>
                  </div>
                </label>
              ))}
              <div>
                <FieldLabel htmlFor="mem-max" label="Max context messages" />
                <Input
                  id="mem-max"
                  type="number"
                  min={2}
                  max={100}
                  value={draft.memoryConfig.maxContextMessages}
                  onChange={(e) =>
                    update({
                      memoryConfig: { ...draft.memoryConfig, maxContextMessages: Number(e.target.value) },
                    })
                  }
                />
              </div>
            </div>
          )}

          {section === 'workflow' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Visual workflows</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Embed <strong>{draft.name}</strong> inside any AI Agent node in the Visual Workflow Builder to
                chain deterministic tools, branching conditions, and model steps.
              </p>
              <Button variant="primary" onClick={() => onNavigate('workflows')}>
                <GitBranch className="w-4 h-4" />
                Open Workflow Builder
              </Button>
            </div>
          )}

          {section === 'permissions' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Safety & permissions
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Guardrails enforced server-side on every execution.
                </p>
              </div>
              <label className="flex items-start gap-3 p-4 rounded-xl border border-[#E8EDF5] dark:border-slate-800 hover:bg-[#F8FAFF] dark:hover:bg-slate-800/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.safetyConfig.requireApprovalForHttp}
                  onChange={(e) =>
                    update({
                      safetyConfig: { ...draft.safetyConfig, requireApprovalForHttp: e.target.checked },
                    })
                  }
                  className="mt-1 rounded border-slate-300 text-[#3767F5]"
                />
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Require approval for HTTP requests
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pause execution and prompt the operator before making outbound requests.
                  </p>
                </div>
              </label>
              <label className="flex items-start gap-3 p-4 rounded-xl border border-[#E8EDF5] dark:border-slate-800 hover:bg-[#F8FAFF] dark:hover:bg-slate-800/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.safetyConfig.requireApprovalForWebhooks}
                  onChange={(e) =>
                    update({
                      safetyConfig: { ...draft.safetyConfig, requireApprovalForWebhooks: e.target.checked },
                    })
                  }
                  className="mt-1 rounded border-slate-300 text-[#3767F5]"
                />
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Require approval for webhooks
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Confirm external webhook calls before sending payloads.
                  </p>
                </div>
              </label>
              <div>
                <FieldLabel htmlFor="sec-max-tools" label="Max tool calls per run" />
                <Input
                  id="sec-max-tools"
                  type="number"
                  min={1}
                  max={30}
                  value={draft.safetyConfig.maxToolCallsPerRun}
                  onChange={(e) =>
                    update({
                      safetyConfig: { ...draft.safetyConfig, maxToolCallsPerRun: Number(e.target.value) },
                    })
                  }
                />
              </div>
              <div>
                <FieldLabel
                  htmlFor="sec-domains"
                  label="Allowed outbound domains (comma-separated)"
                  hint="Leave empty to allow any public non-private domain."
                />
                <Input
                  id="sec-domains"
                  placeholder="api.github.com, example.com"
                  value={draft.safetyConfig.allowedDomains.join(', ')}
                  onChange={(e) =>
                    update({
                      safetyConfig: {
                        ...draft.safetyConfig,
                        allowedDomains: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      },
                    })
                  }
                />
              </div>
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 pt-2">
                <Check className="w-4 h-4 shrink-0" />
                Host shell execution is permanently disabled by default for safety.
              </div>
            </div>
          )}

          {section === 'test' && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Test & run</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Save your latest configuration, then launch the Live Playground to stream responses and
                inspect real tool calls.
              </p>
              <div className="flex flex-wrap gap-2">
                {dirty && (
                  <Button
                    variant="secondary"
                    loading={saving}
                    disabled={!dirty}
                    onClick={() => void handleSave()}
                  >
                    <Save className="w-4 h-4" />
                    Save changes first
                  </Button>
                )}
                <Button variant="primary" onClick={() => onOpenPlayground(draft.id)}>
                  <Play className="w-4 h-4" />
                  Launch Live Playground
                </Button>
                <Button variant="secondary" onClick={() => onNavigate('diagnostics')}>
                  Open Testing Center
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Sticky Live Preview & Quick Test Panel */}
        <aside className="lg:col-span-12 xl:col-span-3 rounded-2xl bg-gradient-to-b from-[#F8FAFF] to-white dark:from-slate-900 dark:to-slate-900/90 border border-[#E8EDF5] dark:border-slate-800 p-5 space-y-4 xl:sticky xl:top-20 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Live Preview
            </span>
            <StatusLabel status={draft.status} />
          </div>

          <div className="rounded-xl bg-white dark:bg-slate-950/70 border border-[#E8EDF5] dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center text-sm font-semibold text-white shrink-0 shadow-xs"
                style={{ backgroundColor: draft.avatarColor }}
              >
                {initials}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                  {draft.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">v{draft.version}</div>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
              {draft.description || 'No description yet.'}
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2 py-2 border-b border-[#EEF2F8] dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Provider</span>
              {selectedProvider ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                  <ProviderIcon providerId={selectedProvider.providerId} size="xs" />
                  <span className="truncate max-w-[120px]">
                    {PROVIDER_PRESETS[selectedProvider.providerId].label}
                  </span>
                </span>
              ) : (
                <span className="text-amber-600 dark:text-amber-400">Not set</span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 py-2 border-b border-[#EEF2F8] dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Model</span>
              <span className="font-mono text-[11px] text-slate-900 dark:text-slate-100 truncate max-w-[140px]">
                {draft.modelName || '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 py-2 border-b border-[#EEF2F8] dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Capabilities</span>
              <span className="tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {draft.enabledToolIds.length} tools · {enabledPluginIds.length} plugins
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 py-2">
              <span className="text-slate-500 dark:text-slate-400">Approvals</span>
              <span className="text-slate-900 dark:text-slate-100">
                {draft.safetyConfig.requireApprovalForHttp || draft.safetyConfig.requireApprovalForWebhooks
                  ? 'Enabled'
                  : 'Off'}
              </span>
            </div>
          </div>

          <Button variant="primary" size="sm" className="w-full" onClick={() => onOpenPlayground(draft.id)}>
            <Play className="w-3.5 h-3.5" />
            Launch quick test
          </Button>
        </aside>
      </div>
    </div>
  );
};
