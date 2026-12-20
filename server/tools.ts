import { safeFetch } from './security';
import type { ToolDefinition } from '../src/shared/types';

/**
 * Safe recursive-descent arithmetic expression parser (NO eval or Function).
 * Supports +, -, *, /, %, ^, parentheses, unary +/-, and basic Math constants/functions.
 */
export function evaluateMathExpression(expr: string): number {
  const tokens: Array<{ type: 'num' | 'op' | 'id' | 'lp' | 'rp' | 'comma'; value: string }> = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        num += expr[i++];
      }
      if (!/^\d*\.?\d+$/.test(num)) {
        throw new Error(`Invalid number literal "${num}"`);
      }
      tokens.push({ type: 'num', value: num });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) {
        id += expr[i++];
      }
      tokens.push({ type: 'id', value: id.toLowerCase() });
      continue;
    }
    if ('+-*/%^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lp', value: ch });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rp', value: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ch });
      i++;
      continue;
    }
    throw new Error(`Unexpected character "${ch}" in expression.`);
  }

  if (tokens.length === 0) throw new Error('Expression is empty.');

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const funcs: Record<string, (...args: number[]) => number> = {
    abs: (x) => Math.abs(x),
    sqrt: (x) => Math.sqrt(x),
    round: (x, d = 0) => {
      const factor = Math.pow(10, d);
      return Math.round(x * factor) / factor;
    },
    floor: (x) => Math.floor(x),
    ceil: (x) => Math.ceil(x),
    min: (...args) => Math.min(...args),
    max: (...args) => Math.max(...args),
    pow: (a, b) => Math.pow(a, b),
    log: (x) => Math.log(x),
    sin: (x) => Math.sin(x),
    cos: (x) => Math.cos(x),
    tan: (x) => Math.tan(x),
  };

  function parseExpression(): number {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek()?.type === 'op' && (peek()!.value === '*' || peek()!.value === '/' || peek()!.value === '%')) {
      const op = consume().value;
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero.');
        left /= right;
      } else {
        if (right === 0) throw new Error('Modulo by zero.');
        left %= right;
      }
    }
    return left;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (peek()?.type === 'op' && peek()!.value === '^') {
      consume();
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek()?.type === 'op' && peek()!.value === '+') {
      consume();
      return parseUnary();
    }
    if (peek()?.type === 'op' && peek()!.value === '-') {
      consume();
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression.');
    if (tok.type === 'num') {
      consume();
      return Number(tok.value);
    }
    if (tok.type === 'lp') {
      consume();
      const val = parseExpression();
      if (peek()?.type !== 'rp') throw new Error('Missing closing parenthesis.');
      consume();
      return val;
    }
    if (tok.type === 'id') {
      consume();
      if (tok.value === 'pi') return Math.PI;
      if (tok.value === 'e') return Math.E;
      if (peek()?.type === 'lp') {
        const fn = funcs[tok.value];
        if (!fn) throw new Error(`Unsupported function "${tok.value}"`);
        consume();
        const args: number[] = [];
        if (peek()?.type !== 'rp') {
          args.push(parseExpression());
          while (peek()?.type === 'comma') {
            consume();
            args.push(parseExpression());
          }
        }
        if (peek()?.type !== 'rp') throw new Error(`Missing ")" after ${tok.value}(...)`);
        consume();
        return fn(...args);
      }
      throw new Error(`Unknown identifier "${tok.value}"`);
    }
    throw new Error(`Unexpected token "${tok.value}"`);
  }

  const result = parseExpression();
  if (pos < tokens.length) {
    throw new Error(`Unexpected trailing token "${tokens[pos].value}"`);
  }
  if (!Number.isFinite(result)) {
    throw new Error('Result is not a finite number.');
  }
  return result;
}

