import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';

function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(), 'studio-check-'));
  return {
    dir,
    env: {
      ...process.env,
      OPENAGENT_DATA_DIR: dir,
      OPENAGENT_AUTH_MODE: 'local',
      OPENAGENT_HOST: '127.0.0.1',
      OPENAGENT_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
    },
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}
test('invalid or newer database files are preserved', (t) => {
  const { dir, env, cleanup } = workspace(t);
  t.after(cleanup);
  const file = join(dir, 'openagent.db.json');
  for (const content of ['{"interrupted":', '{"schemaVersion":99}']) {
    writeFileSync(file, content);
    const r = spawnSync(
      process.execPath,
      ['--import', 'tsx', '--input-type=module', '-e', "import './server/store.ts'"],
      { env, encoding: 'utf8', windowsHide: true, timeout: 9000 },
    );
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Cannot load the existing workspace/);
    assert.equal(readFileSync(file, 'utf8'), content);
  }
});
test('protected mode refuses to launch without a passcode', (t) => {
  const { env, cleanup } = workspace(t);
  t.after(cleanup);
  const r = spawnSync(process.execPath, ['--import', 'tsx', 'server.ts', '--production'], {
    env: { ...env, PORT: '0', OPENAGENT_ADMIN_PASSCODE: '', OPENAGENT_AUTH_MODE: 'protected' },
    encoding: 'utf8',
    windowsHide: true,
    timeout: 9000,
  });
  assert.match(r.stderr, /OPENAGENT_ADMIN_PASSCODE/);
});
test('workspace isolation, workflow validation, branch and tool behavior, persistence after restart', async (t) => {
  const { env, cleanup } = workspace(t);
  const free = createServer();
  free.listen(0, '127.0.0.1');
  await once(free, 'listening');
  const port = free.address().port;
  await new Promise((r) => free.close(r));
  const base = 'http://127.0.0.1:' + port + '/api';
  let server;
  async function stop() {
    if (server?.exitCode === null && server.signalCode === null) {
      const ended = once(server, 'exit');
      server.kill();
      await ended;
    }
  }
  t.after(async () => {
    await stop();
    cleanup();
  });
  async function start() {
    server = spawn(process.execPath, ['--import', 'tsx', 'server.ts', '--production'], {
      env: { ...env, PORT: String(port) },
      windowsHide: true,
    });
    server.stderr.pipe(process.stderr);
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(base + '/health')).ok) return;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('Server failed to start');
  }
  await start();
  async function api(path, body, workspaceId = 'ws_default', expected = 200, method = body ? 'POST' : 'GET') {
    const r = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Workspace-Id': workspaceId },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(7000),
    });
    assert.equal(r.status, expected, path);
    if (r.headers.get('Content-Type').includes('text/event-stream')) {
      return (await r.text())
        .split('\n')
        .filter((s) => s.startsWith('data: '))
        .map((s) => JSON.parse(s.slice(6)));
    }
    return r.json();
  }
  const id = (await api('/workspaces', { name: 'Other' }, undefined, 201)).workspace.id;
  await api('/agents', undefined, 'ws_missing', 404);
  const { agent } = await api(
    '/agents',
    {
      name: 'First agent',
      systemInstructions: 'Keep these instructions',
      description: 'My description',
      modelName: 'my-model',
      enabledToolIds: ['tool_calculator'],
    },
    undefined,
    201,
  );
  for (const status of ['archived', 'active']) {
    const updated = (await api('/agents/' + agent.id, { status }, undefined, 200, 'PATCH')).agent;
    for (const key of ['modelName', 'systemInstructions', 'description', 'enabledToolIds'])
      assert.deepEqual(updated[key], agent[key]);
  }
  const pkg = await api('/agents/' + agent.id + '/export');
  assert.equal(pkg.secretsIncluded, false);
  const imported = (await api('/agents/import', pkg, id, 201)).agent;
  assert.equal(imported.providerConnectionId, null);
  assert.equal(imported.systemInstructions, agent.systemInstructions);
  await api('/agents/' + imported.id, undefined, id, 200, 'DELETE');
  for (const scope of ['persistent', 'session'])
    await api('/memories', { agentId: agent.id, scope, key: scope, value: 'test ' + scope }, undefined, 201);
  assert.equal((await api('/memories')).memories.length, 2);
  assert.ok(
    !readFileSync(join(env.OPENAGENT_DATA_DIR, 'openagent.db.json'), 'utf8').includes('test session'),
  );
  assert.equal((await api('/agents', undefined, id)).agents.length, 0);
  const wf = (await api('/workflows')).workflows[0];
  const path = '/workflows/' + wf.id;
  await api(path + '/run', {}, id, 404);
  await api(path, { nodes: [{ invalid: true }] }, undefined, 400, 'PATCH');
  const data = 'Line 1\n"Dollar $&" \\path';
  const ok = await api(path + '/run', { input: data });
  assert.equal(ok.at(-1).status, 'completed');
  wf.nodes.find((n) => n.data.nodeType === 'condition').data.conditionExpression = 'length > 999999';
  await api(path, wf, undefined, 200, 'PATCH');
  const result = await api(path + '/run', {});
  assert.equal(result.filter((e) => e.type === 'node_skipped').length, 2);
  const tool = wf.nodes.find((n) => n.data.nodeType === 'tool');
  tool.data.toolId = 'tool_http_request';
  const http = (await api('/tools')).tools.find((t) => t.name === 'http_request');
  tool.data.toolId = http.id;
  await api(path, wf, undefined, 200, 'PATCH');
  const denied = await api(path + '/run', {});
  assert.equal(denied.at(-1).status, 'failed');
  assert.match(denied.find((e) => e.type === 'node_error').error, /approval required/i);
  await stop();
  await start();
  assert.deepEqual(
    (await api('/memories')).memories.map((m) => m.scope),
    ['persistent'],
  );
  assert.equal((await api('/agents')).agents[0].name, 'First agent');
  assert.equal((await api('/agents', undefined, id)).agents.length, 0);
});

test('two independent self-hosted servers share no credentials, data or default provider', async (t) => {
  const servers = [];
  const installations = [];
  t.after(async () => {
    for (const p of servers)
      if (p.exitCode === null && p.signalCode === null) {
        const done = once(p, 'exit');
        p.kill();
        await done;
      }
    for (const i of installations) i.cleanup();
  });
  async function launch() {
    const w = workspace(t);
    installations.push(w);
    const portServer = createServer();
    portServer.listen(0, '127.0.0.1');
    await once(portServer, 'listening');
    const port = portServer.address().port;
    await new Promise((r) => portServer.close(r));
    const base = 'http://127.0.0.1:' + port + '/api';
    const p = spawn(process.execPath, ['--import', 'tsx', 'server.ts', '--production'], {
      env: { ...w.env, PORT: String(port) },
      windowsHide: true,
    });
    servers.push(p);
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(base + '/health')).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    return async (path, body) => {
      const res = await fetch(base + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      assert.ok(res.ok);
      return res.json();
    };
  }
  const a = await launch(),
    b = await launch();
  assert.deepEqual((await a('/providers')).providers, []);
  const secret = randomBytes(20).toString('hex');
  await a('/providers', { name: 'Owner only', providerId: 'openai', apiKey: secret });
  await a('/agents', { name: 'Owner agent' });
  assert.equal((await a('/providers')).providers.length, 1);
  assert.deepEqual((await b('/providers')).providers, []);
  assert.deepEqual((await b('/agents')).agents, []);
  for (const w of installations)
    assert.ok(!readFileSync(join(w.dir, 'openagent.db.json'), 'utf8').includes(secret));
});
