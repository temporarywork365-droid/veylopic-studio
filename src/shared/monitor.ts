import type { AgentRun } from './types';

export function snapshot(r: AgentRun) {
  const { id, agentId, agentName, providerLabel, modelName, status, startedAt, durationMs, source, usage } =
    r;
  return {
    id,
    agentId,
    agentName,
    providerLabel,
    modelName,
    status,
    startedAt,
    durationMs,
    source,
    usage,
    tools: r.toolInvocations.map((t) => ({ name: t.toolName, status: t.status })),
    last: r.events.at(-1)?.type,
  };
}
export type Row = ReturnType<typeof snapshot>;
export function active(r: Pick<Row, 'status'>) {
  return ['queued', 'running', 'waiting_approval', 'executing_tool'].includes(r.status);
}
export function elapsed(r: Pick<Row, 'status' | 'startedAt' | 'durationMs'>, now: number) {
  return Math.max(0, r.durationMs ?? (active(r) ? now - Date.parse(r.startedAt) : 0)) || 0;
}
export function clock(ms: number) {
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}
export function recover(r: AgentRun, now: number) {
  if (!active(r)) return false;
  const end = Math.min(now, Date.parse(r.events.at(-1)?.timestamp ?? r.startedAt));
  r.durationMs = Math.max(0, end - Date.parse(r.startedAt)) || 0;
  r.completedAt = new Date(end || now).toISOString();
  r.status = 'failed';
  r.error = 'Server restarted during execution. Duration ends at the last saved event.';
  return true;
}
