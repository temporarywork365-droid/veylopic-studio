import { safeFetch } from './security';
import type { McpServer } from '../src/shared/types';

export async function probeMcpServer(
  server: McpServer,
  authToken?: string,
): Promise<{ ok: boolean; tools: McpServer['discoveredTools']; message: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };
  if (authToken) {
    const headerName = server.authHeaderName || 'Authorization';
    headers[headerName] = headerName.toLowerCase() === 'authorization' && !authToken.includes(' ')
      ? `Bearer ${authToken}`
      : authToken;
  }

  try {
    // Attempt MCP Streamable HTTP tools/list JSON-RPC request
    const res = await safeFetch(server.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/list',
        params: {},
      }),
      timeoutMs: 10000,
      maxBytes: 256_000,
    });

    if (res.status < 200 || res.status >= 300) {
      return {
        ok: false,
        tools: [],
        message: `MCP endpoint returned HTTP ${res.status}. Verify Streamable HTTP URL and authentication.`,
      };
    }

    let payloadText = res.body.trim();
    if (payloadText.startsWith('event:') || payloadText.includes('\ndata:')) {
      const dataLine = payloadText.split('\n').find((l) => l.startsWith('data:'));
      if (dataLine) payloadText = dataLine.slice(5).trim();
    }

    const parsed = JSON.parse(payloadText) as {
      result?: {
        tools?: Array<{ name: string; description?: string; inputSchema?: Record<string, unknown> }>;
      };
      error?: { message?: string };
    };

    if (parsed.error) {
      return { ok: false, tools: [], message: parsed.error.message || 'MCP server returned an error.' };
    }

    const tools = (parsed.result?.tools ?? []).map((t) => ({
      name: t.name,
      description: t.description ?? '',
      inputSchema: t.inputSchema ?? { type: 'object', properties: {} },
      enabled: true,
    }));

    return {
      ok: true,
      tools,
      message: `Connected via Streamable HTTP. Discovered ${tools.length} tool(s).`,
    };
  } catch (err) {
    return {
      ok: false,
      tools: [],
      message: err instanceof Error ? err.message : 'Failed to connect to MCP server.',
    };
  }
}
