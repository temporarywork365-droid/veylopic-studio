import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bot,
  Check,
  Clock3,
  Layers,
  Plus,
  SlidersHorizontal,
  Wrench,
  ChevronDown,
  Radio,
  KeyRound,
  Play,
  Download,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { active, clock, elapsed, type Row } from '../shared/monitor';
import type { DashboardSummary } from '../shared/types';
import { PWAInstallButton } from '../components/PWAInstallButton';

type Props = {
  summary: DashboardSummary | null;
  loading: boolean;
  onNavigate: (view: string, opts?: { agentId?: string; runId?: string }) => void;
  onCreateAgent: () => void;
};
function useMonitor() {
  const [data, set] = useState<{ rows: Row[]; offset: number }>();
  const [offline, fail] = useState(false);
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function poll() {
      if (document.visibilityState === 'visible') {
        try {
          const result = await apiFetch<{ rows: Row[]; now: number }>('/monitor', {
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
            cache: 'no-store',
          });
          set({ rows: result.rows, offset: result.now - Date.now() });
          fail(false);
        } catch {
          if (!controller.signal.aborted) fail(true);
        }
      }
      if (!controller.signal.aborted) timer = window.setTimeout(poll, 3500);
    }
    void poll();
    const second = setInterval(() => tick(Date.now()), 1000);
    return () => {
      controller.abort();
      clearTimeout(timer);
      clearInterval(second);
    };
  }, []);
  return {
    rows: data?.rows ?? [],
    now: now + (data?.offset ?? 0),
    state: offline ? 'Disconnected' : data ? 'Live' : 'Connecting',
  };
}
const count = (n: number, label: string) => n + ' ' + label + (n === 1 ? '' : 's');
const duration = (ms: number) => (ms > 0 && ms < 1000 ? Math.round(ms) + ' ms' : clock(ms));
const panels = ['Metrics', 'Activity', 'Quick start'];
export function OverviewView({ summary: s, loading, onNavigate: go, onCreateAgent: create }: Props) {
  const { rows, now, state } = useMonitor();
  const [notice, notify] = useState('');
  async function cancel(r: Row) {
    if (!window.confirm('Stop this run of ' + r.agentName + '?')) return;
    try {
      const result = await apiFetch<{ cancelled: boolean }>('/runs/' + encodeURIComponent(r.id) + '/cancel', {
        method: 'POST',
      });
      notify(result.cancelled ? 'Stop requested.' : 'Run is no longer active.');
    } catch {
      notify('Could not stop the run. Check your connection.');
    }
  }
  const [filter, choose] = useState('');
  const [live, only] = useState(false);
  const [expanded, open] = useState('');
  const [limit, more] = useState(6);
  const [hidden, hide] = useState<string[]>(() => {
    try {
      const a = JSON.parse(localStorage.getItem('oa-panels') || '[]');
      return Array.isArray(a) ? a : [];
    } catch {
      return [];
    }
  });
  if (!s)
    return (
      <div role="status">
        {loading ? (
          'Loading workspace…'
        ) : (
          <button onClick={() => location.reload()}>Workspace unavailable · Retry</button>
        )}
      </div>
    );
  const list = rows.filter((r) => !filter || r.agentId === filter);
  const running = list.filter(active);
  const shown = live ? running : list;
  const tokens = list.flatMap((r) => (r.usage?.totalTokens == null ? [] : [r.usage.totalTokens]));
  const steps = [
    {
      title: 'Connect a provider',
      text: 'Use an API key or local model',
      done: s.setupProgress.hasProvider,
      action: () => go('providers'),
      Icon: KeyRound,
    },
    {
      title: 'Create an agent',
      text: 'Start from a template',
      done: s.setupProgress.hasAgent,
      action: create,
      Icon: Bot,
    },
    {
      title: 'Run in Playground',
      text: 'Send your first prompt',
      done: s.setupProgress.hasRun,
      action: () => go('playground'),
      Icon: Play,
    },
  ];
  const next = steps.find((x) => !x.done);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now - (6 - i) * 86400000);
    const day = list.filter((r) => r.startedAt.startsWith(d.toISOString().slice(0, 10)));
    return {
      name: d.toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' }),
      count: day.length,
      ok: day.filter((r) => r.status === 'completed').length,
    };
  });
  const max = Math.max(1, ...days.map((d) => d.count));
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(shown, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'run-metrics.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="oa">
      <div className="line">
        <h1>Dashboard</h1>
        <div className="line">
          <PWAInstallButton />
          <details className="relative">
            <summary aria-label="Screen options">
              <SlidersHorizontal size={16} />
              <span className="hidden sm:inline">Screen options</span>
            </summary>
            <div className="panel choices">
              {panels.map((p) => (
                <label key={p}>
                  <input
                    type="checkbox"
                    checked={!hidden.includes(p)}
                    onChange={() => {
                      const h = hidden.includes(p) ? hidden.filter((x) => x !== p) : [...hidden, p];
                      hide(h);
                      try {
                        localStorage.setItem('oa-panels', JSON.stringify(h));
                      } catch {
                        notify('Screen options apply to this session only.');
                      }
                    }}
                  />{' '}
                  {p}
                </label>
              ))}
            </div>
          </details>
        </div>
      </div>
      <section className="banner">
        <svg viewBox="0 0 360 200" aria-hidden="true">
          <defs>
            <linearGradient id="case" x2=".4" y2="1">
              <stop stopColor="white" />
              <stop offset="1" stopColor="#bfccff" />
            </linearGradient>
          </defs>
          {[0, 1, 2].map((i) => (
            <ellipse
              key={i}
              cx="185"
              cy="103"
              rx={119 + i * 30}
              ry={53 + i * 14}
              fill="none"
              stroke="white"
              opacity=".36"
              transform="rotate(-19 185 103)"
            />
          ))}
          <g className="float">
            <g transform="rotate(-9 180 100)">
              <path d="M180 60V35" stroke="white" strokeWidth="6" />
              <circle cx="180" cy="32" r="9" fill="#8df8ff" />
              <rect x="103" y="85" width="154" height="43" rx="18" fill="#86efff" />
              <rect x="116" y="54" width="128" height="103" rx="42" fill="url(#case)" />
              <rect x="128" y="69" width="104" height="68" rx="30" fill="#172657" />
              <path d="M160 96v12m40-12v12" stroke="#76f6ff" strokeWidth="10" strokeLinecap="round" />
              <path d="M172 117q8 7 16 0" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
            </g>
          </g>
          <circle cx="58" cy="117" r="8" fill="#ffcf61" />
          <circle cx="314" cy="45" r="7" fill="#6ef2ff" />
          <path d="M275 132l5 14 14 5-14 5-5 14-5-14-14-5 14-5Z" fill="white" />
        </svg>
        <small>SELF-HOSTED STUDIO</small>
        <h2>
          {next ? (s.totalAgents ? 'Finish your setup' : 'Build your first agent') : 'Your agent workspace'}
        </h2>
        <p>
          {next
            ? 'Use your own provider key or local model. Your server runs the agent.'
            : [
                count(s.totalAgents, 'agent'),
                count(s.configuredProviders, 'provider'),
                count(s.enabledTools, 'enabled tool'),
              ].join(' · ')}
        </p>
        <button onClick={next?.action ?? create}>
          {next?.title ?? 'Create agent'} <ArrowRight size={16} />
        </button>
        {next && next !== steps[1] && (
          <button className="ghost" onClick={create}>
            <Plus size={16} /> New agent
          </button>
        )}
      </section>
      <div className="line">
        <div className="line">
          <h3>Run monitor</h3>
          <span className={'pill ' + (state === 'Live' ? 'ok' : '')}>
            <Radio size={14} />
            {state}
          </span>
        </div>
        <select
          aria-label="Filter by agent"
          value={filter}
          onChange={(e) => {
            choose(e.target.value);
            more(6);
          }}
        >
          <option value="">All agents</option>
          {Array.from(new Map(rows.map((r) => [r.agentId, r.agentName]))).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {!hidden.includes('Metrics') && (
        <div className="metrics">
          {[
            { Icon: Activity, color: '#1769ea', title: 'Active runs', value: running.length },
            {
              Icon: Clock3,
              color: '#8444db',
              title: 'Total runtime',
              value: duration(list.reduce((a, r) => a + elapsed(r, now), 0)),
            },
            {
              Icon: Layers,
              color: '#008577',
              title: 'Reported tokens',
              value: tokens.length ? tokens.reduce((a, b) => a + b, 0).toLocaleString() : '—',
            },
            {
              Icon: Wrench,
              color: '#d56520',
              title: 'Tool calls',
              value: list.reduce((a, r) => a + r.tools.length, 0),
            },
          ].map(({ Icon, color, title, value }) => (
            <div className="panel metric" key={title}>
              <i style={{ color, background: color + '15' }}>
                <Icon size={19} />
              </i>
              <div>
                {title}
                <strong>{value}</strong>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="columns">
        <section className="panel feed">
          <div className="line">
            <h3>Executions</h3>
            <div className="line">
              <button className={live ? 'selected' : ''} onClick={() => only(!live)} aria-pressed={live}>
                Active only
              </button>
              <button
                aria-label="Export filtered metrics"
                title="Export filtered metrics"
                disabled={!shown.length}
                onClick={download}
              >
                <Download size={15} />
              </button>
            </div>
          </div>
          {notice && <p role="status">{notice}</p>}
          {!shown.length && (
            <div className="empty">
              <Bot size={32} />
              <h3>{live ? 'No active runs' : 'No runs yet'}</h3>
              <p>Model, tool calls and timing will appear here.</p>
              <button onClick={() => go('playground')}>
                Open Playground <ArrowRight size={15} />
              </button>
            </div>
          )}
          {shown.slice(0, limit).map((r) => (
            <article key={r.id}>
              <button
                className="row"
                aria-expanded={expanded === r.id}
                onClick={() => open(expanded === r.id ? '' : r.id)}
              >
                <span>
                  <b>{r.agentName}</b>
                  <br />
                  {r.modelName}
                </span>
                <span
                  className={'pill ' + (r.status === 'completed' ? 'ok' : r.status === 'failed' ? 'bad' : '')}
                >
                  {r.status.replaceAll('_', ' ')}
                </span>
                <code>{duration(elapsed(r, now))}</code>
                <ChevronDown size={14} />
              </button>
              {expanded === r.id && (
                <div className="detail">
                  <b>
                    {r.providerLabel} · {r.source}
                  </b>
                  <p>
                    {new Date(r.startedAt).toLocaleString()} · {elapsed(r, now).toLocaleString()} ms
                  </p>
                  <p>
                    Input {r.usage?.promptTokens ?? '—'} · Output {r.usage?.completionTokens ?? '—'} tokens
                  </p>
                  <p>Last event · {r.last ?? '—'}</p>
                  {r.tools.map((t, i) => (
                    <p key={i}>
                      {t.name} · {t.status}
                    </p>
                  ))}
                  <button onClick={() => go('history', { runId: r.id })}>
                    {r.status === 'waiting_approval' ? 'Review tool request →' : 'Full timeline →'}
                  </button>
                  {active(r) && <button onClick={() => void cancel(r)}>Stop run</button>}
                </div>
              )}
            </article>
          ))}
          {shown.length > limit && <button onClick={() => more(limit + 10)}>Show more</button>}
          <footer>
            {count(list.length, 'retained run')} · Times include waiting for approval.{' '}
            {state === 'Disconnected' ? 'Data may be stale.' : ''}
          </footer>
        </section>
        <div className="stack">
          {!hidden.includes('Quick start') && (
            <section className="panel">
              <div className="line">
                <h3>Quick start</h3>
                <b>{steps.filter((x) => x.done).length} / 3</b>
              </div>
              {steps.map(({ Icon, ...x }) => (
                <button key={x.title} onClick={x.action} className="step">
                  <i>{x.done ? <Check size={16} /> : <Icon size={16} />}</i>
                  <span>
                    <b>{x.title}</b>
                    <br />
                    {x.text}
                  </span>
                  <ArrowRight size={15} />
                </button>
              ))}
            </section>
          )}
          {!hidden.includes('Activity') && (
            <section className="panel">
              <div className="line">
                <h3>Activity</h3>7 days · UTC
              </div>
              <div className="chart">
                {days.map((d) => (
                  <div key={d.name} title={d.ok + ' completed of ' + d.count}>
                    {d.count}
                    <div style={{ height: Math.max(2, (68 * d.count) / max) }}>
                      <div style={{ height: (100 * d.ok) / (d.count || 1) + '%' }} />
                    </div>
                    {d.name}
                  </div>
                ))}
              </div>
              <footer>Blue · completed　 Lavender · other</footer>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
