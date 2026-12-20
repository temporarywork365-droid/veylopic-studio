import React, { useState } from 'react';
import {
  Activity,
  FlaskConical,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { apiFetch, formatDuration } from '../lib/api';
import type { Agent, DiagnosticResult, TestCase } from '../shared/types';
import {
  Button,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  Select,
  StatusLabel,
  Textarea,
} from '../components/ui/Primitives';

interface DiagnosticsViewProps {
  agents: Agent[];
  testCases: TestCase[];
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', msg: string) => void;
}

export const DiagnosticsView: React.FC<DiagnosticsViewProps> = ({
  agents,
  testCases,
  onRefresh,
  onToast,
}) => {
  const [results, setResults] = useState<DiagnosticResult[]>([]);
  const [runningDiag, setRunningDiag] = useState(false);
  const [runningCaseId, setRunningCaseId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState('');
  const [agentId, setAgentId] = useState(agents[0]?.id ?? '');
  const [prompt, setPrompt] = useState('');
  const [assertionType, setAssertionType] = useState<TestCase['assertionType']>('contains');
  const [expectedValue, setExpectedValue] = useState('');

  const runDiagnostics = async () => {
    setRunningDiag(true);
    try {
      const res = await apiFetch<{ results: DiagnosticResult[] }>('/diagnostics/run');
      setResults(res.results);
      onToast('success', 'System diagnostics completed.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Diagnostics failed.');
    } finally {
      setRunningDiag(false);
    }
  };

  const handleAddTestCase = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = agentId || agents[0]?.id;
    if (!target) {
      onToast('warning', 'Create an agent first.');
      return;
    }
    try {
      await apiFetch('/test-cases', {
        method: 'POST',
        body: JSON.stringify({ agentId: target, name, prompt, assertionType, expectedValue }),
      });
      await onRefresh();
      setCreateOpen(false);
      setName(''); setPrompt(''); setExpectedValue('');
      onToast('success', 'Saved test case.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to create test case.');
    }
  };

  const handleRunTestCase = async (tc: TestCase) => {
    setRunningCaseId(tc.id);
    try {
      const res = await apiFetch<{ testCase: TestCase }>(`/test-cases/${tc.id}/run`, { method: 'POST' });
      await onRefresh();
      onToast(
        res.testCase.lastStatus === 'passed' ? 'success' : 'error',
        `Test "${tc.name}": ${res.testCase.lastStatus}.`,
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Test run failed.');
    } finally {
      setRunningCaseId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Diagnostics section */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Diagnostics & test suite
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Verify storage, encryption, tool safety, network guards, providers, workflows, and agent assertions with real backend checks.
            </p>
          </div>
          <Button variant="primary" loading={runningDiag} onClick={() => void runDiagnostics()}>
            <RefreshCw className="w-4 h-4" />
            Run all diagnostics
          </Button>
        </div>

        {results.length === 0 ? (
          <EmptyState
            icon={<Activity className="w-5 h-5" />}
            title="Diagnostics not run yet"
            description="Click 'Run all diagnostics' to execute live checks against your server environment, storage, security guards, and configured integrations."
            action={
              <Button variant="primary" size="sm" onClick={() => void runDiagnostics()}>
                Run diagnostics now
              </Button>
            }
          />
        ) : (
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {results.map((r) => (
              <div key={r.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{r.name}</span>
                    <span className="text-xs text-slate-400">{r.category}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{r.message}</p>
                  {r.details && (
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">{r.details}</p>
                  )}
                  {r.suggestedFix && (
                    <p className="text-xs text-amber-700 dark:text-amber-400 mt-1">Fix: {r.suggestedFix}</p>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-mono text-slate-400 tabular-nums">{formatDuration(r.durationMs)}</span>
                  <StatusLabel status={r.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Agent Test Suite */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">Agent test suite</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Save prompt assertions and run them against any configured agent.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setCreateOpen(true)} disabled={agents.length === 0}>
            <Plus className="w-3.5 h-3.5" />
            New test case
          </Button>
        </div>

        {testCases.length === 0 ? (
          <EmptyState
            icon={<FlaskConical className="w-5 h-5" />}
            title="No saved test cases"
            description="Create prompt assertions (contains, regex, tool called, non-empty) to verify agent quality after editing instructions."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {testCases.map((tc) => {
              const agt = agents.find((a) => a.id === tc.agentId);
              return (
                <div
                  key={tc.id}
                  className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{tc.name}</div>
                      <div className="text-xs text-slate-500">
                        {agt?.name ?? 'Unknown agent'} · {tc.assertionType}: <span className="font-mono">{tc.expectedValue || '(any)'}</span>
                      </div>
                    </div>
                    <StatusLabel status={tc.lastStatus} />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 rounded-lg p-2.5 border border-slate-100 dark:border-slate-800">
                    {tc.prompt}
                  </p>
                  {tc.lastError && <p className="text-xs text-red-600 dark:text-red-400">{tc.lastError}</p>}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <Button variant="secondary" size="sm" loading={runningCaseId === tc.id} onClick={() => void handleRunTestCase(tc)}>
                      <Play className="w-3.5 h-3.5" />
                      Run test
                    </Button>
                    <button
                      type="button"
                      onClick={() => void apiFetch(`/test-cases/${tc.id}`, { method: 'DELETE' }).then(onRefresh)}
                      aria-label={`Delete test case ${tc.name}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create agent test case">
        <form onSubmit={(e) => void handleAddTestCase(e)} className="space-y-4">
          <div>
            <FieldLabel htmlFor="tc-name" label="Test name" />
            <Input id="tc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Calculator accuracy check" required />
          </div>
          <div>
            <FieldLabel htmlFor="tc-agent" label="Target agent" />
            <Select id="tc-agent" value={agentId || agents[0]?.id || ''} onChange={(e) => setAgentId(e.target.value)}>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="tc-prompt" label="Prompt" />
            <Textarea id="tc-prompt" rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="What is (12 + 8) * 3?" required />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="tc-type" label="Assertion type" />
              <Select id="tc-type" value={assertionType} onChange={(e) => setAssertionType(e.target.value as TestCase['assertionType'])}>
                <option value="contains">Output contains</option>
                <option value="not_contains">Output does not contain</option>
                <option value="regex">Matches regex</option>
                <option value="tool_called">Invoked tool name</option>
                <option value="non_empty">Output is non-empty</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="tc-val" label="Expected value" />
              <Input id="tc-val" value={expectedValue} onChange={(e) => setExpectedValue(e.target.value)} placeholder="60" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Save test case</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
