import { apiFetch as fetchRunDetail } from '../lib/api';
import React, { useMemo, useState } from 'react';
import { Copy, Download, History, Play, Search } from 'lucide-react';
import { formatDuration, formatRelativeTime } from '../lib/api';
import type { Agent, AgentRun } from '../shared/types';
import { Button, EmptyState, Input, Modal, Select, StatusLabel } from '../components/ui/Primitives';

interface HistoryViewProps {
  runs: AgentRun[];
  agents: Agent[];
  initialRunId?: string | null;
  onOpenPlayground: (agentId: string) => void;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', msg: string) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  runs,
  agents,
  initialRunId,
  onOpenPlayground,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [agentFilter, setAgentFilter] = useState('all');
  const [selectedId, select] = useState(initialRunId);
  const [recent, refresh] = useState(runs);
  const [detail, setDetail] = useState<AgentRun | null>(null);
  const [syncError, setSyncError] = useState(false);
  React.useEffect(() => refresh(runs), [runs]);
  React.useEffect(() => {
    select(initialRunId);
  }, [initialRunId]);
  React.useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function poll() {
      if (!document.hidden) {
        try {
          if (selectedId) {
            const res = await fetchRunDetail<{ run: AgentRun }>('/runs/' + encodeURIComponent(selectedId), {
              signal: controller.signal,
            });
            if (!controller.signal.aborted) setDetail(res.run);
          } else {
            const res = await fetchRunDetail<{ runs: AgentRun[] }>('/runs', { signal: controller.signal });
            if (!controller.signal.aborted) refresh(res.runs);
          }
          setSyncError(false);
        } catch {
          if (!controller.signal.aborted) setSyncError(true);
        }
      }
      if (!controller.signal.aborted) timer = window.setTimeout(poll, selectedId ? 2500 : 8000);
    }
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [selectedId]);
  const selectedRun =
    detail && detail.id === selectedId ? detail : (recent.find((r) => r.id === selectedId) ?? null);
  const setSelectedRun = (run: AgentRun | null) => {
    setDetail(run);
    select(run?.id ?? null);
  };
  const filtered = useMemo(() => {
    return recent.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (agentFilter !== 'all' && r.agentId !== agentFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          r.id.toLowerCase().includes(q) ||
          r.agentName.toLowerCase().includes(q) ||
          r.input.toLowerCase().includes(q) ||
          r.modelName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [recent, search, statusFilter, agentFilter]);

  const [deciding, setDeciding] = useState(false);
  async function decide(run: AgentRun, invocationId: string, approved: boolean) {
    setDeciding(true);
    try {
      const result = await fetchRunDetail<{ ok: boolean }>(
        '/runs/' + encodeURIComponent(run.id) + '/approve',
        { method: 'POST', body: JSON.stringify({ invocationId, approved }) },
      );
      if (!result.ok) throw new Error('The request is no longer pending.');
      onToast('info', approved ? 'Tool approved.' : 'Tool denied.');
      const update = await fetchRunDetail<{ run: AgentRun }>('/runs/' + encodeURIComponent(run.id));
      setDetail(update.run);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setDeciding(false);
    }
  }
  const handleExportRun = (run: AgentRun) => {
    const blob = new Blob([JSON.stringify(run, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${run.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('success', `Exported run ${run.id}.`);
  };

  return (
    <div className="space-y-6">
      {syncError && (
        <p role="alert">
          Unable to refresh history.{' '}
          <button className="underline" onClick={() => setSelectedRun(null)}>
            Back to list
          </button>
        </p>
      )}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          Execution history
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Inspect the latest 100 runs, tool calls, reported token usage and errors.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            placeholder="Search by run ID, agent, model, or input..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          aria-label="Filter by agent"
          value={agentFilter}
          onChange={(e) => setAgentFilter(e.target.value)}
          className="w-full md:w-48"
        >
          <option value="all">All agents</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full md:w-44"
        >
          <option value="all">All statuses</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
          <option value="cancelled">Cancelled</option>
          <option value="running">Running</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<History className="w-5 h-5" />}
          title={runs.length === 0 ? 'No execution history yet' : 'No runs match your filters'}
          description="Every agent execution from the Playground, Workflows, or Test Suite is logged here with full timelines."
        />
      ) : (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 text-left">
                <th className="px-4 py-3 font-medium">Run ID</th>
                <th className="px-4 py-3 font-medium">Agent</th>
                <th className="px-4 py-3 font-medium">Model</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Duration</th>
                <th className="px-4 py-3 font-medium text-right">Tokens</th>
                <th className="px-4 py-3 font-medium">Started</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((run) => (
                <tr
                  key={run.id}
                  onClick={() => setSelectedRun(run)}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <td className="px-4 py-3 font-mono text-xs text-blue-600 dark:text-blue-400">{run.id}</td>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                    {run.agentName}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{run.modelName}</td>
                  <td className="px-4 py-3">
                    <StatusLabel status={run.status} />
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    {formatDuration(run.durationMs)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    {run.usage?.totalTokens ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatRelativeTime(run.startedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(selectedRun)}
        onClose={() => setSelectedRun(null)}
        title={`Run ${selectedRun?.id ?? ''}`}
        description={
          selectedRun
            ? `${selectedRun.agentName} (v${selectedRun.agentVersion}) · ${selectedRun.providerLabel} · ${selectedRun.modelName}`
            : ''
        }
        maxWidth="max-w-2xl"
      >
        {selectedRun && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3 text-xs">
                <StatusLabel status={selectedRun.status} />
                <span className="text-slate-500 font-mono tabular-nums">
                  {formatDuration(selectedRun.durationMs)}
                </span>
                <span className="text-slate-500 tabular-nums">
                  {selectedRun.usage?.totalTokens != null
                    ? `${selectedRun.usage.totalTokens} tokens`
                    : 'Tokens unavailable'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    if (!navigator.clipboard) {
                      onToast('warning', 'Select the output to copy it manually.');
                      return;
                    }
                    void navigator.clipboard
                      .writeText(selectedRun.output || selectedRun.error || '')
                      .then(() => onToast('success', 'Copied to clipboard.'))
                      .catch(() => onToast('warning', 'Clipboard access denied.'));
                  }}
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy output
                </Button>
                <Button variant="secondary" size="sm" onClick={() => handleExportRun(selectedRun)}>
                  <Download className="w-3.5 h-3.5" />
                  Export
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!agents.some((a) => a.id === selectedRun.agentId)}
                  onClick={() => {
                    setSelectedRun(null);
                    onOpenPlayground(selectedRun.agentId);
                  }}
                >
                  <Play className="w-3.5 h-3.5" />
                  Open in playground
                </Button>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Input</div>
              <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs whitespace-pre-wrap break-words">
                {selectedRun.input}
              </pre>
            </div>

            {selectedRun.toolInvocations.map((inv) => (
              <details
                key={inv.id}
                open={inv.status === 'waiting_approval' || undefined}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 text-xs"
              >
                <summary className="cursor-pointer font-semibold break-all">
                  {inv.toolName} · {inv.status.replaceAll('_', ' ')} · {formatDuration(inv.durationMs)}
                </summary>
                <div className="py-2">Tool input</div>
                <pre className="max-h-52 overflow-auto whitespace-pre-wrap break-words">
                  {JSON.stringify(inv.input, null, 2)}
                </pre>
                {inv.status === 'waiting_approval' && selectedRun.status === 'waiting_approval' && (
                  <div className="flex gap-2 mt-3">
                    <Button
                      disabled={deciding}
                      size="sm"
                      onClick={() => void decide(selectedRun, inv.id, true)}
                    >
                      Approve
                    </Button>
                    <Button
                      disabled={deciding}
                      size="sm"
                      variant="danger"
                      onClick={() => void decide(selectedRun, inv.id, false)}
                    >
                      Deny
                    </Button>
                  </div>
                )}
                {inv.output !== undefined && (
                  <>
                    <div className="py-2">Tool output</div>
                    <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words">
                      {JSON.stringify(inv.output, null, 2)}
                    </pre>
                  </>
                )}
                {inv.error && <p className="mt-2 text-red-500">{inv.error}</p>}
              </details>
            ))}
            {selectedRun.output && (
              <div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Output</div>
                <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs whitespace-pre-wrap break-words max-h-60 overflow-y-auto">
                  {selectedRun.output}
                </pre>
              </div>
            )}

            {selectedRun.error && (
              <div>
                <div className="text-xs font-semibold text-red-700 dark:text-red-400 mb-1">Error</div>
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
                  {selectedRun.error}
                </div>
              </div>
            )}

            <div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Events ({selectedRun.events.length})
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {selectedRun.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="text-xs border-b border-slate-100 dark:border-slate-800 pb-1.5 flex items-start justify-between gap-3"
                  >
                    <span className="text-slate-700 dark:text-slate-300">
                      <span className="font-mono text-[11px] text-slate-400 mr-2">{ev.type}</span>
                      {ev.message}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
