import React, { useMemo, useState } from 'react';
import {
  Blocks,
  Braces,
  Calculator,
  Check,
  Clock,
  Database,
  Download,
  FileCode2,
  FileJson,
  FileText,
  GitBranch,
  Globe,
  MessageSquare,
  Play,
  Plug,
  Plus,
  Puzzle,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  Webhook,
} from 'lucide-react';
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
import { apiFetch, formatDuration } from '../lib/api';
import {
  PLUGIN_CATEGORIES,
  type PluginAction,
  type PluginAuthType,
  type PluginCategory,
  type PluginConnectionType,
  type PluginDefinition,
} from '../shared/plugins';

interface PluginsViewProps {
  plugins: PluginDefinition[];
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', msg: string) => void;
}

const ICON_OPTIONS = [
  { key: 'plug', label: 'Plug' },
  { key: 'globe', label: 'Globe' },
  { key: 'blocks', label: 'Blocks' },
  { key: 'database', label: 'Database' },
  { key: 'webhook', label: 'Webhook' },
  { key: 'braces', label: 'Code / JSON' },
  { key: 'git-branch', label: 'Git' },
  { key: 'calculator', label: 'Calculator' },
  { key: 'file-text', label: 'Documents' },
  { key: 'file-code', label: 'OpenAPI' },
  { key: 'clock', label: 'Clock' },
  { key: 'message-square', label: 'Channel' },
];

const ACCENTS = ['#3767F5', '#39C9E8', '#9B8AFB', '#0D9488', '#F59E0B', '#EC4899', '#111827'];

export function renderPluginIcon(key: string, cls = 'w-5 h-5') {
  switch (key) {
    case 'calculator':
      return <Calculator className={cls} />;
    case 'file-text':
      return <FileText className={cls} />;
    case 'braces':
      return <Braces className={cls} />;
    case 'clock':
      return <Clock className={cls} />;
    case 'globe':
      return <Globe className={cls} />;
    case 'blocks':
      return <Blocks className={cls} />;
    case 'git-branch':
      return <GitBranch className={cls} />;
    case 'webhook':
      return <Webhook className={cls} />;
    case 'database':
      return <Database className={cls} />;
    case 'message-square':
      return <MessageSquare className={cls} />;
    case 'file-code':
      return <FileCode2 className={cls} />;
    case 'plug':
    default:
      return <Plug className={cls} />;
  }
}

