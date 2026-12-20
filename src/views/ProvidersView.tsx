import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, KeyRound, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { ProviderIcon } from '../components/ProviderIcons';
import { apiFetch, formatDuration, formatRelativeTime } from '../lib/api';
import { PROVIDER_PRESETS, type ProviderConnectionPublic, type ProviderId } from '../shared/types';
import {
  Button,
  ConfirmModal,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  Select,
  StatusLabel,
} from '../components/ui/Primitives';

interface ProvidersViewProps {
  providers: ProviderConnectionPublic[];
  onRefresh: () => Promise<void>;
  onNavigate?: (view: string) => void;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', msg: string) => void;
}

const PROVIDER_LIST: ProviderId[] = [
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
];

export const ProvidersView: React.FC<ProvidersViewProps> = ({
  providers,
  onRefresh,
  onNavigate,
  onToast,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [rotateTarget, setRotateTarget] = useState<ProviderConnectionPublic | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProviderConnectionPublic | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);

  const [providerId, setProviderId] = useState<ProviderId>('openai');
  const [name, setName] = useState('OpenAI Primary');
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState(PROVIDER_PRESETS.openai.defaultBaseUrl);
  const [defaultModel, setDefaultModel] = useState(PROVIDER_PRESETS.openai.suggestedModels[0] ?? '');
  const [storageMode, setStorageMode] = useState<'encrypted' | 'session'>('encrypted');
  const [submitting, setSubmitting] = useState(false);
  const [newKeyValue, setNewKeyValue] = useState('');

  const handlePresetChange = (id: ProviderId) => {
    const p = PROVIDER_PRESETS[id];
    setApiKey('');
    setProviderId(id);
    setName(`${p.label} Connection`);
    setBaseUrl(p.defaultBaseUrl);
    setDefaultModel(p.suggestedModels[0] ?? '');
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/providers', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          providerId,
          apiKey: apiKey.trim(),
          baseUrl: baseUrl.trim(),
          defaultModel: defaultModel.trim(),
          storageMode,
        }),
      });
      await onRefresh();
      setModalOpen(false);
      setApiKey('');
      onToast('success', 'Provider added. Run "Test connection" to verify credentials.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to add provider.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTest = async (p: ProviderConnectionPublic) => {
    setTestingId(p.id);
    try {
      const res = await apiFetch<{ ok: boolean; message: string; durationMs: number }>(
        `/providers/${p.id}/test`,
        { method: 'POST' },
      );
      await onRefresh();
      onToast(res.ok ? 'success' : 'error', `${res.message} (${formatDuration(res.durationMs)})`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setTestingId(null);
    }
  };

  const handleRotate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rotateTarget || !newKeyValue.trim()) return;
    setSubmitting(true);
    try {
      await apiFetch(`/providers/${rotateTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ apiKey: newKeyValue.trim() }),
      });
      await onRefresh();
      setRotateTarget(null);
      setNewKeyValue('');
      onToast('success', 'Credential rotated. Re-run Test connection to confirm.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Key rotation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (p: ProviderConnectionPublic) => {
    try {
      await apiFetch(`/providers/${p.id}`, { method: 'DELETE' });
      await onRefresh();
      onToast('success', `Removed "${p.name}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to delete provider.');
    }
  };

  const preset = PROVIDER_PRESETS[providerId];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Model providers (BYOK)
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Studio provides the connectors. Use your own API key or local Ollama model. Any paid usage is
            billed directly to your provider account.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            handlePresetChange('openai');
            setApiKey('');
            setModalOpen(true);
          }}
        >
          <Plus className="w-4 h-4" />
          Add provider
        </Button>
      </div>

      <div className="rounded-2xl bg-gradient-to-r from-[#EEF5FF] via-white to-[#F1EDFF] dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/40 border border-[#DCE6F7] dark:border-slate-800 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <ProviderIcon providerId="openrouter" size="md" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              OpenRouter unified gateway
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Connect once to browse the live OpenRouter model catalogue with real pricing, context windows,
              and capabilities.
            </p>
          </div>
        </div>
        {onNavigate && (
          <Button variant="secondary" size="sm" onClick={() => onNavigate('openrouter')} className="shrink-0">
            Browse OpenRouter
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        )}
      </div>

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 px-4 py-3 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>
          Choose a provider and test the connection. Only send keys to a trusted base URL. Saved credentials
          are encrypted on your server.
        </span>
      </div>

      {providers.length === 0 ? (
        <EmptyState
          icon={<KeyRound className="w-5 h-5" />}
          title="No model providers connected"
          description="Connect OpenAI, Anthropic, Google Gemini, xAI Grok, OpenRouter, Groq, DeepSeek, Mistral, Ollama, or any OpenAI-compatible endpoint."
          action={
            <Button variant="primary" onClick={() => setModalOpen(true)}>
              <Plus className="w-4 h-4" />
              Connect your first provider
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {providers.map((p) => {
            const pInfo = PROVIDER_PRESETS[p.providerId];
            return (
              <div
                key={p.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] hover:border-[#CFDDF5] dark:hover:border-slate-700 transition-all"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProviderIcon providerId={p.providerId} size="md" />
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                          {p.name}
                        </h3>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {pInfo.label} · {p.storageMode === 'encrypted' ? 'Encrypted' : 'Session-only'}
                        </div>
                      </div>
                    </div>
                    <StatusLabel status={p.status} />
                  </div>
                  <div className="text-xs space-y-1 text-slate-600 dark:text-slate-300">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Endpoint</span>
                      <span className="font-mono text-[11px] truncate max-w-[240px]">{p.baseUrl}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Default model</span>
                      <span className="font-mono text-[11px]">{p.defaultModel || '—'}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Credential</span>
                      <span className="font-mono text-[11px]">{p.maskedApiKey}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Last tested</span>
                      <span className="tabular-nums">{formatRelativeTime(p.lastTestedAt)}</span>
                    </div>
                  </div>
                  {p.lastError && (
                    <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-lg p-2.5 break-words">
                      {p.lastError}
                    </div>
                  )}
                  {p.status === 'connected' && p.discoveredModels.length > 0 && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {p.discoveredModels.length} model(s) available
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={testingId === p.id}
                    onClick={() => void handleTest(p)}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Test connection
                  </Button>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setRotateTarget(p);
                        setNewKeyValue('');
                      }}
                    >
                      Rotate key
                    </Button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(p)}
                      aria-label={`Delete provider ${p.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Supported Providers Directory */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50 mb-3">Supported providers</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {PROVIDER_LIST.map((id) => {
            const info = PROVIDER_PRESETS[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  handlePresetChange(id);
                  setApiKey('');
                  setModalOpen(true);
                }}
                className="group text-left rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 p-4 hover:border-[#3767F5]/50 hover:shadow-[0_8px_24px_-12px_rgba(55,103,245,0.25)] dark:hover:border-blue-500/60 transition-all cursor-pointer flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <ProviderIcon providerId={id} size="sm" />
                  <span className="text-[11px] font-medium text-[#3767F5] dark:text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity">
                    Connect →
                  </span>
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{info.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2 leading-relaxed">
                    {info.description}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Add Provider Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setApiKey('');
          setModalOpen(false);
        }}
        title="Connect model provider"
        description={`Only enter keys on a server you control. This installation is at ${window.location.origin}.`}
      >
        <form onSubmit={(e) => void handleAdd(e)} className="space-y-4">
          <div>
            <FieldLabel htmlFor="prov-type" label="Provider" />
            <Select
              id="prov-type"
              value={providerId}
              onChange={(e) => handlePresetChange(e.target.value as ProviderId)}
            >
              {PROVIDER_LIST.map((id) => (
                <option key={id} value={id}>
                  {PROVIDER_PRESETS[id].label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="prov-name" label="Connection name" />
            <Input id="prov-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <FieldLabel htmlFor="prov-key" label={preset.requiresApiKey ? 'API key' : 'API key (optional)'} />
            <Input
              id="prov-key"
              type="password"
              autoComplete="off"
              placeholder={preset.requiresApiKey ? 'Paste your API key...' : 'Optional token'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              required={preset.requiresApiKey}
            />
          </div>
          <div>
            <FieldLabel htmlFor="prov-url" label="Base URL" />
            <Input
              id="prov-url"
              placeholder="https://api.example.com/v1"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="prov-model" label="Default model ID" />
            <Input
              id="prov-model"
              list="add-provider-models"
              value={defaultModel}
              onChange={(e) => setDefaultModel(e.target.value)}
              placeholder="e.g. gpt-4o-mini"
            />
            <datalist id="add-provider-models">
              {preset.suggestedModels.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>
          <div>
            <FieldLabel htmlFor="prov-mode" label="Credential storage mode" />
            <Select
              id="prov-mode"
              value={storageMode}
              onChange={(e) => setStorageMode(e.target.value as 'encrypted' | 'session')}
            >
              <option value="encrypted">Encrypted on server (AES-256-GCM)</option>
              <option value="session">Session-only (server RAM, cleared on restart)</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={submitting}>
              Save connection
            </Button>
          </div>
        </form>
      </Modal>

      {/* Rotate Key Modal */}
      <Modal
        open={Boolean(rotateTarget)}
        onClose={() => setRotateTarget(null)}
        title={`Rotate key for ${rotateTarget?.name ?? ''}`}
        maxWidth="max-w-sm"
      >
        <form onSubmit={(e) => void handleRotate(e)} className="space-y-4">
          <FieldLabel htmlFor="rotate-key" label="New API key" />
          <Input
            id="rotate-key"
            type="password"
            autoComplete="off"
            value={newKeyValue}
            onChange={(e) => setNewKeyValue(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setRotateTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={submitting}>
              Update key
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove provider connection?"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.name}" and its credential? Agents linked to this provider will be detached.`
            : ''
        }
        confirmLabel="Remove"
        onConfirm={() => {
          if (deleteTarget) void handleDelete(deleteTarget);
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};
