import { decryptSecret, redactSecrets, validateOutboundUrl } from './security';
import { getSessionSecret, type StoredProviderConnection } from './store';
import type { ToolDefinition } from '../src/shared/types';

export interface ProviderMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  originalParts?: unknown[];
  toolCallId?: string;
  toolName?: string;
  toolCalls?: Array<{ id: string; name: string; arguments: Record<string, unknown> }>;
}

export interface ModelResponse {
  originalParts?: unknown[];
  text: string;
  toolCalls: Array<{ id: string; name: string; arguments: Record<string, unknown> }>;
  usage: {
    promptTokens: number | null;
    completionTokens: number | null;
    totalTokens: number | null;
  } | null;
  finishReason: string;
}

export function resolveProviderApiKey(conn: StoredProviderConnection): string {
  if (conn.storageMode === 'session') {
    return getSessionSecret(conn.id) ?? '';
  }
  if (!conn.encryptedApiKey) return '';
  return decryptSecret(conn.encryptedApiKey);
}

function isLocalProvider(conn: StoredProviderConnection): boolean {
  return conn.providerId === 'ollama' || conn.providerId === 'custom';
}

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export async function testProviderConnection(
  conn: StoredProviderConnection,
): Promise<{ ok: boolean; models: string[]; message: string; durationMs: number }> {
  const start = Date.now();
  let apiKey = '';
  try {
    apiKey = resolveProviderApiKey(conn);
  } catch (err) {
    return {
      ok: false,
      models: [],
      message: `Unable to decrypt stored API key: ${err instanceof Error ? err.message : 'key mismatch'}. Please rotate/re-enter the credential.`,
      durationMs: Date.now() - start,
    };
  }

  const baseUrl = normalizeBaseUrl(conn.baseUrl);
  if (!baseUrl) {
    return {
      ok: false,
      models: [],
      message: 'Base URL is required for this provider connection.',
      durationMs: Date.now() - start,
    };
  }

  const urlCheck = validateOutboundUrl(baseUrl, { allowPrivateLocal: isLocalProvider(conn) });
  if (!urlCheck.ok) {
    return {
      ok: false,
      models: [],
      message: urlCheck.reason,
      durationMs: Date.now() - start,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    if (conn.providerId === 'gemini') {
      if (!apiKey) {
        return {
          ok: false,
          models: [],
          message: 'API key is required for Google Gemini.',
          durationMs: Date.now() - start,
        };
      }
      const res = await fetch(`${baseUrl}/models?key=${encodeURIComponent(apiKey)}`, {
        signal: controller.signal,
      });
      if (!res.ok) {
        const body = await res.text();
        return {
          ok: false,
          models: [],
          message: redactSecrets(`Gemini returned HTTP ${res.status}: ${body.slice(0, 240)}`, [apiKey]),
          durationMs: Date.now() - start,
        };
      }
      const json = (await res.json()) as {
        models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
      };
      const models = (json.models ?? [])
        .filter(
          (m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'),
        )
        .map((m) => (m.name ?? '').replace(/^models\//, ''))
        .filter(Boolean)
        .slice(0, 40);
      return {
        ok: true,
        models,
        message: `Connected to Google Gemini. Discovered ${models.length} model(s).`,
        durationMs: Date.now() - start,
      };
    }

    if (conn.providerId === 'anthropic') {
      if (!apiKey) {
        return {
          ok: false,
          models: [],
          message: 'API key is required for Anthropic.',
          durationMs: Date.now() - start,
        };
      }
      const res = await fetch(`${baseUrl}/models`, {
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        const body = await res.text();
        return {
          ok: false,
          models: [],
          message: redactSecrets(`Anthropic returned HTTP ${res.status}: ${body.slice(0, 240)}`, [apiKey]),
          durationMs: Date.now() - start,
        };
      }
      const json = (await res.json()) as { data?: Array<{ id?: string }> };
      const models = (json.data ?? [])
        .map((m) => m.id ?? '')
        .filter(Boolean)
        .slice(0, 30);
      return {
        ok: true,
        models,
        message: `Connected to Anthropic. Discovered ${models.length} model(s).`,
        durationMs: Date.now() - start,
      };
    }

    if (conn.providerId === 'ollama') {
      const res = await fetch(`${baseUrl}/api/tags`, {
        headers: apiKey ? { Authorization: 'Bearer ' + apiKey } : {},
        signal: controller.signal,
      });
      if (!res.ok) {
        return {
          ok: false,
          models: [],
          message: `Ollama server returned HTTP ${res.status}. Verify Ollama is running at ${baseUrl}.`,
          durationMs: Date.now() - start,
        };
      }
      const json = (await res.json()) as { models?: Array<{ name?: string }> };
      const models = (json.models ?? []).map((m) => m.name ?? '').filter(Boolean);
      return {
        ok: true,
        models,
        message:
          models.length > 0
            ? `Connected to Ollama. Found ${models.length} local model(s).`
            : 'Connected to Ollama, but no models are pulled yet.',
        durationMs: Date.now() - start,
      };
    }

    // OpenAI-compatible (/models)
    const headers: Record<string, string> = {};
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    const res = await fetch(`${baseUrl}/models`, { headers, signal: controller.signal });
    if (!res.ok) {
      const body = await res.text();
      return {
        ok: false,
        models: [],
        message: redactSecrets(`Provider returned HTTP ${res.status}: ${body.slice(0, 240)}`, [apiKey]),
        durationMs: Date.now() - start,
      };
    }
    const json = (await res.json()) as { data?: Array<{ id?: string }> };
    const models = (json.data ?? [])
      .map((m) => m.id ?? '')
      .filter(Boolean)
      .slice(0, 60);
    return {
      ok: true,
      models,
      message: `Connected successfully. Discovered ${models.length} model(s).`,
      durationMs: Date.now() - start,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return {
      ok: false,
      models: [],
      message: redactSecrets(`Connection failed: ${msg}`, [apiKey]),
      durationMs: Date.now() - start,
    };
  } finally {
    clearTimeout(timer);
  }
}

function groupMessages(messages: ProviderMessage[]) {
  const groups: ProviderMessage[][] = [];
  for (const message of messages) {
    if (message.role === 'system') continue;
    if (message.role === 'tool' && groups.at(-1)?.[0].role === 'tool') groups.at(-1)!.push(message);
    else groups.push([message]);
  }
  return groups;
}

export async function invokeProviderChat(params: {
  connection: StoredProviderConnection;
  modelName: string;
  messages: ProviderMessage[];
  tools: ToolDefinition[];
  temperature: number;
  maxOutputTokens: number;
  signal?: AbortSignal;
}): Promise<ModelResponse> {
  const { connection, modelName, messages, tools, temperature, maxOutputTokens } = params;
  const signal = params.signal ?? AbortSignal.timeout(120000);
  const apiKey = resolveProviderApiKey(connection);
  const baseUrl = normalizeBaseUrl(connection.baseUrl);
  const urlCheck = validateOutboundUrl(baseUrl, { allowPrivateLocal: isLocalProvider(connection) });
  if (!urlCheck.ok) {
    throw new Error(urlCheck.reason);
  }

  const model = modelName || connection.defaultModel;
  if (!model) {
    throw new Error('No model selected. Choose or enter a model ID in the agent or provider settings.');
  }

  if (connection.providerId === 'gemini') {
    if (!apiKey) throw new Error('Gemini API key is missing.');
    const systemParts = messages.filter((m) => m.role === 'system').map((m) => ({ text: m.content }));
    const contents = groupMessages(messages).map((group) => {
      const m = group[0];
      if (m.role === 'tool')
        return {
          role: 'user',
          parts: group.map((result) => ({
            functionResponse: { name: result.toolName, response: { output: result.content } },
          })),
        };
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: m.originalParts ?? [{ text: m.content }],
      };
    });
    const functionDeclarations = tools.map((t) => ({
      name: t.name,
      description: t.description,
      parameters: {
        type: 'OBJECT',
        properties: Object.fromEntries(
          Object.entries(t.inputSchema.properties).map(([k, v]) => [
            k,
            {
              type: v.type.toUpperCase(),
              description: v.description,
              ...(v.enum ? { enum: v.enum } : {}),
            },
          ]),
        ),
        required: t.inputSchema.required ?? [],
      },
    }));

    const payload: Record<string, unknown> = {
      contents,
      generationConfig: {
        temperature,
        maxOutputTokens,
      },
    };
    if (systemParts.length > 0) payload.systemInstruction = { parts: systemParts };
    if (functionDeclarations.length > 0) payload.tools = [{ functionDeclarations }];

    const res = await fetch(
      `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      },
    );
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(redactSecrets(`Gemini error HTTP ${res.status}: ${errBody.slice(0, 300)}`, [apiKey]));
    }
    const json = (await res.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string; functionCall?: { name: string; args?: Record<string, unknown> } }>;
        };
        finishReason?: string;
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
    };
    const parts = json.candidates?.[0]?.content?.parts ?? [];
    const text = parts
      .filter((p) => !('thought' in p && p.thought))
      .map((p) => p.text ?? '')
      .join('');
    const toolCalls = parts
      .filter((p) => p.functionCall)
      .map((p, idx) => ({
        id: `call_${Date.now()}_${idx}`,
        name: p.functionCall!.name,
        arguments: p.functionCall!.args ?? {},
      }));
    const usage = json.usageMetadata
      ? {
          promptTokens: json.usageMetadata.promptTokenCount ?? null,
          completionTokens: json.usageMetadata.candidatesTokenCount ?? null,
          totalTokens: json.usageMetadata.totalTokenCount ?? null,
        }
      : null;
    return {
      originalParts: parts,
      text,
      toolCalls,
      usage,
      finishReason: json.candidates?.[0]?.finishReason ?? 'stop',
    };
  }

  if (connection.providerId === 'anthropic') {
    if (!apiKey) throw new Error('Anthropic API key is missing.');
    const systemText = messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n\n');
    const anthropicMessages = groupMessages(messages).map((group) => {
      const m = group[0];
      if (m.role === 'tool')
        return {
          role: 'user',
          content: group.map((result) => ({
            type: 'tool_result',
            tool_use_id: result.toolCallId,
            content: result.content,
          })),
        };
      if (m.role === 'assistant' && m.toolCalls?.length)
        return {
          role: 'assistant',
          content: [
            ...(m.content ? [{ type: 'text', text: m.content }] : []),
            ...m.toolCalls.map((tc) => ({ type: 'tool_use', id: tc.id, name: tc.name, input: tc.arguments })),
          ],
        };
      return { role: m.role, content: m.content };
    });
    const anthropicTools = tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.inputSchema,
    }));
    const res = await fetch(`${baseUrl}/messages`, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        system: systemText || undefined,
        messages: anthropicMessages,
        temperature,
        max_tokens: maxOutputTokens,
        ...(anthropicTools.length > 0 ? { tools: anthropicTools } : {}),
      }),
      signal,
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(
        redactSecrets(`Anthropic error HTTP ${res.status}: ${errBody.slice(0, 300)}`, [apiKey]),
      );
    }
    const json = (await res.json()) as {
      content?: Array<{
        type: string;
        text?: string;
        id?: string;
        name?: string;
        input?: Record<string, unknown>;
      }>;
      stop_reason?: string;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const blocks = json.content ?? [];
    const text = blocks
      .filter((b) => b.type === 'text')
      .map((b) => b.text ?? '')
      .join('');
    const toolCalls = blocks
      .filter((b) => b.type === 'tool_use')
      .map((b) => ({
        id: b.id ?? `call_${Date.now()}`,
        name: b.name ?? '',
        arguments: b.input ?? {},
      }));
    const usage = json.usage
      ? {
          promptTokens: json.usage.input_tokens ?? null,
          completionTokens: json.usage.output_tokens ?? null,
          totalTokens:
            json.usage.input_tokens != null && json.usage.output_tokens != null
              ? json.usage.input_tokens + json.usage.output_tokens
              : null,
        }
      : null;
    return { text, toolCalls, usage, finishReason: json.stop_reason ?? 'end_turn' };
  }

  if (connection.providerId === 'ollama') {
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: 'Bearer ' + apiKey } : {}),
      },
      body: JSON.stringify({
        model,
        stream: false,
        messages: messages.map((m) => ({
          role: m.role,
          content: m.content,
          tool_name: m.toolName,
          tool_calls: m.toolCalls?.map((tc) => ({ function: { name: tc.name, arguments: tc.arguments } })),
        })),
        ...(tools.length
          ? {
              tools: tools.map((t) => ({
                type: 'function',
                function: { name: t.name, description: t.description, parameters: t.inputSchema },
              })),
            }
          : {}),
        options: { temperature, num_predict: maxOutputTokens },
      }),
      signal,
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Ollama error HTTP ${res.status}: ${errBody.slice(0, 300)}`);
    }
    const json = (await res.json()) as {
      message?: {
        content?: string;
        tool_calls?: Array<{ function: { name: string; arguments: Record<string, unknown> } }>;
      };
      done_reason?: string;
      prompt_eval_count?: number;
      eval_count?: number;
    };
    const p = json.prompt_eval_count ?? null;
    const c = json.eval_count ?? null;
    return {
      text: json.message?.content ?? '',
      toolCalls: (json.message?.tool_calls ?? []).map((call, index) => ({
        id: 'local_' + index,
        name: call.function.name,
        arguments: call.function.arguments,
      })),
      usage:
        p !== null || c !== null
          ? { promptTokens: p, completionTokens: c, totalTokens: p !== null && c !== null ? p + c : null }
          : null,
      finishReason: json.done_reason ?? 'stop',
    };
  }

  // OpenAI-compatible chat completions
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const openAiMessages = messages.map((m) => {
    if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length > 0) {
      return {
        role: 'assistant',
        content: m.content || null,
        tool_calls: m.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: { name: tc.name, arguments: JSON.stringify(tc.arguments) },
        })),
      };
    }
    if (m.role === 'tool') {
      return {
        role: 'tool',
        tool_call_id: m.toolCallId ?? 'call_0',
        content: m.content,
      };
    }
    return { role: m.role, content: m.content };
  });

  const openAiTools = tools.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.inputSchema,
    },
  }));

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    redirect: 'error',
    headers,
    body: JSON.stringify({
      model,
      messages: openAiMessages,
      temperature,
      max_tokens: maxOutputTokens,
      ...(openAiTools.length > 0 ? { tools: openAiTools, tool_choice: 'auto' } : {}),
    }),
    signal,
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(redactSecrets(`Provider error HTTP ${res.status}: ${errBody.slice(0, 300)}`, [apiKey]));
  }

  const json = (await res.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{ id: string; function?: { name?: string; arguments?: string } }>;
      };
      finish_reason?: string;
    }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  };

  const choice = json.choices?.[0];
  const toolCalls = (choice?.message?.tool_calls ?? []).map((tc) => {
    let args: Record<string, unknown> = {};
    try {
      args = JSON.parse(tc.function?.arguments || '{}') as Record<string, unknown>;
    } catch {
      throw new Error('Model returned invalid tool arguments. No action was taken.');
    }
    if (!args || typeof args !== 'object' || Array.isArray(args))
      throw new Error('Tool arguments must be an object.');
    return {
      id: tc.id || `call_${Date.now()}`,
      name: tc.function?.name || '',
      arguments: args,
    };
  });

  const usage = json.usage
    ? {
        promptTokens: json.usage.prompt_tokens ?? null,
        completionTokens: json.usage.completion_tokens ?? null,
        totalTokens: json.usage.total_tokens ?? null,
      }
    : null;

  return {
    text: choice?.message?.content ?? '',
    toolCalls,
    usage,
    finishReason: choice?.finish_reason ?? 'stop',
  };
}

