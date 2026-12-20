import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  Eye,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { ProviderIcon } from '../components/ProviderIcons';
import {
  Button,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  Select,
  StatusLabel,
} from '../components/ui/Primitives';
import { apiFetch, formatDuration } from '../lib/api';
import type { OpenRouterModelInfo } from '../shared/plugins';
import type { Agent, ProviderConnectionPublic } from '../shared/types';

interface OpenRouterViewProps {
  providers: ProviderConnectionPublic[];
  agents: Agent[];
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', msg: string) => void;
}

export const OpenRouterView: React.FC<OpenRouterViewProps> = ({
  providers,
  agents,
  onRefresh,
  onToast,
}) => {
  const openRouterConns = providers.filter((p) => p.providerId === 'openrouter');
  const activeConn = openRouterConns[0] ?? null;

  const [connectOpen, setConnectOpen] = useState(false);
  const [connName, setConnName] = useState('OpenRouter Gateway');
  const [apiKey, setApiKey] = useState('');
  const [storageMode, setStorageMode] = useState<'encrypted' | 'session'>('encrypted');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [loadingModels, setLoadingModels] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [models, setModels] = useState<OpenRouterModelInfo[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);

  const [query, setQuery] = useState('');
  const [providerFilter, setProviderFilter] = useState('all');
  const [capFilter, setCapFilter] = useState<'all' | 'tools' | 'vision' | 'reasoning'>('all');
  const [selectedModel, setSelectedModel] = useState<OpenRouterModelInfo | null>(null);
  const [targetAgentId, setTargetAgentId] = useState<string>('');

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim()) return;
    setSaving(true);
    try {
      await apiFetch('/providers', {
        method: 'POST',
        body: JSON.stringify({
          name: connName.trim() || 'OpenRouter Gateway',
          providerId: 'openrouter',
          baseUrl: 'https://openrouter.ai/api/v1',
          apiKey: apiKey.trim(),
          defaultModel: 'openai/gpt-4o-mini',
          storageMode,
        }),
      });
      await onRefresh();
      setApiKey('');
      setConnectOpen(false);
      onToast('success', 'OpenRouter connected securely. Run Test connection or browse models.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save OpenRouter connection.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!activeConn) return;
    setTesting(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string; durationMs: number }>(
        `/providers/${activeConn.id}/test`,
        { method: 'POST' },
      );
      await onRefresh();
      onToast(res.ok ? 'success' : 'error', `${res.message} (${formatDuration(res.durationMs)})`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setTesting(false);
    }
  };

  const loadCatalog = async () => {
    setLoadingModels(true);
    setCatalogError(null);
    try {
      const qs = activeConn ? `?connectionId=${encodeURIComponent(activeConn.id)}` : '';
      const res = await apiFetch<{ ok: boolean; models: OpenRouterModelInfo[]; message: string }>(
        `/openrouter/models${qs}`,
      );
      setModels(res.models ?? []);
      setHasLoaded(true);
      onToast('success', res.message || `Loaded ${res.models.length} models from OpenRouter.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load OpenRouter model catalog.';
      setCatalogError(msg);
      setHasLoaded(true);
      onToast('error', msg);
    } finally {
      setLoadingModels(false);
    }
  };

  const handleSetDefaultModel = async (modelId: string) => {
    if (!activeConn) {
      onToast('warning', 'Connect your OpenRouter account first to save a default model.');
      setConnectOpen(true);
      return;
    }
    try {
      await apiFetch(`/providers/${activeConn.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ defaultModel: modelId }),
      });
      await onRefresh();
      onToast('success', `Saved "${modelId}" as your OpenRouter default model.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not update default model.');
    }
  };

  const handleApplyToAgent = async () => {
    if (!selectedModel || !targetAgentId || !activeConn) return;
    try {
      await apiFetch(`/agents/${targetAgentId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          providerConnectionId: activeConn.id,
          modelName: selectedModel.id,
        }),
      });
      await onRefresh();
      onToast('success', `Assigned "${selectedModel.id}" to agent.`);
      setSelectedModel(null);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to update agent model.');
    }
  };

  const modelProviders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of models) {
      counts.set(m.provider, (counts.get(m.provider) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18);
  }, [models]);

  const filteredModels = useMemo(() => {
    return models.filter((m) => {
      if (providerFilter !== 'all' && m.provider !== providerFilter) return false;
      if (capFilter === 'tools' && !m.supportsTools) return false;
      if (capFilter === 'vision' && !m.supportsVision) return false;
      if (capFilter === 'reasoning' && !m.supportsReasoning) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return (
          m.id.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.provider.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [models, providerFilter, capFilter, query]);

  const steps = [
    { label: 'Connect account', done: Boolean(activeConn) },
    { label: 'Test API key', done: activeConn?.status === 'connected' },
    { label: 'Browse live catalog', done: models.length > 0 },
    { label: 'Pick default model', done: Boolean(activeConn?.defaultModel) },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 p-6 sm:p-7 relative overflow-hidden">
        <div
          className="pointer-events-none absolute -right-12 -top-12 w-72 h-72 rounded-full blur-3xl opacity-35 dark:opacity-20"
          style={{
            background: 'radial-gradient(circle, rgba(109,74,255,0.45) 0%, rgba(57,201,232,0.22) 55%, transparent 100%)',
          }}
          aria-hidden="true"
        />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4 min-w-0">
            <ProviderIcon providerId="openrouter" size="lg" />
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl font-semibold tracking-tight text-[#111827] dark:text-slate-50">
                  OpenRouter Gateway
                </h1>
                <StatusLabel status={activeConn?.status ?? 'not_configured'} />
              </div>
              <p className="mt-1 text-sm text-[#667085] dark:text-slate-400 max-w-2xl">
                First-class integration with <span className="font-mono text-xs">https://openrouter.ai/api/v1</span>. Browse the live model directory dynamically, compare context windows and pricing, and assign any model per agent.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            {activeConn && (
              <Button variant="secondary" loading={testing} onClick={() => void handleTest()}>
                <RefreshCw className="w-4 h-4" />
                Test connection
              </Button>
            )}
            <Button variant="secondary" loading={loadingModels} onClick={() => void loadCatalog()}>
              <Search className="w-4 h-4" />
              {models.length > 0 ? 'Refresh models' : 'Load live models'}
            </Button>
            <Button variant="primary" onClick={() => setConnectOpen(true)}>
              <KeyRound className="w-4 h-4" />
              {activeConn ? 'Add another key' : 'Connect OpenRouter'}
            </Button>
          </div>
        </div>

        {/* Guided setup progress */}
        <div className="relative z-10 mt-6 pt-5 border-t border-[#E8EDF5] dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {steps.map((s, idx) => (
            <div key={s.label} className="flex items-center gap-2.5 text-xs">
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-[11px] font-semibold shrink-0 ${
                  s.done
                    ? 'bg-[#3767F5] text-white'
                    : 'bg-[#EEF5FF] dark:bg-slate-800 text-[#667085] dark:text-slate-400'
                }`}
              >
                {s.done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
              </span>
              <span className={s.done ? 'font-medium text-[#111827] dark:text-slate-100' : 'text-[#667085] dark:text-slate-400'}>
                {s.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Connected Account Summary */}
      {activeConn && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-[#111827] dark:text-slate-50">
              {activeConn.name} · <span className="font-mono text-xs text-[#667085] font-normal">{activeConn.maskedApiKey}</span>
            </div>
            <div className="text-xs text-[#667085] dark:text-slate-400">
              Default model: <span className="font-mono text-[#111827] dark:text-slate-200">{activeConn.defaultModel || 'Not selected'}</span> · Storage: {activeConn.storageMode === 'encrypted' ? 'AES-256-GCM encrypted' : 'Session-only memory'}
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 shrink-0">
            <ShieldCheck className="w-4 h-4" />
            Server-side proxy active
          </div>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              placeholder="Search live OpenRouter models (e.g. claude, llama, gpt)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          {modelProviders.length > 0 && (
            <Select
              aria-label="Filter by model family"
              value={providerFilter}
              onChange={(e) => setProviderFilter(e.target.value)}
              className="w-auto min-w-[160px]"
            >
              <option value="all">All families ({models.length})</option>
              {modelProviders.map(([slug, count]) => (
                <option key={slug} value={slug}>
                  {slug} ({count})
                </option>
              ))}
            </Select>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EEF5FF] dark:bg-slate-800/80 self-start">
          {[
            { id: 'all', label: 'All' },
            { id: 'tools', label: 'Tools' },
            { id: 'vision', label: 'Vision' },
            { id: 'reasoning', label: 'Reasoning' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCapFilter(item.id as typeof capFilter)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                capFilter === item.id
                  ? 'bg-white dark:bg-slate-900 text-[#111827] dark:text-white shadow-xs'
                  : 'text-[#667085] dark:text-slate-400 hover:text-[#111827] dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Model Catalogue Grid */}
      {!hasLoaded ? (
        <EmptyState
          icon={<Cpu className="w-5 h-5" />}
          title="Load the live OpenRouter model catalogue"
          description="Veylopic Studio fetches models directly from GET /api/v1/models on your server so pricing, context lengths, and capabilities are always real — never hardcoded."
          action={
            <Button variant="primary" loading={loadingModels} onClick={() => void loadCatalog()}>
              Fetch live models from OpenRouter
              <ArrowRight className="w-4 h-4" />
            </Button>
          }
        />
      ) : catalogError ? (
        <EmptyState
          icon={<RefreshCw className="w-5 h-5" />}
          title="Unable to reach OpenRouter right now"
          description={catalogError}
          action={
            <Button variant="secondary" loading={loadingModels} onClick={() => void loadCatalog()}>
              Retry fetch
            </Button>
          }
        />
      ) : filteredModels.length === 0 ? (
        <EmptyState
          icon={<Search className="w-5 h-5" />}
          title="No models match your filters"
          description="Try clearing your search term or switching capability filters."
        />
      ) : (
        <div className="space-y-3">
          <div className="text-xs text-[#667085] dark:text-slate-400 tabular-nums">
            Showing {Math.min(filteredModels.length, 60)} of {filteredModels.length} matching live models
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredModels.slice(0, 60).map((m) => {
              const isDefault = activeConn?.defaultModel === m.id;
              return (
                <div
                  key={m.id}
                  className={`rounded-2xl bg-white dark:bg-slate-900 border p-5 flex flex-col justify-between gap-4 transition-all ${
                    isDefault
                      ? 'border-[#3767F5] shadow-[0_14px_30px_-20px_rgba(55,103,245,0.4)]'
                      : 'border-[#E8EDF5] dark:border-slate-800 hover:border-[#3767F5]/40'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#111827] dark:text-slate-50 truncate">
                          {m.name}
                        </div>
                        <div className="text-[11px] font-mono text-[#667085] dark:text-slate-400 truncate mt-0.5">
                          {m.id}
                        </div>
                      </div>
                      {isDefault && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3767F5] shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Default
                        </span>
                      )}
                    </div>

                    {m.description && (
                      <p className="text-xs text-[#667085] dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {m.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#667085] dark:text-slate-400 tabular-nums">
                      <span>{m.contextLength ? `${Math.round(m.contextLength / 1000)}k ctx` : 'Ctx N/A'}</span>
                      {m.pricingPromptPerMillion !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>${m.pricingPromptPerMillion}/M in</span>
                        </>
                      )}
                      {m.pricingCompletionPerMillion !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>${m.pricingCompletionPerMillion}/M out</span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#111827] dark:text-slate-300">
                      {m.supportsTools && (
                        <span className="inline-flex items-center gap-1">
                          <Wrench className="w-3 h-3 text-[#3767F5]" /> Tools
                        </span>
                      )}
                      {m.supportsVision && (
                        <span className="inline-flex items-center gap-1">
                          <Eye className="w-3 h-3 text-[#39C9E8]" /> Vision
                        </span>
                      )}
                      {m.supportsReasoning && (
                        <span className="inline-flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-[#9B8AFB]" /> Reasoning
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#E8EDF5] dark:border-slate-800 flex items-center justify-between gap-2">
                    <Button
                      variant={isDefault ? 'secondary' : 'primary'}
                      size="sm"
                      onClick={() => void handleSetDefaultModel(m.id)}
                    >
                      {isDefault ? 'Selected' : 'Set default'}
                    </Button>
                    {activeConn && agents.length > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSelectedModel(m);
                          setTargetAgentId(agents[0]?.id ?? '');
                        }}
                      >
                        Use in agent
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Connect OpenRouter Modal */}
      <Modal
        open={connectOpen}
        onClose={() => setConnectOpen(false)}
        title="Connect OpenRouter"
        description="Your API key is encrypted on the server and never exposed to browser JavaScript or logs."
        maxWidth="max-w-md"
      >
        <form onSubmit={(e) => void handleConnect(e)} className="space-y-4">
          <div>
            <FieldLabel htmlFor="or-name" label="Connection name" />
            <Input id="or-name" value={connName} onChange={(e) => setConnName(e.target.value)} required />
          </div>
          <div>
            <FieldLabel
              htmlFor="or-key"
              label="OpenRouter API key"
              hint="Create a key at openrouter.ai/keys."
            />
            <Input
              id="or-key"
              type="password"
              autoComplete="off"
              placeholder="sk-or-v1-..."
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="or-mode" label="Storage mode" />
            <Select
              id="or-mode"
              value={storageMode}
              onChange={(e) => setStorageMode(e.target.value as 'encrypted' | 'session')}
            >
              <option value="encrypted">Encrypted on server (AES-256-GCM)</option>
              <option value="session">Session-only (server RAM)</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={() => setConnectOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" loading={saving}>Save connection</Button>
          </div>
        </form>
      </Modal>

      {/* Assign Model to Agent Modal */}
      <Modal
        open={Boolean(selectedModel)}
        onClose={() => setSelectedModel(null)}
        title="Assign model to agent"
        description={selectedModel?.id}
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <div>
            <FieldLabel htmlFor="or-target-agent" label="Select agent" />
            <Select
              id="or-target-agent"
              value={targetAgentId}
              onChange={(e) => setTargetAgentId(e.target.value)}
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSelectedModel(null)}>Cancel</Button>
            <Button variant="primary" onClick={() => void handleApplyToAgent()}>Assign model</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
