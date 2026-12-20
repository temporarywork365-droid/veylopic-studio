import { clock, elapsed } from '../shared/monitor';
import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  ChevronDown,
  ChevronRight,
  Cpu,
  RotateCcw,
  Send,
  ShieldAlert,
  Sliders,
  Square,
  Trash2,
  User,
  Wrench,
} from 'lucide-react';
import { ProviderIcon } from '../components/ProviderIcons';
import { apiFetch, formatDuration, streamSse } from '../lib/api';
import {
  PROVIDER_PRESETS,
  type Agent,
  type AgentRun,
  type ProviderConnectionPublic,
  type RunEvent,
  type ToolInvocationRecord,
} from '../shared/types';
import { Button, EmptyState, Select, StatusLabel, Textarea } from '../components/ui/Primitives';

interface PlaygroundViewProps {
  agents: Agent[];
  providers: ProviderConnectionPublic[];
  selectedAgentId: string | null;
  onSelectAgent: (id: string) => void;
  onOpenBuilder: (agentId: string) => void;
  onNavigate: (view: string) => void;
  onRunCompleted: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', msg: string) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  content: string;
  timestamp: string;
}

const EVENT_TONE: Record<string, string> = {
  run_started: 'bg-[#3767F5]',
  model_request: 'bg-[#9B8AFB]',
  model_response: 'bg-[#39C9E8]',
  tool_call: 'bg-amber-500',
  tool_result: 'bg-emerald-500',
  knowledge_retrieved: 'bg-teal-500',
  approval_required: 'bg-orange-500',
  error: 'bg-red-500',
  run_completed: 'bg-emerald-600',
};