export function getBuiltinTools(workspaceId: string): ToolDefinition[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'tool_calculator',
      workspaceId,
      name: 'calculator',
      displayName: 'Calculator',
      description: 'Safely evaluate arithmetic expressions, percentages, powers, and common math functions without code execution.',
      category: 'builtin',
      enabled: true,
      requiresApproval: false,
      inputSchema: {
        type: 'object',
        properties: {
          expression: {
            type: 'string',
            description: 'Arithmetic expression, e.g. "((12 + 8) * 3) / 4" or "round(sqrt(144) * 1.18, 2)"',
          },
        },
        required: ['expression'],
      },
      outputDescription: 'Returns { expression, result } as a finite number.',
      config: {},
      executionCount: 0,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      createdAt: now,
    },
    {
      id: 'tool_datetime',
      workspaceId,
      name: 'datetime',
      displayName: 'Date & Time',
      description: 'Get the current UTC or timezone-adjusted date/time, convert timestamps, or compute day differences.',
      category: 'builtin',
      enabled: true,
      requiresApproval: false,
      inputSchema: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            description: 'Operation to perform.',
            enum: ['now', 'diff_days', 'format'],
          },
          timezone: {
            type: 'string',
            description: 'IANA timezone name (e.g. "UTC", "America/New_York", "Asia/Tokyo").',
          },
          dateA: {
            type: 'string',
            description: 'ISO date string for diff_days or format.',
          },
          dateB: {
            type: 'string',
            description: 'Second ISO date string for diff_days.',
          },
        },
        required: ['action'],
      },
      outputDescription: 'Returns formatted ISO string, local timezone display, unix timestamp, or day difference.',
      config: {},
      executionCount: 0,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      createdAt: now,
    },
    {
      id: 'tool_text_processor',
      workspaceId,
      name: 'text_processor',
      displayName: 'Text Processor',
      description: 'Inspect text metrics (words, chars, lines), extract URLs/emails, normalize whitespace, or transform case.',
      category: 'builtin',
      enabled: true,
      requiresApproval: false,
      inputSchema: {
        type: 'object',
        properties: {
          text: {
            type: 'string',
            description: 'Input text to process.',
          },
          operation: {
            type: 'string',
            description: 'Operation to perform on the text.',
            enum: ['stats', 'extract_urls', 'extract_emails', 'uppercase', 'lowercase', 'slugify', 'dedupe_lines'],
          },
        },
        required: ['text', 'operation'],
      },
      outputDescription: 'Returns processed text or extracted array with basic metadata.',
      config: {},
      executionCount: 0,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      createdAt: now,
    },
    {
      id: 'tool_json_parser',
      workspaceId,
      name: 'json_parser',
      displayName: 'JSON Parser',
      description: 'Validate JSON payloads, extract keys, pretty-print, minify, or query values via dot notation.',
      category: 'builtin',
      enabled: true,
      requiresApproval: false,
      inputSchema: {
        type: 'object',
        properties: {
          json: {
            type: 'string',
            description: 'Raw JSON string to parse.',
          },
          operation: {
            type: 'string',
            description: 'Operation to apply.',
            enum: ['validate', 'pretty', 'minify', 'keys', 'query'],
          },
          path: {
            type: 'string',
            description: 'Dot-separated path for query operation, e.g. "user.roles.0".',
          },
        },
        required: ['json', 'operation'],
      },
      outputDescription: 'Returns { valid, result } or structured error details.',
      config: {},
      executionCount: 0,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      createdAt: now,
    },
    {
      id: 'tool_http_request',
      workspaceId,
      name: 'http_request',
      displayName: 'HTTP Request (Guarded)',
      description: 'Perform outbound HTTP GET/POST requests with private-network blocking, redirect checks, timeout, and size limits.',
      category: 'builtin',
      enabled: true,
      requiresApproval: true,
      inputSchema: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: 'Public https:// or http:// URL.',
          },
          method: {
            type: 'string',
            description: 'HTTP method.',
            enum: ['GET', 'POST', 'HEAD'],
          },
          body: {
            type: 'string',
            description: 'Optional JSON body string for POST requests.',
          },
        },
        required: ['url'],
      },
      outputDescription: 'Returns HTTP status, resolved URL, selected headers, and bounded response text.',
      config: { timeoutMs: 8000, maxBytes: 64000 },
      executionCount: 0,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      createdAt: now,
    },
  ];
}