export async function fetchOpenRouterModels(
  apiKey?: string,
  baseUrlOverride?: string,
): Promise<{
  ok: boolean;
  models: Array<{
    id: string;
    name: string;
    provider: string;
    description: string;
    contextLength: number | null;
    pricingPromptPerMillion: number | null;
    pricingCompletionPerMillion: number | null;
    supportsTools: boolean;
    supportsVision: boolean;
    supportsReasoning: boolean;
    supportsStructuredOutputs: boolean;
  }>;
  message: string;
}> {
  const baseUrl = normalizeBaseUrl(baseUrlOverride || 'https://openrouter.ai/api/v1');
  const urlCheck = validateOutboundUrl(baseUrl, { allowPrivateLocal: false });
  if (!urlCheck.ok) {
    return { ok: false, models: [], message: urlCheck.reason };
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
    'X-Title': 'Veylopic Studio',
  };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 14000);
  try {
    const res = await fetch(`${baseUrl}/models`, { headers, signal: ctrl.signal });
    if (!res.ok) {
      const text = await res.text();
      return {
        ok: false,
        models: [],
        message: redactSecrets(
          `OpenRouter returned HTTP ${res.status}: ${text.slice(0, 220)}`,
          apiKey ? [apiKey] : [],
        ),
      };
    }
    const json = (await res.json()) as {
      data?: Array<{
        id?: string;
        name?: string;
        description?: string;
        context_length?: number;
        pricing?: { prompt?: string; completion?: string };
        supported_parameters?: string[];
        architecture?: { input_modalities?: string[] };
      }>;
    };
    const parsePrice = (raw?: string): number | null => {
      if (!raw) return null;
      const val = Number(raw);
      if (!Number.isFinite(val) || val < 0) return null;
      return Math.round(val * 1_000_000 * 1000) / 1000;
    };
    const models = (json.data ?? [])
      .filter((m) => Boolean(m.id))
      .map((m) => {
        const id = m.id!;
        const provider = id.includes('/') ? id.split('/')[0] : 'openrouter';
        const params = m.supported_parameters ?? [];
        const inputs = m.architecture?.input_modalities ?? [];
        return {
          id,
          name: m.name || id,
          provider,
          description: (m.description || '').slice(0, 220),
          contextLength: typeof m.context_length === 'number' ? m.context_length : null,
          pricingPromptPerMillion: parsePrice(m.pricing?.prompt),
          pricingCompletionPerMillion: parsePrice(m.pricing?.completion),
          supportsTools: params.includes('tools') || params.includes('tool_choice'),
          supportsVision: inputs.includes('image'),
          supportsReasoning: params.includes('reasoning') || params.includes('include_reasoning'),
          supportsStructuredOutputs:
            params.includes('structured_outputs') || params.includes('response_format'),
        };
      });
    return {
      ok: true,
      models,
      message: `Loaded ${models.length} live model(s) from OpenRouter.`,
    };
  } catch (err) {
    return {
      ok: false,
      models: [],
      message: redactSecrets(
        `Failed to fetch OpenRouter catalog: ${err instanceof Error ? err.message : 'network error'}`,
        apiKey ? [apiKey] : [],
      ),
    };
  } finally {
    clearTimeout(timer);
  }
}
