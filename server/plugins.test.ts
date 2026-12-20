import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExportPluginManifest,
  pluginCreateSchema,
  pluginManifestExportSchema,
  validatePluginEndpointScheme,
} from '../src/shared/plugins';
import { getStarterPlugins } from './plugins';

test('starter plugin catalog excludes Gmail and has unique IDs', () => {
  const plugins = getStarterPlugins('ws_test');
  const ids = new Set(plugins.map((p) => p.id));
  assert.equal(ids.size, plugins.length);
  for (const p of plugins) {
    assert.equal(p.name.toLowerCase().includes('gmail'), false);
    assert.equal(p.description.toLowerCase().includes('gmail'), false);
    assert.equal(p.manifestVersion, '1.0');
  }
});

test('pluginCreateSchema validates semantic version and rejects empty actions', () => {
  const valid = pluginCreateSchema.safeParse({
    name: 'Status Checker',
    description: 'Checks a public status API endpoint.',
    category: 'api_integrations',
    version: '1.2.0',
    connectionType: 'rest_api',
    actions: [{ id: 'a1', name: 'check_status', description: 'GET status' }],
  });
  assert.equal(valid.success, true);

  const invalid = pluginCreateSchema.safeParse({
    name: 'Bad Plugin',
    description: 'Missing actions list.',
    category: 'custom',
    version: 'v1',
    connectionType: 'rest_api',
    actions: [],
  });
  assert.equal(invalid.success, false);
});

test('exported plugin manifests exclude secrets and validate against schema', () => {
  const [starter] = getStarterPlugins('ws_test');
  const exported = buildExportPluginManifest({ ...starter, hasSecret: true, maskedSecret: 'sk-***123' });
  assert.equal(exported.secretsIncluded, false);
  assert.equal('secretValue' in exported.plugin, false);
  const parsed = pluginManifestExportSchema.safeParse(exported);
  assert.equal(parsed.success, true);
});

test('validatePluginEndpointScheme blocks javascript and data URLs', () => {
  assert.equal(validatePluginEndpointScheme('https://api.example.com/v1'), true);
  assert.equal(validatePluginEndpointScheme(''), true);
  assert.equal(validatePluginEndpointScheme('javascript:alert(1)'), false);
  assert.equal(validatePluginEndpointScheme('data:text/html,<h1>x</h1>'), false);
});