export const PluginsView: React.FC<PluginsViewProps> = ({ plugins, onRefresh, onToast }) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | PluginCategory>('all');
  const [tab, setTab] = useState<'all' | 'installed' | 'custom'>('all');

  const [detailPlugin, setDetailPlugin] = useState<PluginDefinition | null>(null);
  const [configEndpoint, setConfigEndpoint] = useState('');
  const [configSecret, setConfigSecret] = useState('');
  const [testingId, setTestingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PluginDefinition | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importJson, setImportJson] = useState('');

  // 7-step Create Plugin Wizard
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [wName, setWName] = useState('');
  const [wDesc, setWDesc] = useState('');
  const [wIcon, setWIcon] = useState('plug');
  const [wColor, setWColor] = useState(ACCENTS[0]);
  const [wCategory, setWCategory] = useState<PluginCategory>('api_integrations');
  const [wVersion, setWVersion] = useState('1.0.0');
  const [wAuthor, setWAuthor] = useState('Workspace Author');
  const [wConnType, setWConnType] = useState<PluginConnectionType>('rest_api');
  const [wEndpoint, setWEndpoint] = useState('');
  const [wAuthType, setWAuthType] = useState<PluginAuthType>('none');
  const [wHeaderName, setWHeaderName] = useState('Authorization');
  const [wSecret, setWSecret] = useState('');
  const [wActions, setWActions] = useState<PluginAction[]>([
    {
      id: 'act_1',
      name: 'fetch_status',
      description: 'Execute the primary plugin action against the configured endpoint.',
      method: 'GET',
      path: '/status',
      inputSchema: { type: 'object', properties: {} },
      outputDescription: 'JSON response payload.',
    },
  ]);
  const [wPermissions, setWPermissions] = useState<string[]>([
    'Send outbound HTTPS requests only to the configured endpoint',
    'Keep authentication tokens strictly server-side',
  ]);
  const [wNewPerm, setWNewPerm] = useState('');
  const [wRequireApproval, setWRequireApproval] = useState(true);
  const [wCreating, setWCreating] = useState(false);

  const filtered = useMemo(() => {
    return plugins.filter((p) => {
      if (tab === 'installed' && !p.installed) return false;
      if (tab === 'custom' && p.source !== 'user_created') return false;
      if (category !== 'all' && p.category !== category) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.author.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [plugins, tab, category, search]);

  const openDetail = (plugin: PluginDefinition) => {
    setDetailPlugin(plugin);
    setConfigEndpoint(plugin.endpointUrl);
    setConfigSecret('');
  };

  const handleToggleInstall = async (p: PluginDefinition, installed: boolean) => {
    try {
      await apiFetch(`/plugins/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ installed, enabled: installed }),
      });
      await onRefresh();
      if (detailPlugin?.id === p.id) {
        setDetailPlugin((prev) => (prev ? { ...prev, installed, enabled: installed } : null));
      }
      onToast('success', installed ? `Installed "${p.name}".` : `Uninstalled "${p.name}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleToggleEnabled = async (p: PluginDefinition) => {
    try {
      const next = !p.enabled;
      await apiFetch(`/plugins/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: next }),
      });
      await onRefresh();
      if (detailPlugin?.id === p.id) {
        setDetailPlugin((prev) => (prev ? { ...prev, enabled: next } : null));
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to toggle plugin.');
    }
  };

  const handleSaveConfig = async () => {
    if (!detailPlugin) return;
    try {
      const res = await apiFetch<{ plugin: PluginDefinition }>(`/plugins/${detailPlugin.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          endpointUrl: configEndpoint.trim(),
          ...(configSecret.trim() ? { secretValue: configSecret.trim() } : {}),
        }),
      });
      await onRefresh();
      setDetailPlugin(res.plugin);
      setConfigSecret('');
      onToast('success', `Saved configuration for "${detailPlugin.name}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save plugin configuration.');
    }
  };

  const handleTest = async (p: PluginDefinition) => {
    setTestingId(p.id);
    try {
      const res = await apiFetch<{ ok: boolean; message: string; durationMs: number; plugin: PluginDefinition }>(
        `/plugins/${p.id}/test`,
        { method: 'POST', body: JSON.stringify({}) },
      );
      await onRefresh();
      if (detailPlugin?.id === p.id) setDetailPlugin(res.plugin);
      onToast(res.ok ? 'success' : 'error', `${res.message} (${formatDuration(res.durationMs)})`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Plugin test failed.');
    } finally {
      setTestingId(null);
    }
  };

  const handleExport = async (p: PluginDefinition) => {
    try {
      const manifest = await apiFetch<Record<string, unknown>>(`/plugins/${p.id}/export`);
      const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${p.slug}.plugin.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('success', `Exported "${p.name}" manifest (no secrets included).`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsed = JSON.parse(importJson);
      const res = await apiFetch<{ plugin: PluginDefinition }>('/plugins/import', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      await onRefresh();
      setImportOpen(false);
      setImportJson('');
      onToast('success', `Imported plugin "${res.plugin.name}". Review permissions before enabling.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Invalid plugin manifest JSON.');
    }
  };

  const handleCreateWizard = async () => {
    setWCreating(true);
    try {
      const res = await apiFetch<{ plugin: PluginDefinition }>('/plugins', {
        method: 'POST',
        body: JSON.stringify({
          name: wName.trim(),
          description: wDesc.trim(),
          iconKey: wIcon,
          accentColor: wColor,
          category: wCategory,
          version: wVersion.trim(),
          author: wAuthor.trim() || 'Workspace Author',
          connectionType: wConnType,
          authType: wAuthType,
          endpointUrl: wEndpoint.trim(),
          authHeaderName: wHeaderName.trim() || 'Authorization',
          secretValue: wSecret.trim(),
          permissions: wPermissions,
          actions: wActions,
          requiresApproval: wRequireApproval,
          installed: true,
          enabled: true,
        }),
      });
      await onRefresh();
      setWizardOpen(false);
      setStep(1);
      setWName('');
      setWDesc('');
      setWEndpoint('');
      setWSecret('');
      onToast('success', `Created & installed "${res.plugin.name}" v${res.plugin.version}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not create plugin.');
    } finally {
      setWCreating(false);
    }
  };

  const handleDelete = async (p: PluginDefinition) => {
    try {
      await apiFetch(`/plugins/${p.id}`, { method: 'DELETE' });
      await onRefresh();
      if (detailPlugin?.id === p.id) setDetailPlugin(null);
      onToast('success', `Removed "${p.name}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not delete plugin.');
    }
  };

  const WIZARD_STEPS = [
    'Basic Info',
    'Connection',
    'Auth',
    'Actions',
    'Permissions',
    'Review',
    'Save & Install',
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827] dark:text-slate-50">
            Plugin Marketplace
          </h1>
          <p className="mt-1 text-sm text-[#667085] dark:text-slate-400">
            Install verified local utilities, configure MCP or REST bridges, or build your own versioned plugins. No arbitrary server-side code execution.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <Button variant="secondary" onClick={() => setImportOpen(true)}>
            <FileJson className="w-4 h-4" />
            Import manifest
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setStep(1);
              setWizardOpen(true);
            }}
          >
            <Plus className="w-4 h-4" />
            Create Plugin
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              placeholder="Search plugins by name, author, or capability..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EEF5FF] dark:bg-slate-800/80 self-start">
            {[
              { id: 'all', label: `All (${plugins.length})` },
              { id: 'installed', label: `Installed (${plugins.filter((p) => p.installed).length})` },
              { id: 'custom', label: `Custom (${plugins.filter((p) => p.source === 'user_created').length})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-white dark:bg-slate-900 text-[#111827] dark:text-white shadow-xs'
                    : 'text-[#667085] dark:text-slate-400 hover:text-[#111827] dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
              category === 'all'
                ? 'bg-[#3767F5] text-white border-[#3767F5]'
                : 'bg-white dark:bg-slate-900 text-[#667085] dark:text-slate-300 border-[#E8EDF5] dark:border-slate-800 hover:border-[#3767F5]/40'
            }`}
          >
            All Categories
          </button>
          {PLUGIN_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                category === c.id
                  ? 'bg-[#3767F5] text-white border-[#3767F5]'
                  : 'bg-white dark:bg-slate-900 text-[#667085] dark:text-slate-300 border-[#E8EDF5] dark:border-slate-800 hover:border-[#3767F5]/40'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Plugin Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Puzzle className="w-5 h-5" />}
          title="No matching plugins"
          description="Try another category or create your own custom plugin manifest."
          action={
            <Button variant="primary" size="sm" onClick={() => setWizardOpen(true)}>
              Create Plugin
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((p) => {
            const catLabel = PLUGIN_CATEGORIES.find((c) => c.id === p.category)?.label ?? p.category;
            return (
              <div
                key={p.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 p-5 flex flex-col justify-between gap-4 hover:border-[#3767F5]/40 hover:shadow-[0_16px_38px_-24px_rgba(55,103,245,0.22)] transition-all"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: p.accentColor }}
                      >
                        {renderPluginIcon(p.iconKey, 'w-5 h-5')}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[#111827] dark:text-slate-50 truncate">
                          {p.name}
                        </h3>
                        <div className="text-[11px] text-[#667085] dark:text-slate-400 truncate">
                          {catLabel} · v{p.version} · {p.author}
                        </div>
                      </div>
                    </div>
                    {p.installed && (
                      <StatusLabel status={p.lastTestStatus === 'passed' ? 'passed' : p.enabled ? 'active' : 'disabled'} />
                    )}
                  </div>

                  <p className="text-xs text-[#667085] dark:text-slate-300 leading-relaxed line-clamp-2">
                    {p.description}
                  </p>

                  <div className="text-[11px] text-[#667085] dark:text-slate-400 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#3767F5] shrink-0" />
                    <span className="truncate">{p.permissions[0] || 'Explicitly scoped actions'}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E8EDF5] dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {p.installed ? (
                      <Button variant="secondary" size="sm" onClick={() => openDetail(p)}>
                        <Settings2 className="w-3.5 h-3.5" />
                        Configure
                      </Button>
                    ) : (
                      <Button variant="primary" size="sm" onClick={() => void handleToggleInstall(p, true)}>
                        Install
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={testingId === p.id}
                      onClick={() => void handleTest(p)}
                    >
                      <Play className="w-3.5 h-3.5" />
                      Test
                    </Button>
                  </div>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => void handleExport(p)}
                      aria-label={`Export ${p.name}`}
                      title="Export manifest JSON"
                      className="p-1.5 rounded-lg text-[#667085] hover:text-[#111827] dark:hover:text-white hover:bg-[#F8FAFF] dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    {p.source !== 'official_local' && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        aria-label={`Remove ${p.name}`}
                        title="Remove plugin"
                        className="p-1.5 rounded-lg text-[#667085] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Plugin Detail & Configure Modal */}
      <Modal
        open={Boolean(detailPlugin)}
        onClose={() => setDetailPlugin(null)}
        title={detailPlugin?.name ?? 'Plugin details'}
        description={
          detailPlugin ? `v${detailPlugin.version} · By ${detailPlugin.author} · ${detailPlugin.connectionType}` : undefined
        }
        maxWidth="max-w-xl"
      >
        {detailPlugin && (
          <div className="space-y-5">
            <p className="text-sm text-[#667085] dark:text-slate-300 leading-relaxed">
              {detailPlugin.description}
            </p>

            {/* Permissions */}
            <div className="rounded-xl bg-[#F8FAFF] dark:bg-slate-800/60 border border-[#E8EDF5] dark:border-slate-800 p-4 space-y-2">
              <div className="text-xs font-semibold text-[#111827] dark:text-slate-100 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#3767F5]" />
                Declared permissions
              </div>
              <ul className="space-y-1.5 text-xs text-[#667085] dark:text-slate-300">
                {detailPlugin.permissions.map((perm) => (
                  <li key={perm} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    {perm}
                  </li>
                ))}
              </ul>
            </div>

            {/* Connection Config (if remote) */}
            {detailPlugin.connectionType !== 'builtin_adapter' && (
              <div className="space-y-3">
                <div>
                  <FieldLabel htmlFor="plg-url" label="Endpoint URL (HTTPS public host)" />
                  <Input
                    id="plg-url"
                    type="url"
                    placeholder="https://api.example.com"
                    value={configEndpoint}
                    onChange={(e) => setConfigEndpoint(e.target.value)}
                  />
                </div>
                {detailPlugin.authType !== 'none' && (
                  <div>
                    <FieldLabel
                      htmlFor="plg-secret"
                      label={`Credential (${detailPlugin.authHeaderName})`}
                      hint={`Current status: ${detailPlugin.maskedSecret}`}
                    />
                    <Input
                      id="plg-secret"
                      type="password"
                      autoComplete="off"
                      placeholder="Paste token to update (session-only server RAM)"
                      value={configSecret}
                      onChange={(e) => setConfigSecret(e.target.value)}
                    />
                  </div>
                )}
                <Button variant="secondary" size="sm" onClick={() => void handleSaveConfig()}>
                  Save connection settings
                </Button>
              </div>
            )}

            {/* Actions list */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#111827] dark:text-slate-100">
                Actions ({detailPlugin.actions.length})
              </div>
              <div className="divide-y divide-[#E8EDF5] dark:divide-slate-800 border border-[#E8EDF5] dark:border-slate-800 rounded-xl overflow-hidden">
                {detailPlugin.actions.map((act) => (
                  <div key={act.id} className="p-3 text-xs">
                    <div className="font-mono font-semibold text-[#111827] dark:text-slate-100">
                      {act.name} {act.method ? `· ${act.method} ${act.path ?? ''}` : ''}
                    </div>
                    <div className="text-[#667085] dark:text-slate-400 mt-0.5">{act.description}</div>
                  </div>
                ))}
              </div>
            </div>

            {detailPlugin.lastTestMessage && (
              <div className="text-xs rounded-lg p-3 bg-[#F8FAFF] dark:bg-slate-800 border border-[#E8EDF5] dark:border-slate-700 text-[#111827] dark:text-slate-200">
                Last test: {detailPlugin.lastTestMessage}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E8EDF5] dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Button
                  variant={detailPlugin.enabled ? 'secondary' : 'primary'}
                  size="sm"
                  onClick={() => void handleToggleEnabled(detailPlugin)}
                >
                  {detailPlugin.enabled ? 'Disable' : 'Enable'}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={testingId === detailPlugin.id}
                  onClick={() => void handleTest(detailPlugin)}
                >
                  <Play className="w-3.5 h-3.5" />
                  Test plugin
                </Button>
              </div>
              {detailPlugin.source !== 'official_local' && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleToggleInstall(detailPlugin, false)}
                >
                  Uninstall
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* 7-Step Create Plugin Wizard */}
      <Modal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        title="Create Custom Plugin"
        description={`Step ${step} of 7 — ${WIZARD_STEPS[step - 1]}`}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-5">
          {/* Stepper */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {WIZARD_STEPS.map((label, i) => {
              const n = i + 1;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setStep(n)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    step === n
                      ? 'bg-[#3767F5] text-white'
                      : n < step
                        ? 'bg-[#EEF5FF] dark:bg-blue-950/60 text-[#3767F5] dark:text-[#7BA2FF]'
                        : 'text-[#667085] dark:text-slate-400 hover:bg-[#F8FAFF] dark:hover:bg-slate-800'
                  }`}
                >
                  {n}. {label}
                </button>
              );
            })}
          </div>

          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="w-name" label="Plugin name" />
                  <Input id="w-name" placeholder="e.g. Linear Issue Sync" value={wName} onChange={(e) => setWName(e.target.value)} />
                </div>
                <div>
                  <FieldLabel htmlFor="w-ver" label="Semantic version" />
                  <Input id="w-ver" placeholder="1.0.0" value={wVersion} onChange={(e) => setWVersion(e.target.value)} />
                </div>
              </div>
              <div>
                <FieldLabel htmlFor="w-desc" label="Description" />
                <Textarea id="w-desc" rows={2} placeholder="Describe what this plugin enables agents to do..." value={wDesc} onChange={(e) => setWDesc(e.target.value)} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="w-cat" label="Category" />
                  <Select id="w-cat" value={wCategory} onChange={(e) => setWCategory(e.target.value as PluginCategory)}>
                    {PLUGIN_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </Select>
                </div>
                <div>
                  <FieldLabel htmlFor="w-icon" label="Icon" />
                  <Select id="w-icon" value={wIcon} onChange={(e) => setWIcon(e.target.value)}>
                    {ICON_OPTIONS.map((i) => (
                      <option key={i.key} value={i.key}>{i.label}</option>
                    ))}
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="w-author" label="Author" />
                  <Input id="w-author" value={wAuthor} onChange={(e) => setWAuthor(e.target.value)} />
                </div>
                <div>
                  <FieldLabel label="Accent color" />
                  <div className="flex items-center gap-2 py-1.5">
                    {ACCENTS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setWColor(c)}
                        aria-label={`Select color ${c}`}
                        className={`w-6 h-6 rounded-full cursor-pointer ${wColor === c ? 'ring-2 ring-offset-2 ring-[#3767F5]' : ''}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { id: 'mcp_server', title: 'MCP Server', desc: 'Remote Streamable HTTP server' },
                  { id: 'rest_api', title: 'REST API', desc: 'Public HTTPS REST endpoints' },
                  { id: 'openapi_spec', title: 'OpenAPI Specification', desc: 'Schema-driven API wrapper' },
                  { id: 'webhook', title: 'Webhook', desc: 'Outbound JSON event trigger' },
                  { id: 'custom_tool_adapter', title: 'Custom Tool Adapter', desc: 'Constrained declarative adapter (no arbitrary server JS)' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setWConnType(opt.id as PluginConnectionType)}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      wConnType === opt.id
                        ? 'border-[#3767F5] bg-[#EEF5FF]/60 dark:bg-blue-950/30'
                        : 'border-[#E8EDF5] dark:border-slate-800 hover:border-[#3767F5]/40'
                    }`}
                  >
                    <div className="text-sm font-semibold text-[#111827] dark:text-slate-100">{opt.title}</div>
                    <div className="text-xs text-[#667085] dark:text-slate-400 mt-0.5">{opt.desc}</div>
                  </button>
                ))}
              </div>
              <div>
                <FieldLabel htmlFor="w-endpoint" label="Endpoint base URL" hint="Must be a public http(s):// host. Private/metadata IPs are blocked." />
                <Input id="w-endpoint" type="url" placeholder="https://api.example.com" value={wEndpoint} onChange={(e) => setWEndpoint(e.target.value)} />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <FieldLabel htmlFor="w-auth" label="Authentication mode" />
              <Select id="w-auth" value={wAuthType} onChange={(e) => setWAuthType(e.target.value as PluginAuthType)}>
                <option value="none">None (public endpoint)</option>
                <option value="bearer_token">Bearer Token</option>
                <option value="api_key">API Key Header</option>
                <option value="oauth_configured">Configured OAuth flow (external token)</option>
              </Select>
              {wAuthType !== 'none' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel htmlFor="w-hdr" label="Header name" />
                    <Input id="w-hdr" value={wHeaderName} onChange={(e) => setWHeaderName(e.target.value)} placeholder="Authorization" />
                  </div>
                  <div>
                    <FieldLabel htmlFor="w-sec" label="Token / API key (optional now)" hint="Kept strictly server-side in memory." />
                    <Input id="w-sec" type="password" autoComplete="off" value={wSecret} onChange={(e) => setWSecret(e.target.value)} />
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              {wActions.map((act, idx) => (
                <div key={act.id} className="rounded-xl border border-[#E8EDF5] dark:border-slate-800 p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <FieldLabel label="Action identifier" />
                      <Input
                        value={act.name}
                        onChange={(e) =>
                          setWActions((prev) => prev.map((a, i) => (i === idx ? { ...a, name: e.target.value } : a)))
                        }
                      />
                    </div>
                    <div>
                      <FieldLabel label="Method" />
                      <Select
                        value={act.method ?? 'GET'}
                        onChange={(e) =>
                          setWActions((prev) =>
                            prev.map((a, i) => (i === idx ? { ...a, method: e.target.value as PluginAction['method'] } : a)),
                          )
                        }
                      >
                        <option value="GET">GET</option>
                        <option value="POST">POST</option>
                        <option value="PUT">PUT</option>
                        <option value="PATCH">PATCH</option>
                        <option value="DELETE">DELETE</option>
                      </Select>
                    </div>
                  </div>
                  <Input
                    placeholder="Action description"
                    value={act.description}
                    onChange={(e) =>
                      setWActions((prev) => prev.map((a, i) => (i === idx ? { ...a, description: e.target.value } : a)))
                    }
                  />
                  <div className="flex items-center justify-between gap-2">
                    <Input
                      placeholder="/v1/path"
                      className="font-mono text-xs"
                      value={act.path ?? ''}
                      onChange={(e) =>
                        setWActions((prev) => prev.map((a, i) => (i === idx ? { ...a, path: e.target.value } : a)))
                      }
                    />
                    {wActions.length > 1 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setWActions((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setWActions((prev) => [
                    ...prev,
                    {
                      id: `act_${Date.now()}`,
                      name: `action_${prev.length + 1}`,
                      description: 'Describe what this action does.',
                      method: 'POST',
                      path: '/run',
                      inputSchema: { type: 'object', properties: {} },
                      outputDescription: 'JSON response payload.',
                    },
                  ])
                }
              >
                <Plus className="w-3.5 h-3.5" />
                Add action
              </Button>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <p className="text-xs text-[#667085] dark:text-slate-400">
                Declare every resource this plugin accesses so operators can review permissions before enabling it.
              </p>
              <div className="space-y-2">
                {wPermissions.map((perm, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 rounded-lg bg-[#F8FAFF] dark:bg-slate-800/60 border border-[#E8EDF5] dark:border-slate-800 px-3 py-2 text-xs">
                    <span>{perm}</span>
                    <button
                      type="button"
                      onClick={() => setWPermissions((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[#667085] hover:text-red-600 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Add permission disclosure..."
                  value={wNewPerm}
                  onChange={(e) => setWNewPerm(e.target.value)}
                />
                <Button
                  variant="secondary"
                  onClick={() => {
                    if (wNewPerm.trim()) {
                      setWPermissions((p) => [...p, wNewPerm.trim()]);
                      setWNewPerm('');
                    }
                  }}
                >
                  Add
                </Button>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#111827] dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wRequireApproval}
                  onChange={(e) => setWRequireApproval(e.target.checked)}
                  className="rounded border-slate-300 text-[#3767F5]"
                />
                Require operator approval before invoking plugin actions
              </label>
            </div>
          )}

          {step === 6 && (
            <div className="rounded-xl bg-[#F8FAFF] dark:bg-slate-800/60 border border-[#E8EDF5] dark:border-slate-800 p-4 space-y-2 text-xs">
              <div className="font-semibold text-[#111827] dark:text-slate-50">Manifest validation preview</div>
              <div>Name: <strong>{wName || '(missing)'}</strong> · v{wVersion}</div>
              <div>Connection: <span className="font-mono">{wConnType}</span> · {wEndpoint || 'No URL configured yet'}</div>
              <div>Auth: <span className="font-mono">{wAuthType}</span></div>
              <div>Actions defined: {wActions.length}</div>
              <div>Sandbox rule: Arbitrary server-side JS execution is disabled; only declared HTTP/MCP actions are allowed.</div>
            </div>
          )}

          {step === 7 && (
            <div className="text-center py-4 space-y-3">
              <div className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center text-white" style={{ backgroundColor: wColor }}>
                {renderPluginIcon(wIcon, 'w-6 h-6')}
              </div>
              <h3 className="text-base font-semibold text-[#111827] dark:text-slate-50">
                Ready to install {wName || 'Custom Plugin'}
              </h3>
              <p className="text-xs text-[#667085] dark:text-slate-400 max-w-md mx-auto">
                Click Save & Install to register this versioned manifest (`manifestVersion: 1.0`) in your workspace. You can run a live connectivity test anytime from the Marketplace.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-[#E8EDF5] dark:border-slate-800">
            <Button variant="secondary" disabled={step === 1} onClick={() => setStep((s) => Math.max(1, s - 1))}>
              Back
            </Button>
            {step < 7 ? (
              <Button variant="primary" onClick={() => setStep((s) => Math.min(7, s + 1))}>
                Continue
              </Button>
            ) : (
              <Button variant="primary" loading={wCreating} disabled={!wName.trim() || !wDesc.trim()} onClick={() => void handleCreateWizard()}>
                Save & Install Plugin
              </Button>
            )}
          </div>
        </div>
      </Modal>

      {/* Import Manifest Modal */}
      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Import plugin manifest JSON" maxWidth="max-w-lg">
        <form onSubmit={(e) => void handleImport(e)} className="space-y-4">
          <FieldLabel htmlFor="plg-imp" label="Paste manifest v1.0 JSON" hint="Exported manifests never include secrets." />
          <Textarea
            id="plg-imp"
            rows={8}
            className="font-mono text-xs"
            placeholder='{"manifestVersion":"1.0","kind":"openagent.plugin",...}'
            value={importJson}
            onChange={(e) => setImportJson(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setImportOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Import plugin</Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove plugin?"
        description={deleteTarget ? `Permanently delete "${deleteTarget.name}" from this workspace?` : ''}
        confirmLabel="Remove"
        onConfirm={() => {
          if (deleteTarget) void handleDelete(deleteTarget);
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};