export async function executeTool(
  tool: ToolDefinition,
  input: Record<string, unknown>,
  options: { signal?:AbortSignal;allowedDomains?: string[]; allowPrivateLocal?: boolean } = {},
): Promise<unknown> {
  if (tool.name === 'calculator') {
    const expr = String(input.expression ?? '');
    if (!expr.trim()) throw new Error('Missing required parameter "expression".');
    const result = evaluateMathExpression(expr);
    return { expression: expr, result };
  }

  if (tool.name === 'datetime') {
    const action = String(input.action ?? 'now');
    const tz = String(input.timezone ?? 'UTC');
    if (action === 'now') {
      const now = new Date();
      let formatted: string;
      try {
        formatted = new Intl.DateTimeFormat('en-US', {
          dateStyle: 'full',
          timeStyle: 'long',
          timeZone: tz,
        }).format(now);
      } catch {
        throw new Error(`Invalid IANA timezone "${tz}".`);
      }
      return { iso: now.toISOString(), timezone: tz, formatted, unixSeconds: Math.floor(now.getTime() / 1000) };
    }
    if (action === 'diff_days') {
      const a = new Date(String(input.dateA ?? ''));
      const b = new Date(String(input.dateB ?? ''));
      if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) {
        throw new Error('Both "dateA" and "dateB" must be valid date strings.');
      }
      const diffMs = b.getTime() - a.getTime();
      return {
        dateA: a.toISOString(),
        dateB: b.toISOString(),
        diffDays: Number((diffMs / 86_400_000).toFixed(4)),
        diffHours: Number((diffMs / 3_600_000).toFixed(2)),
      };
    }
    if (action === 'format') {
      const d = new Date(String(input.dateA ?? new Date().toISOString()));
      if (Number.isNaN(d.getTime())) throw new Error('"dateA" must be a valid date string.');
      const formatted = new Intl.DateTimeFormat('en-US', {
        dateStyle: 'full',
        timeStyle: 'medium',
        timeZone: tz,
      }).format(d);
      return { iso: d.toISOString(), timezone: tz, formatted };
    }
    throw new Error(`Unsupported datetime action "${action}".`);
  }

  if (tool.name === 'text_processor') {
    const text = String(input.text ?? '');
    const op = String(input.operation ?? 'stats');
    switch (op) {
      case 'stats': {
        const words = text.trim() ? text.trim().split(/\s+/).length : 0;
        const lines = text ? text.split(/\r?\n/).length : 0;
        const sentences = text.trim() ? text.split(/[.!?]+/).filter((s) => s.trim().length > 0).length : 0;
        return {
          characters: text.length,
          charactersNoSpaces: text.replace(/\s/g, '').length,
          words,
          lines,
          sentences,
          estimatedTokens: Math.ceil(text.length / 4),
        };
      }
      case 'extract_urls': {
        const matches = text.match(/https?:\/\/[^\s"'<>)\]]+/gi) ?? [];
        return { count: matches.length, urls: Array.from(new Set(matches)) };
      }
      case 'extract_emails': {
        const matches = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [];
        return { count: matches.length, emails: Array.from(new Set(matches)) };
      }
      case 'uppercase':
        return { result: text.toUpperCase() };
      case 'lowercase':
        return { result: text.toLowerCase() };
      case 'slugify':
        return {
          result: text
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9\s-]/g, '')
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-'),
        };
      case 'dedupe_lines': {
        const unique = Array.from(new Set(text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)));
        return { count: unique.length, result: unique.join('\n') };
      }
      default:
        throw new Error(`Unsupported text operation "${op}".`);
    }
  }

  if (tool.name === 'json_parser') {
    const raw = String(input.json ?? '');
    const op = String(input.operation ?? 'validate');
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      return { valid: false, error: err instanceof Error ? err.message : 'Invalid JSON' };
    }
    switch (op) {
      case 'validate':
        return {
          valid: true,
          type: Array.isArray(parsed) ? 'array' : typeof parsed,
          topLevelKeys: parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? Object.keys(parsed) : undefined,
          length: Array.isArray(parsed) ? parsed.length : undefined,
        };
      case 'pretty':
        return { valid: true, result: JSON.stringify(parsed, null, 2) };
      case 'minify':
        return { valid: true, result: JSON.stringify(parsed) };
      case 'keys':
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return { valid: true, keys: Object.keys(parsed) };
        }
        return { valid: true, keys: [], note: 'Value is not a JSON object.' };
      case 'query': {
        const path = String(input.path ?? '').trim();
        if (!path) return { valid: true, result: parsed };
        let current: unknown = parsed;
        for (const seg of path.split('.')) {
          if (current !== null && typeof current === 'object' && seg in (current as Record<string, unknown>)) {
            current = (current as Record<string, unknown>)[seg];
          } else {
            return { valid: true, found: false, path, result: null };
          }
        }
        return { valid: true, found: true, path, result: current };
      }
      default:
        throw new Error(`Unsupported json_parser operation "${op}".`);
    }
  }

  if (tool.name === 'http_request') {
    const url = String(input.url ?? '').trim();
    const method = String(input.method ?? 'GET').toUpperCase();
    if (!['GET', 'POST', 'HEAD'].includes(method)) {
      throw new Error(`Method "${method}" is not permitted by the guarded HTTP tool.`);
    }
    const headers: Record<string, string> = { 'User-Agent': 'Veylopic-Studio/1.0' };
    let body: string | undefined;
    if (method === 'POST' && input.body) {
      headers['Content-Type'] = 'application/json';
      body = typeof input.body === 'string' ? input.body : JSON.stringify(input.body);
    }
    const res = await safeFetch(url, {
      method,
      headers,
      body,
      timeoutMs: Number(tool.config?.timeoutMs ?? 8000),
      maxBytes: Number(tool.config?.maxBytes ?? 64000),
      signal:options.signal,allowPrivateLocal: options.allowPrivateLocal,
      allowedDomains: options.allowedDomains,
    });
    return {
      status: res.status,
      url: res.url,
      contentType: res.headers['content-type'] ?? '',
      body: res.body,
    };
  }

  if (tool.category === 'webhook' || tool.category === 'openapi') {
    const url = String(tool.config?.url ?? '').trim();
    if (!url) throw new Error('Tool endpoint URL is not configured.');
    const method = String(tool.config?.method ?? 'POST').toUpperCase();
    const cfgHeaders = (tool.config?.headers as Record<string, string> | undefined) ?? {};
    const timeoutMs = Number(tool.config?.timeoutMs ?? 10000);
    const res = await safeFetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Veylopic-Studio/1.0',
        ...cfgHeaders,
      },
      body: method === 'GET' || method === 'HEAD' ? undefined : JSON.stringify(input),
      timeoutMs,
      maxBytes: 128_000,
      signal:options.signal,allowPrivateLocal: options.allowPrivateLocal,
      allowedDomains: options.allowedDomains,
    });
    return { status: res.status, url: res.url, body: res.body };
  }

  if (tool.category === 'custom') {
    const template = String(tool.config?.responseTemplate ?? '{"ok":true,"echo":{{input}}}');
    const serialized = template.replace('{{input}}', JSON.stringify(input));
    try {
      return JSON.parse(serialized);
    } catch {
      return { output: serialized };
    }
  }

  throw new Error(`No server handler registered for tool "${tool.name}" (${tool.category}).`);
}
