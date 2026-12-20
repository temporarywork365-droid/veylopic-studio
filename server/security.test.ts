import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decryptSecret,
  encryptSecret,
  isPrivateOrReservedIp,
  maskSecret,
  redactSecrets,
  validateOutboundUrl,
} from './security';

test('AES-256-GCM encrypt/decrypt round trip works', () => {
  const secret = 'sk-test-example-key-1234567890';
  const encrypted = encryptSecret(secret);
  assert.ok(encrypted.startsWith('v1:'));
  assert.notEqual(encrypted, secret);
  assert.equal(decryptSecret(encrypted), secret);
});

test('maskSecret obscures sensitive values', () => {
  assert.equal(maskSecret(''), 'Not set');
  assert.equal(maskSecret('short'), '••••••••');
  assert.equal(maskSecret('sk-1234567890abcd'), 'sk-••••abcd');
});

test('redactSecrets strips known and pattern-matched API keys', () => {
  const raw = 'Error calling with sk-abc123def456ghi789 and customKeyXYZ123';
  const redacted = redactSecrets(raw, ['customKeyXYZ123']);
  assert.ok(!redacted.includes('sk-abc123def456ghi789'));
  assert.ok(!redacted.includes('customKeyXYZ123'));
  assert.ok(redacted.includes('[REDACTED]'));
});

test('SSRF guard blocks loopback, RFC1918, and cloud metadata endpoints', () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);

  assert.equal(validateOutboundUrl('http://localhost:11434', { allowPrivateLocal: false }).ok, false);
  assert.equal(validateOutboundUrl('http://169.254.169.254/latest/meta-data/', { allowPrivateLocal: true }).ok, false);
  assert.equal(validateOutboundUrl('ftp://example.com/file').ok, false);
  assert.equal(validateOutboundUrl('https://api.openai.com/v1/models', { allowPrivateLocal: false }).ok, true);
});
