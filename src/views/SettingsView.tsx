import React, { useEffect, useState } from 'react';
import { BookOpen, Moon, Plus, Server, ShieldCheck, Sun } from 'lucide-react';
import { apiFetch, formatRelativeTime } from '../lib/api';
import { BRAND } from '../shared/brand';
import type { Workspace } from '../shared/types';
import { Button, FieldLabel, Input } from '../components/ui/Primitives';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface SettingsViewProps {
  protectedMode?: boolean;
  securityFirst?: boolean;
  mode: 'settings' | 'docs';
  theme: 'light' | 'dark';
  onSetTheme: (theme: 'light' | 'dark') => void;
  workspaces: Workspace[];
  activeWorkspaceId: string;
  onSelectWorkspace: (id: string) => void;
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', msg: string) => void;
}

interface AuditEntry {
  id: string;
  action: string;
  detail: string;
  timestamp: string;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  protectedMode,
  securityFirst,
  mode,
  theme,
  onSetTheme,
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  onRefresh,
  onToast,
}) => {
  const [wsName, setWsName] = useState('');
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);

  useEffect(() => {
    if (securityFirst)
      document.getElementById('security-notes')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    if (mode === 'settings') {
      void apiFetch<{ logs: AuditEntry[] }>('/audit-logs')
        .then((res) => setAuditLogs(res.logs))
        .catch(() => {});
    }
  }, [mode, activeWorkspaceId]);

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsName.trim()) return;
    try {
      const res = await apiFetch<{ workspace: Workspace }>('/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name: wsName.trim() }),
      });
      await onRefresh();
      onSelectWorkspace(res.workspace.id);
      setWsName('');
      onToast('success', `Switched to workspace "${res.workspace.name}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create workspace.');
    }
  };

  if (mode === 'docs') {
    return (
      <div className="space-y-6 max-w-3xl">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Documentation & self-hosting
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Run {BRAND.name} on your own machine. The project supplies the software and provider connectors.
            You supply the host, model and credentials.
          </p>
        </div>

        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <Server className="w-4 h-4 text-blue-600" />
            Quick self-hosted launch (Docker Compose)
          </h2>
          <pre className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs overflow-x-auto leading-relaxed">
            {`npm run setup
# Set OPENAGENT_ADMIN_PASSCODE in .env
# Keep OPENAGENT_ENCRYPTION_KEY private and backed up
docker compose up --build -d`}
          </pre>
        </section>

        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-blue-600" />
            First provider setup (BYOK)
          </h2>
          <ol className="text-sm text-slate-600 dark:text-slate-300 space-y-2 list-decimal pl-5 leading-relaxed">
            <li>
              Open <strong>Model Providers</strong> from the left navigation.
            </li>
            <li>
              Choose OpenAI, Anthropic, Google Gemini, xAI, OpenRouter, Groq, DeepSeek, Mistral, Ollama, or a
              custom OpenAI-compatible URL.
            </li>
            <li>Enter your API key (or leave blank for local Ollama) and save.</li>
            <li>
              Click <strong>Test connection</strong> to perform a genuine request and discover models.
            </li>
          </ol>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            External AI providers charge your account directly for API usage. For zero-cost local inference,
            run Ollama on your host machine.
          </p>
        </section>

        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <span id="security-notes" className="scroll-mt-28" />
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Security and mobile installation
          </h2>
          <ul className="text-sm text-slate-600 dark:text-slate-300 space-y-2 list-disc pl-5 leading-relaxed">
            <li>
              Saved provider keys use server-side encryption. Session keys expire on restart. This
              installation has one owner. Workspaces share access.
            </li>
            <li>
              Outbound HTTP, webhook, and MCP requests block loopback, private RFC1918, and cloud metadata
              addresses by default.
            </li>
            <li>Host shell execution is permanently disabled.</li>
            <li>
              Use a private HTTPS address on your phone and choose Install App. Keep your server running and
              require a passcode for remote access.
            </li>
          </ul>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">Settings</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage appearance, workspaces, PWA installation, and workspace audit logs.
        </p>
      </div>

      <section className="rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 p-5 text-sm space-y-3">
        <h2 className="font-semibold flex gap-2 items-center">
          <Server size={17} /> Your self-hosted server
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <code className="break-all text-xs">{window.location.origin}</code>
          <span className="text-xs font-medium">
            {protectedMode ? 'Passcode protected' : 'Local mode · no passcode'}
          </span>
        </div>
        <p className="text-sm leading-relaxed">
          This installation holds your agents, credentials and history. You manage hosting and backups. Each
          independent user should run their own copy.
        </p>
        <p className="text-xs leading-relaxed">
          Share the source ZIP or repository. Keep your server address, passcode, .env file and data folder
          private.
        </p>
      </section>
      {/* Appearance */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Theme</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Light mode is the default bright studio surface; toggle dark mode anytime.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => onSetTheme('light')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              theme === 'light' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            Light
          </button>
          <button
            type="button"
            onClick={() => onSetTheme('dark')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              theme === 'dark' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-500'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            Dark
          </button>
        </div>
      </div>

      {/* Workspaces */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Workspaces</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Group agents, providers, tools, knowledge and run history. Anyone with access to this studio can
            switch workspaces.
          </p>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {workspaces.map((ws) => (
            <div key={ws.id} className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{ws.name}</div>
                <div className="text-xs text-slate-400 font-mono">{ws.id}</div>
              </div>
              {ws.id === activeWorkspaceId ? (
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Active</span>
              ) : (
                <Button variant="secondary" size="sm" onClick={() => onSelectWorkspace(ws.id)}>
                  Switch
                </Button>
              )}
            </div>
          ))}
        </div>
        <form
          onSubmit={(e) => void handleCreateWorkspace(e)}
          className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800"
        >
          <Input
            placeholder="New workspace name..."
            value={wsName}
            onChange={(e) => setWsName(e.target.value)}
            aria-label="New workspace name"
          />
          <Button variant="primary" type="submit" disabled={!wsName.trim()}>
            <Plus className="w-4 h-4" />
            Create
          </Button>
        </form>
      </div>

      {/* PWA */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Installable app (PWA)</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Add Veylopic Studio to your desktop or mobile home screen.
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* Audit Log */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <FieldLabel label="Recent workspace audit events" />
        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-500">No audit events recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
            {auditLogs.map((l) => (
              <div key={l.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                <span className="text-slate-700 dark:text-slate-300">
                  <span className="font-mono text-slate-400 mr-2">{l.action}</span>
                  {l.detail}
                </span>
                <span className="text-slate-400 shrink-0 tabular-nums">
                  {formatRelativeTime(l.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
