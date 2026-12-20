import { clock } from '../shared/monitor';
let currentWorkspaceId = 'ws_default';
let currentAuthToken = '';

export function setApiContext(opts: { workspaceId?: string; authToken?: string }) {
  if (opts.workspaceId !== undefined) currentWorkspaceId = opts.workspaceId;
  if (opts.authToken !== undefined) currentAuthToken = opts.authToken;
}

export function getWorkspaceId(): string {
  return currentWorkspaceId;
}

function checkSession(res: Response, token?: string) {
  if (res.status === 401 && currentAuthToken && token === 'Bearer ' + currentAuthToken)
    window.dispatchEvent(new Event('sessionexpired'));
}
export async function apiFetch<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Workspace-Id': currentWorkspaceId,
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (currentAuthToken) {
    headers.Authorization = `Bearer ${currentAuthToken}`;
  }

  const res = await fetch(`/api${path}`, { ...options, headers });
  checkSession(res, headers.Authorization);
  if (!res.ok) {
    let msg = `Request failed (HTTP ${res.status})`;
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) msg = json.error;
    } catch {
      // keep default message
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export async function streamSse(
  path: string,
  body: Record<string, unknown>,
  onEvent: (event: string, data: Record<string, unknown>) => void,
  signal?: AbortSignal,
): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Workspace-Id': currentWorkspaceId,
  };
  if (currentAuthToken) {
    headers.Authorization = `Bearer ${currentAuthToken}`;
  }

  const res = await fetch(`/api${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal,
  });

  checkSession(res, headers.Authorization);
  if (!res.ok) {
    let msg = `Stream failed (HTTP ${res.status})`;
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) msg = json.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('Stream unavailable. Check the server connection.');
  let finished = false;

  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer = (buffer + decoder.decode(value, { stream: true })).replaceAll('\r\n', '\n');
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';
    for (const part of parts) {
      const lines = part.split('\n');
      let event = 'message';
      let dataStr = '';
      for (const line of lines) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (dataStr) {
        const parsed = JSON.parse(dataStr) as Record<string, unknown>;
        if (event === 'run_event' && (parsed.event as { type?: string })?.type === 'done') finished = true;
        if (event === 'workflow_event' && (parsed.type === 'done' || parsed.type === 'error'))
          finished = true;
        onEvent(event, parsed);
      }
    }
  }
  if (!finished && !signal?.aborted)
    throw new Error('Stream interrupted. Check execution history before retrying.');
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '—';
  if (ms >= 60000) return clock(ms);
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(iso).toLocaleDateString();
}

export async function downloadSourceZip(): Promise<void> {
  const headers: Record<string, string> = {
    'X-Workspace-Id': currentWorkspaceId,
  };
  if (currentAuthToken) {
    headers.Authorization = `Bearer ${currentAuthToken}`;
  }
  const res = await fetch('/api/export/source-zip', { headers });
  checkSession(res, headers.Authorization);
  if (!res.ok) {
    let msg = `Download failed (HTTP ${res.status})`;
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) msg = json.error;
    } catch {
      // keep default message
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'veylopic-studio-source.zip';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