export const PlaygroundView: React.FC<PlaygroundViewProps> = ({
  agents,
  providers,
  selectedAgentId,
  onSelectAgent,
  onOpenBuilder,
  onNavigate,
  onRunCompleted,
  onToast,
}) => {
  const activeAgent = agents.find((a) => a.id === selectedAgentId) ?? agents[0] ?? null;
  const provider = activeAgent ? providers.find((p) => p.id === activeAgent.providerConnectionId) : undefined;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [running, setRunning] = useState(false);
  const [now, tick] = useState(Date.now);
  React.useEffect(() => {
    if (!running) return;
    tick(Date.now());
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  const [activeRun, setActiveRun] = useState<AgentRun | null>(null);
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const [mobileTab, setMobileTab] = useState<'chat' | 'console'>('chat');
  const [stopping, setStopping] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, running]);

  if (!activeAgent) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          Agent playground
        </h1>
        <EmptyState
          icon={<Bot className="w-5 h-5" />}
          title="No agents available to run"
          description="Create an agent and connect your model provider first to start streaming conversations."
          action={
            <Button variant="primary" onClick={() => onNavigate('agents')}>
              Go to My Agents
            </Button>
          }
        />
      </div>
    );
  }

  const runPrompt = async (promptText: string, retry = false) => {
    const trimmed = promptText.trim();
    if (!trimmed || running) return;

    const userMsg: ChatMessage = {
      id: `m_u_${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    const assistantMsgId = `m_a_${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantMsgId, role: 'assistant', content: '', timestamp: new Date().toISOString() },
    ]);
    setInput('');
    setRunning(true);
    setEvents([]);
    setActiveRun(null);

    const historyPayload = (
      retry
        ? messages.slice(
            0,
            messages.findLastIndex((m) => m.role === 'user'),
          )
        : messages
    )
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      await streamSse(
        '/runs/stream',
        {
          agentId: activeAgent.id,
          input: trimmed,
          history: historyPayload,
          source: retry ? 'retry' : 'playground',
        },
        (evName, payload) => {
          if (evName !== 'run_event') return;
          const runEvent = payload.event as RunEvent;
          const runObj = payload.run as AgentRun;
          if (runObj) setActiveRun(runObj);
          if (runEvent.type === 'tool_approval_required') setMobileTab('console');
          if (runEvent.type === 'done' && runObj?.status === 'cancelled') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, role: 'error', content: (m.content ? m.content + '\n\n' : '') + 'Run cancelled.' }
                  : m,
              ),
            );
          }
          if (runEvent.type === 'model_delta') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, content: m.content + runEvent.message } : m,
              ),
            );
          } else {
            setEvents((prev) => [...prev, runEvent]);
            if (runEvent.type === 'error') {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, role: 'error', content: runEvent.message } : m,
                ),
              );
            }
          }
        },
        ctrl.signal,
      );
      await onRunCompleted();
    } catch (err) {
      if (!ctrl.signal.aborted) {
        const msg = err instanceof Error ? err.message : 'Execution failed.';
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? { ...m, role: 'error', content: msg } : m)),
        );
        setActiveRun(null);
        onToast('error', msg);
      }
    } finally {
      setRunning(false);
      setStopping(false);
      abortRef.current = null;
    }
  };

  const handleStop = async () => {
    if (!activeRun || stopping) return;
    setStopping(true);
    try {
      const result = await apiFetch<{ cancelled: boolean }>('/runs/' + activeRun.id + '/cancel', {
        method: 'POST',
      });
      if (!result.cancelled) {
        setStopping(false);
        onToast('info', 'The run is no longer active.');
      }
    } catch {
      setStopping(false);
      onToast('error', 'Stop request failed. Check the connection and try again.');
    }
  };

  const handleApproval = async (inv: ToolInvocationRecord, approved: boolean) => {
    if (!activeRun?.id) return;
    try {
      const result = await apiFetch<{ ok: boolean }>(`/runs/${activeRun.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ invocationId: inv.id, approved }),
      });
      if (!result.ok) throw new Error('This approval request has expired.');
      onToast(
        approved ? 'success' : 'info',
        approved ? `Approved "${inv.toolName}".` : `Denied "${inv.toolName}".`,
      );
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Approval failed.');
    }
  };

  const handleRetry = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (lastUser) void runPrompt(lastUser.content, true);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8.25rem)] min-h-[560px] gap-4">
      {/* Top Playground Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
        <div className="flex items-center gap-3 min-w-0 flex-wrap sm:flex-nowrap">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-semibold text-white shrink-0 shadow-xs"
            style={{ backgroundColor: activeAgent.avatarColor }}
          >
            {activeAgent.avatarInitials}
          </div>
          <Select
            disabled={running}
            aria-label="Select agent to run"
            value={activeAgent.id}
            onChange={(e) => {
              onSelectAgent(e.target.value);
              setMessages([]);
              setEvents([]);
              setActiveRun(null);
            }}
            className="w-auto min-w-0 max-w-full sm:min-w-[180px] py-1.5 font-semibold"
          >
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>

          {provider ? (
            <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-[#F8FAFF] dark:bg-slate-800/70 border border-[#E8EDF5] dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 truncate">
              <ProviderIcon providerId={provider.providerId} size="xs" />
              <span className="font-medium">{PROVIDER_PRESETS[provider.providerId].label}</span>
              <span className="text-slate-400">·</span>
              <span className="font-mono text-[11px] truncate max-w-[180px]">
                {activeAgent.modelName || 'No model'}
              </span>
            </div>
          ) : (
            <span className="hidden md:inline-flex items-center whitespace-nowrap shrink-0 text-xs font-medium text-amber-600 dark:text-amber-400">
              No provider linked
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button variant="ghost" size="sm" onClick={() => onOpenBuilder(activeAgent.id)}>
            <Sliders className="w-3.5 h-3.5" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={running}
            onClick={() => {
              setMessages([]);
              setEvents([]);
              setActiveRun(null);
            }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear
          </Button>
          <div className="lg:hidden flex items-center gap-1 p-0.5 bg-[#EEF5FF] dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setMobileTab('chat')}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg cursor-pointer ${
                mobileTab === 'chat'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              Chat
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('console')}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg cursor-pointer ${
                mobileTab === 'console'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              Console
            </button>
          </div>
        </div>
      </div>

      {/* Missing provider honest callout */}
      {!provider && (
        <div className="shrink-0 rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
          <span>
            This agent does not have a model provider connected yet. Connect your own API key or local Ollama
            endpoint to stream real responses.
          </span>
          <Button variant="secondary" size="sm" onClick={() => onNavigate('providers')}>
            Connect provider
          </Button>
        </div>
      )}

      {/* Split Layout: Agent Elements Chat + Live Execution Console */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left/Center: Conversation */}
        <div
          className={`lg:col-span-7 xl:col-span-8 flex flex-col min-h-0 rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 overflow-hidden shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] ${
            mobileTab === 'console' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center text-base font-semibold text-white mb-4 shadow-[0_12px_28px_-10px_rgba(55,103,245,0.4)]"
                  style={{ backgroundColor: activeAgent.avatarColor }}
                >
                  {activeAgent.avatarInitials}
                </div>
                <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                  {activeAgent.name}
                </h2>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
                  {activeAgent.description || 'Send a prompt below to start a live streamed execution.'}
                </p>
                {provider && (
                  <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F8FAFF] dark:bg-slate-800/60 border border-[#E8EDF5] dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
                    <ProviderIcon providerId={provider.providerId} size="xs" />
                    <span className="font-mono">{activeAgent.modelName || provider.defaultModel}</span>
                  </div>
                )}
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex items-start gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-semibold ${
                      m.role === 'user'
                        ? 'bg-[#EEF5FF] dark:bg-slate-800 text-[#3767F5] dark:text-blue-300'
                        : m.role === 'error'
                          ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                          : 'text-white shadow-xs'
                    }`}
                    style={m.role === 'assistant' ? { backgroundColor: activeAgent.avatarColor } : undefined}
                  >
                    {m.role === 'user' ? (
                      <User className="w-4 h-4" />
                    ) : m.role === 'error' ? (
                      <ShieldAlert className="w-4 h-4" />
                    ) : (
                      activeAgent.avatarInitials
                    )}
                  </div>
                  <div
                    className={`min-w-0 max-w-[85%] ${m.role === 'user' ? 'items-end flex flex-col' : ''}`}
                  >
                    <div className="text-[11px] font-medium text-slate-400 mb-1 flex items-center gap-1.5">
                      <span>
                        {m.role === 'user'
                          ? 'You'
                          : m.role === 'error'
                            ? 'Execution error'
                            : activeAgent.name}
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">
                        {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div
                      className={`text-sm leading-relaxed whitespace-pre-wrap break-words rounded-2xl px-4 py-3 ${
                        m.role === 'user'
                          ? 'bg-[#3767F5] text-white shadow-[0_6px_16px_-8px_rgba(55,103,245,0.5)]'
                          : m.role === 'error'
                            ? 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50'
                            : 'bg-[#F8FAFF] dark:bg-slate-800/60 border border-[#E8EDF5] dark:border-slate-700/70 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {m.content || (running ? 'Waiting for model response…' : '')}
                    </div>
                  </div>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runPrompt(input);
            }}
            className="p-3.5 border-t border-[#EEF2F8] dark:border-slate-800 bg-[#F8FAFF]/80 dark:bg-slate-900/70"
          >
            <div className="flex items-end gap-2.5">
              <Textarea
                rows={2}
                placeholder={`Message ${activeAgent.name}...`}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void runPrompt(input);
                  }
                }}
                className="resize-none bg-white dark:bg-slate-950"
              />
              <div className="flex flex-col gap-1.5 shrink-0">
                {running ? (
                  <Button
                    variant="danger"
                    type="button"
                    disabled={!activeRun || stopping}
                    onClick={() => void handleStop()}
                  >
                    <Square className="w-3.5 h-3.5" />
                    {stopping ? 'Stopping…' : 'Stop'}
                  </Button>
                ) : (
                  <Button variant="primary" type="submit" disabled={!input.trim()}>
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </Button>
                )}
                {!running && messages.some((m) => m.role === 'user') && (
                  <Button variant="ghost" size="sm" type="button" onClick={handleRetry}>
                    <RotateCcw className="w-3 h-3" />
                    Retry
                  </Button>
                )}
              </div>
            </div>
          </form>
        </div>

        {/* Right: Execution Console */}
        <div
          className={`lg:col-span-5 xl:col-span-4 flex flex-col min-h-0 rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 overflow-hidden shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] ${
            mobileTab === 'chat' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="px-4 py-3.5 border-b border-[#EEF2F8] dark:border-slate-800 flex items-center justify-between gap-2 bg-[#F8FAFF]/60 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
              <Activity className="w-4 h-4 text-[#3767F5]" />
              Execution console
            </div>
            <StatusLabel status={activeRun?.status ?? 'idle'} />
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Run Metrics */}
            <div className="grid grid-cols-2 gap-3 text-xs pb-3.5 border-b border-[#EEF2F8] dark:border-slate-800">
              <div className="rounded-xl bg-[#F8FAFF] dark:bg-slate-800/50 border border-[#E8EDF5] dark:border-slate-800 p-2.5">
                <div className="text-slate-500 dark:text-slate-400">Duration</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {running && activeRun
                    ? clock(elapsed(activeRun, now))
                    : formatDuration(activeRun?.durationMs)}
                </div>
              </div>
              <div className="rounded-xl bg-[#F8FAFF] dark:bg-slate-800/50 border border-[#E8EDF5] dark:border-slate-800 p-2.5">
                <div className="text-slate-500 dark:text-slate-400">Tokens</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {activeRun?.usage?.totalTokens ?? '—'}
                </div>
              </div>
              <div className="col-span-2 flex items-center justify-between gap-2 px-1">
                <span className="text-slate-500 dark:text-slate-400">Run ID</span>
                <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate max-w-[200px]">
                  {activeRun?.id ?? 'No run started'}
                </span>
              </div>
            </div>

            {/* Tool Invocation Cards */}
            {activeRun && activeRun.toolInvocations.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <Wrench className="w-3.5 h-3.5 text-amber-600" />
                  Tool calls ({activeRun.toolInvocations.length})
                </div>
                {activeRun.toolInvocations.map((inv) => {
                  const isOpen = expandedTools[inv.id] ?? inv.status === 'waiting_approval';
                  return (
                    <div
                      key={inv.id}
                      className="rounded-xl border border-[#E8EDF5] dark:border-slate-800 bg-[#F8FAFF]/70 dark:bg-slate-950/50 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedTools((p) => ({ ...p, [inv.id]: !isOpen }))}
                        className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left text-xs cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 font-mono font-medium text-slate-900 dark:text-slate-100 truncate">
                          {isOpen ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                          {inv.toolName}
                        </span>
                        <StatusLabel status={inv.status} />
                      </button>
                      {isOpen && (
                        <div className="px-3 pb-3 pt-1.5 border-t border-[#E8EDF5] dark:border-slate-800 space-y-2 text-[11px]">
                          <div>
                            <div className="text-slate-500 mb-0.5">Input</div>
                            <pre className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 font-mono overflow-x-auto">
                              {JSON.stringify(inv.input, null, 2)}
                            </pre>
                          </div>
                          {inv.output !== undefined && (
                            <div>
                              <div className="text-slate-500 mb-0.5">Output</div>
                              <pre className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 font-mono overflow-x-auto max-h-40">
                                {JSON.stringify(inv.output, null, 2)}
                              </pre>
                            </div>
                          )}
                          {inv.error && <div className="text-red-600 dark:text-red-400">{inv.error}</div>}
                          {inv.status === 'waiting_approval' && (
                            <div className="flex items-center gap-2 pt-1">
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => void handleApproval(inv, true)}
                              >
                                Approve
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => void handleApproval(inv, false)}
                              >
                                Deny
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Execution Timeline */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Cpu className="w-3.5 h-3.5 text-[#9B8AFB]" />
                Execution timeline
              </div>
              {events.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Real-time events, model requests, knowledge retrievals, and tool results appear here during
                  execution.
                </p>
              ) : (
                <div className="relative pl-4 space-y-3 before:absolute before:left-[5px] before:top-1.5 before:bottom-1.5 before:w-px before:bg-[#E8EDF5] dark:before:bg-slate-800">
                  {events.map((ev) => (
                    <div key={ev.id} className="relative text-xs">
                      <span
                        className={`absolute -left-[15px] top-1.5 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                          EVENT_TONE[ev.type] ?? 'bg-slate-400'
                        }`}
                      />
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono tabular-nums">
                        <span className="truncate">{ev.type}</span>
                        <span className="shrink-0">{new Date(ev.timestamp).toLocaleTimeString()}</span>
                      </div>
                      <div className="mt-0.5 text-slate-700 dark:text-slate-300 break-words leading-relaxed">
                        {ev.message}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
