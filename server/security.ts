import crypto from 'node:crypto';
import net from 'node:net';

const ALGORITHM = 'aes-256-gcm';

let ephemeralKey: Buffer | null = null;

export function getEncryptionKeyInfo(): { key: Buffer; persistent: boolean; source: 'env' | 'ephemeral' } {
  const raw = process.env.OPENAGENT_ENCRYPTION_KEY?.trim();
  if (raw && raw.length >= 16) {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return { key: Buffer.from(raw, 'hex'), persistent: true, source: 'env' };
    }
    const derived = crypto.createHash('sha256').update(raw, 'utf8').digest();
    return { key: derived, persistent: true, source: 'env' };
  }
  if (!ephemeralKey) {
    ephemeralKey = crypto.randomBytes(32);
  }
  return { key: ephemeralKey, persistent: false, source: 'ephemeral' };
}

export function encryptSecret(plaintext: string): string {
  if (!plaintext) return '';
  const { key } = getEncryptionKeyInfo();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(payload: string): string {
  if (!payload) return '';
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted secret format.');
  }
  const { key } = getEncryptionKeyInfo();
  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const data = Buffer.from(parts[3], 'base64');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString('utf8');
}

export function maskSecret(secret: string): string {
  if (!secret) return 'Not set';
  const trimmed = secret.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 3)}••••${trimmed.slice(-4)}`;
}

export function redactSecrets(input: string, knownSecrets: string[] = []): string {
  let out = input;
  for (const s of knownSecrets) {
    if (s && s.length >= 6) {
      out = out.split(s).join('[REDACTED]');
    }
  }
  // Redact common API key patterns
  out = out.replace(/\b(sk-[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|gsk_[A-Za-z0-9]{16,}|xai-[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{16,})\b/g, '[REDACTED]');
  return out;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) {
    const octets = ip.split('.').map(Number);
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (family === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(lower.slice(7));
    }
    return false;
  }
  return false;
}

export function validateOutboundUrl(
  rawUrl: string,
  options: { allowPrivateLocal?: boolean; allowedDomains?: string[] } = {},
): { ok: true; url: URL } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: `Unsupported protocol "${parsed.protocol}". Only http: and https: are allowed.` };
  }

  const allowPrivate =
    options.allowPrivateLocal ?? process.env.OPENAGENT_ALLOW_PRIVATE_NETWORK_TOOLS === 'true';

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  const isLocalName =
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal';

  if (!allowPrivate) {
    if (isLocalName) {
      return {
        ok: false,
        reason: `Blocked request to local/internal host "${hostname}". Set OPENAGENT_ALLOW_PRIVATE_NETWORK_TOOLS=true only in trusted local installs.`,
      };
    }
    if (isPrivateOrReservedIp(hostname)) {
      return {
        ok: false,
        reason: `Blocked request to private or reserved IP "${hostname}".`,
      };
    }
  } else {
    // Even when private local is enabled for Ollama/local MCP, always block cloud metadata endpoints
    if (hostname === '169.254.169.254' || hostname === 'metadata.google.internal') {
      return { ok: false, reason: 'Cloud metadata endpoints are always blocked.' };
    }
  }

  if (options.allowedDomains && options.allowedDomains.length > 0) {
    const matched = options.allowedDomains.some((d) => {
      const domain = d.trim().toLowerCase();
      return domain && (hostname === domain || hostname.endsWith(`.${domain}`));
    });
    if (!matched) {
      return {
        ok: false,
        reason: `Host "${hostname}" is not in the agent's allowed domains list.`,
      };
    }
  }

  return { ok: true, url: parsed };
}

export async function safeFetch(
  rawUrl: string,
  init: RequestInit & { timeoutMs?: number; maxBytes?: number; allowPrivateLocal?: boolean; allowedDomains?: string[] } = {},
): Promise<{ status: number; headers: Record<string, string>; body: string; url: string }> {
  const { timeoutMs = 10000, maxBytes = 250_000, allowPrivateLocal, allowedDomains, ...rest } = init;
  const check = validateOutboundUrl(rawUrl, { allowPrivateLocal, allowedDomains });
  if (!check.ok) {
    throw new Error(check.reason);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(Math.max(timeoutMs, 1000), 30000));

  try {
    let currentUrl = check.url.toString();
    let res: Response | null = null;

    for (let redirects = 0; redirects <= 3; redirects++) {
      res = await fetch(currentUrl, {
        ...rest,
        redirect: 'manual',
        signal: init.signal?AbortSignal.any([controller.signal,init.signal]):controller.signal,
      });
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const location = res.headers.get('location');
        if (!location) break;
        const nextUrl = new URL(location, currentUrl).toString();
        const nextCheck = validateOutboundUrl(nextUrl, { allowPrivateLocal, allowedDomains });
        if (!nextCheck.ok) {
          throw new Error(`Redirect blocked: ${nextCheck.reason}`);
        }
        currentUrl = nextCheck.url.toString();
        continue;
      }
      break;
    }

    if (!res) throw new Error('No response received.');
    const reader = res.body?.getReader();
    let body = '';
    if (reader) {
      const decoder = new TextDecoder();
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.byteLength;
        if (received > maxBytes) {
          body += decoder.decode(value.subarray(0, Math.max(0, value.byteLength - (received - maxBytes))), { stream: true });
          body += '\n...[truncated due to response size limit]';
          await reader.cancel();
          break;
        }
        body += decoder.decode(value, { stream: true });
      }
      body += decoder.decode();
    }

    const headers: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      headers[k] = v;
    });

    return { status: res.status, headers, body, url: currentUrl };
  } finally {
    clearTimeout(timer);
  }
}
