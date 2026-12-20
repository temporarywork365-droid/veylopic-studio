import React, { useMemo, useState } from 'react';
import {
  Archive,
  Bot,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Play,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ProviderIcon } from '../components/ProviderIcons';
import { apiFetch, formatRelativeTime } from '../lib/api';
import { AGENT_TEMPLATES, type AgentTemplate } from '../shared/templates';
import {
  composeSystemInstructions,
  type Agent,
  type ProviderConnectionPublic,
} from '../shared/types';
import {
  Button,
  ConfirmModal,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  Select,
  StatusLabel,
  Textarea,
} from '../components/ui/Primitives';

interface AgentsViewProps {
  agents: Agent[];
  providers: ProviderConnectionPublic[];
  createModalOpen: boolean;
  onSetCreateModalOpen: (open: boolean) => void;
  onRefresh: () => Promise<void>;
  onOpenBuilder: (agentId: string) => void;
  onOpenPlayground: (agentId: string) => void;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', msg: string) => void;
}

const AVATAR_COLORS = ['#3767F5', '#39C9E8', '#9B8AFB', '#16A34A', '#4F46E5', '#0EA5E9', '#D97706'];

export const AgentsView: React.FC<AgentsViewProps> = ({
  agents,
  providers,
  createModalOpen,
  onSetCreateModalOpen,
  onRefresh,
  onOpenBuilder,
  onOpenPlayground,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled' | 'archived'>('all');
  const [createTab, setCreateTab] = useState<'scratch' | 'template' | 'import' | 'external'>('template');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newColor, setNewColor] = useState(AVATAR_COLORS[0]);
  const [newProviderId, setNewProviderId] = useState(providers[0]?.id ?? '');
  const [newModel, setNewModel] = useState(providers[0]?.defaultModel ?? '');
  const [newInstructions, setNewInstructions] = useState('');
  const [importJson, setImportJson] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Agent | null>(null);

  const filtered = useMemo(() => {
    return agents.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          a.name.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q) ||
          a.modelName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [agents, search, statusFilter]);

  const resetModal = () => {
    setNewName('');
    setNewDesc('');
    setNewColor(AVATAR_COLORS[0]);
    setNewProviderId(providers[0]?.id ?? '');
    setNewModel(providers[0]?.defaultModel ?? '');
    setNewInstructions('');
    setImportJson('');
    setExternalUrl('');
  };

  const handleCreateFromScratch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      onToast('error', 'Agent name is required.');
      return;
    }
    setCreating(true);
    try {
      const res = await apiFetch<{ agent: Agent }>('/agents', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          description: newDesc.trim(),
          avatarColor: newColor,
          providerConnectionId: newProviderId || null,
          modelName: newModel.trim(),
          systemInstructions: newInstructions.trim(),
          externalEndpoint: createTab === 'external' && externalUrl.trim() ? externalUrl.trim() : null,
        }),
      });
      await onRefresh();
      onSetCreateModalOpen(false);
      resetModal();
      onToast('success', `Created agent "${res.agent.name}".`);
      onOpenBuilder(res.agent.id);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create agent.');
    } finally {
      setCreating(false);
    }
  };

  const handleUseTemplate = async (tpl: AgentTemplate) => {
    setCreating(true);
    try {
      const defaultProvider = providers[0];
      const res = await apiFetch<{ agent: Agent }>('/agents', {
        method: 'POST',
        body: JSON.stringify({
          name: tpl.name,
          description: tpl.description,
          avatarColor: tpl.avatarColor,
          avatarInitials: tpl.avatarInitials,
          providerConnectionId: defaultProvider?.id ?? null,
          modelName: defaultProvider?.defaultModel ?? '',
          temperature: tpl.temperature,
          maxSteps: tpl.maxSteps,
          enabledToolIds: tpl.recommendedTools,
          instructionSections: tpl.instructionSections,
          systemInstructions: composeSystemInstructions(tpl.instructionSections),
          templateId: tpl.id,
        }),
      });
      await onRefresh();
      onSetCreateModalOpen(false);
      onToast('success', `Created "${res.agent.name}" from starter template.`);
      onOpenBuilder(res.agent.id);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create from template.');
    } finally {
      setCreating(false);
    }
  };

  const handleImportJson = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const parsed = JSON.parse(importJson);
      const res = await apiFetch<{ agent: Agent }>('/agents/import', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      await onRefresh();
      onSetCreateModalOpen(false);
      resetModal();
      onToast('success', `Imported "${res.agent.name}". Reconnect a model provider to run it.`);
      onOpenBuilder(res.agent.id);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Invalid agent export JSON.');
    } finally {
      setCreating(false);
    }
  };

  const handleExport = async (agent: Agent) => {
    try {
      const pkg = await apiFetch<Record<string, unknown>>(`/agents/${agent.id}/export`);
      const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${agent.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.openagent.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('success', `Exported "${agent.name}" without provider credentials. Review your instructions before sharing.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleDuplicate = async (agent: Agent) => {
    try {
      await apiFetch(`/agents/${agent.id}/duplicate`, { method: 'POST' });
      await onRefresh();
      onToast('success', `Duplicated "${agent.name}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Duplicate failed.');
    }
  };

  const handleStatusChange = async (agent: Agent, status: Agent['status']) => {
    try {
      await apiFetch(`/agents/${agent.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
      onToast('success', `"${agent.name}" marked as ${status}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleDelete = async (agent: Agent) => {
    try {
      await apiFetch(`/agents/${agent.id}`, { method: 'DELETE' });
      await onRefresh();
      onToast('success', `Deleted "${agent.name}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            My agents
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create, configure, export, duplicate, and run independent AI agents.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            resetModal();
            setCreateTab('template');
            onSetCreateModalOpen(true);
          }}
        >
          <Plus className="w-4 h-4" />
          Create agent
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            placeholder="Search agents by name or model..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 self-start">
          {(['all', 'active', 'disabled', 'archived'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize cursor-pointer whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Agent Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Bot className="w-5 h-5" />}
          title={agents.length === 0 ? 'No agents created yet' : 'No agents match your filters'}
          description={
            agents.length === 0
              ? 'Launch a starter template like Research Assistant or Coding Assistant, or import an existing configuration JSON.'
              : 'Adjust your search query or status filter to see more agents.'
          }
          action={
            agents.length === 0 ? (
              <Button variant="primary" onClick={() => onSetCreateModalOpen(true)}>
                <Plus className="w-4 h-4" />
                Create your first agent
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((agent) => {
            const prov = providers.find((p) => p.id === agent.providerConnectionId);
            return (
              <div
                key={agent.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] hover:border-[#CFDDF5] hover:shadow-[0_12px_28px_-14px_rgba(55,103,245,0.18)] dark:hover:border-slate-700 transition-all"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-semibold text-white shrink-0 shadow-xs"
                        style={{ backgroundColor: agent.avatarColor }}
                      >
                        {agent.avatarInitials}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                          {agent.name}
                        </h3>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          v{agent.version} · {formatRelativeTime(agent.updatedAt)}
                        </div>
                      </div>
                    </div>
                    <StatusLabel status={agent.status} />
                  </div>
                  <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                    {agent.description || 'No description provided.'}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {prov ? (
                      <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium">
                        <ProviderIcon providerId={prov.providerId} size="xs" />
                        {prov.name}
                      </span>
                    ) : (
                      <span>No provider</span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[11px]">{agent.modelName || 'No model'}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {agent.enabledToolIds.length} tool{agent.enabledToolIds.length === 1 ? '' : 's'}
                      {(agent.enabledPluginIds?.length ?? 0) > 0
                        ? ` · ${agent.enabledPluginIds?.length} plugin${agent.enabledPluginIds?.length === 1 ? '' : 's'}`
                        : ''}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Button variant="primary" size="sm" disabled={agent.status!=="active"} onClick={() => onOpenPlayground(agent.id)}>
                      <Play className="w-3.5 h-3.5" />
                      Run
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => onOpenBuilder(agent.id)}>
                      <Settings2 className="w-3.5 h-3.5" />
                      Edit
                    </Button>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => void handleDuplicate(agent)}
                      aria-label={`Duplicate ${agent.name}`}
                      title="Duplicate"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport(agent)}
                      aria-label={`Export ${agent.name}`}
                      title="Export JSON"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleStatusChange(agent, agent.status === 'archived' ? 'active' : 'archived')
                      }
                      aria-label={agent.status === 'archived' ? `Restore ${agent.name}` : `Archive ${agent.name}`}
                      title={agent.status === 'archived' ? 'Restore' : 'Archive'}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(agent)}
                      aria-label={`Delete ${agent.name}`}
                      title="Delete"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Agent Modal */}
      <Modal
        open={createModalOpen}
        onClose={() => onSetCreateModalOpen(false)}
        title="Create a new agent"
        description="Start from a curated template, build from scratch, import JSON, or save an external endpoint reference."
        maxWidth="max-w-2xl"
      >
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 mb-5 overflow-x-auto">
          {[
            { id: 'template', label: 'Starter templates', icon: <Sparkles className="w-3.5 h-3.5" /> },
            { id: 'scratch', label: 'From scratch', icon: <Plus className="w-3.5 h-3.5" /> },
            { id: 'import', label: 'Import JSON', icon: <FileJson className="w-3.5 h-3.5" /> },
            { id: 'external', label: 'Endpoint reference', icon: <ExternalLink className="w-3.5 h-3.5" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCreateTab(tab.id as typeof createTab)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                createTab === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {createTab === 'template' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {AGENT_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-semibold text-white shrink-0"
                      style={{ backgroundColor: tpl.avatarColor }}
                    >
                      {tpl.avatarInitials}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{tpl.name}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {tpl.category} · {tpl.recommendedTools.length} tools
                      </div>
                    </div>
                  </div>
                  <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {tpl.description}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={creating}
                  onClick={() => void handleUseTemplate(tpl)}
                  className="w-full"
                >
                  Use template
                </Button>
              </div>
            ))}
          </div>
        )}

        {(createTab === 'scratch' || createTab === 'external') && (
          <form onSubmit={(e) => void handleCreateFromScratch(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="agent-name" label="Agent name" />
                <Input
                  id="agent-name"
                  placeholder="e.g. Support Triage Agent"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel htmlFor="agent-color" label="Avatar accent color" />
                <div className="flex items-center gap-2 py-1.5">
                  {AVATAR_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewColor(c)}
                      aria-label={`Select color ${c}`}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                        newColor === c ? 'ring-2 ring-offset-2 ring-blue-600 scale-110' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="agent-desc" label="Description" />
              <Input
                id="agent-desc"
                placeholder="What does this agent help accomplish?"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
              />
            </div>
            {createTab === 'external' && (
              <div>
                <FieldLabel
                  htmlFor="agent-ext-url"
                  label="External agent endpoint URL"
                  hint="Reference only. Runs still use your selected model provider."
                />
                <Input
                  id="agent-ext-url"
                  type="url"
                  placeholder="https://agents.example.com/v1/run"
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                />
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="agent-prov" label="Model provider" />
                <Select
                  id="agent-prov"
                  value={newProviderId}
                  onChange={(e) => {
                    setNewProviderId(e.target.value);
                    const p = providers.find((item) => item.id === e.target.value);
                    setNewModel(p?.defaultModel??'');
                  }}
                >
                  <option value="">Configure later</option>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.providerId})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="agent-model" label="Model identifier" />
                <Input
                  id="agent-model"
                  placeholder="e.g. gpt-4o-mini or gemini-2.5-flash"
                  value={newModel}
                  onChange={(e) => setNewModel(e.target.value)}
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="agent-sys" label="System instructions" />
              <Textarea
                id="agent-sys"
                rows={4}
                placeholder="Describe the agent's role, goals, rules, and tone..."
                value={newInstructions}
                onChange={(e) => setNewInstructions(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" type="button" onClick={() => onSetCreateModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" loading={creating}>
                Create agent
              </Button>
            </div>
          </form>
        )}

        {createTab === 'import' && (
          <form onSubmit={(e) => void handleImportJson(e)} className="space-y-4">
            <FieldLabel
              htmlFor="import-json"
              label="Paste exported Veylopic JSON package"
              hint="Packages never contain API keys. Reconnect a provider after importing."
            />
            <Textarea
              id="import-json"
              rows={9}
              className="font-mono text-xs"
              placeholder='{"schemaVersion":"1.0","kind":"openagent.agent",...}'
              value={importJson}
              onChange={(e) => setImportJson(e.target.value)}
              required
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" type="button" onClick={() => onSetCreateModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" loading={creating}>
                Import configuration
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete agent, its notes and saved tests?"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.name}"? Existing run history records will be preserved for auditing.`
            : ''
        }
        onConfirm={() => {
          if (deleteTarget) void handleDelete(deleteTarget);
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};
