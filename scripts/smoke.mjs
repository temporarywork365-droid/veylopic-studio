import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

test(
  'protected login, provider, agent, in-flight monitor, SSE and history',
  { timeout: 25000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'oa-test-'));
    let longReply = false;
    const mock = createServer((req, res) => {
      if (req.url === '/chat/completions') {
        res.setHeader('Content-Type', 'application/json');
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          const { model } = JSON.parse(body);
          const message =
            model === 'approval'
              ? { name: 'http_request', arguments: '{}' }
              : { name: 'calculator', arguments: '{"expression":"3+4"}' };
          res.end(
            JSON.stringify({
              choices: [
                { message: { tool_calls: [{ id: 'c1', function: message }] }, finish_reason: 'tool_calls' },
              ],
              usage: { total_tokens: 7 },
            }),
          );
        });
        return;
      }
      res.setHeader('Content-Type', 'application/json');
      setTimeout(
        () =>
          res.end(
            JSON.stringify({
              message: { content: longReply ? 'Test reply'.repeat(600) : 'Test reply' },
              prompt_eval_count: 10,
              eval_count: 2,
            }),
          ),
        500,
      );
    });
    mock.listen(0, '127.0.0.1');
    await once(mock, 'listening');
    const free = createServer();
    free.listen(0, '127.0.0.1');
    await once(free, 'listening');
    const port = free.address().port;
    await new Promise((r) => free.close(r));
    const passcode = randomBytes(20).toString('hex');
    const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts', '--production'], {
      windowsHide: true,
      env: {
        ...process.env,
        OPENAGENT_DATA_DIR: dir,
        OPENAGENT_ADMIN_PASSCODE: passcode,
        OPENAGENT_AUTH_MODE: 'protected',
        OPENAGENT_HOST: '127.0.0.1',
        OPENAGENT_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
        PORT: String(port),
        OPENAGENT_ALLOW_PRIVATE_NETWORK_TOOLS: 'true',
      },
    });
    t.after(async () => {
      mock.closeAllConnections();
      mock.close();
      if (server.exitCode === null && server.signalCode === null) {
        const exit = once(server, 'exit');
        server.kill();
        await exit;
      }
      rmSync(dir, { recursive: true, force: true });
    });
    server.stderr.on('data', (data) => console.error(String(data)));
    const base = 'http://127.0.0.1:' + port + '/api';
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(base + '/health')).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal((await fetch(base + '/monitor')).status, 401);
    const headers = { 'Content-Type': 'application/json' };
    async function api(path, body) {
      const r = await fetch(base + path, {
        headers,
        method: body ? 'POST' : 'GET',
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(6000),
      });
      if (!r.ok) throw Error(await r.text());
      return path === '/runs/stream' ? r : r.json();
    }
    headers.Authorization = 'Bearer ' + (await api('/auth/login', { passcode })).token;
    const { provider } = await api('/providers', {
      name: 'Test Ollama',
      providerId: 'ollama',
      baseUrl: 'http://127.0.0.1:' + mock.address().port,
      defaultModel: 'mock',
    });
    const { agent } = await api('/agents', {
      name: 'Test agent',
      providerConnectionId: provider.id,
      modelName: 'mock',
      systemInstructions: 'Reply briefly.',
    });
    const stream = await api('/runs/stream', { agentId: agent.id, input: 'private question' });
    const { rows } = await api('/monitor');
    assert.equal(rows[0].status, 'running');
    assert.ok(!JSON.stringify(rows).includes('private question'));
    assert.match(await stream.text(), /Test reply/);
    const run = (await api('/runs/' + rows[0].id)).run;
    assert.equal(run.status, 'completed');
    assert.equal(run.usage.totalTokens, 12);
    assert.equal(run.events.at(-1).type, 'done');
    assert.equal((await api('/monitor')).rows[0].durationMs, run.durationMs);
    const second = await api('/runs/stream', { agentId: agent.id, input: 'stop this' });
    const secondId = (await api('/monitor')).rows[0].id;
    assert.equal((await api('/runs/' + secondId + '/cancel', {})).cancelled, true);
    await second.text();
    assert.equal((await api('/runs/' + secondId)).run.status, 'cancelled');
    longReply = true;
    async function stopDuring(agentId, event) {
      const r = await api('/runs/stream', { agentId, input: 'Interrupt the response' });
      const reader = r.body.getReader();
      let data = '';
      while (!data.includes('"type":"' + event + '"')) {
        const next = await reader.read();
        assert.equal(next.done, false, data.slice(-300));
        data += new TextDecoder().decode(next.value);
      }
      const id = (await api('/monitor')).rows[0].id;
      assert.equal((await api('/runs/' + id + '/cancel', {})).cancelled, true);
      while (!(await reader.read()).done) {}
      const stored = (await api('/runs/' + id)).run;
      assert.equal(stored.status, 'cancelled');
      assert.equal(stored.events.at(-1).data.status, 'cancelled');
      assert.equal((await api('/runs/' + id + '/cancel', {})).cancelled, false);
      return stored;
    }
    const partial = await stopDuring(agent.id, 'model_delta');
    assert.ok(partial.output.length > 0 && partial.output.length < 6000);
    const custom = (
      await api('/providers', {
        name: 'Tools fixture',
        providerId: 'custom',
        baseUrl: 'http://127.0.0.1:' + mock.address().port,
        apiKey: 'mock-key',
        defaultModel: 'limit',
      })
    ).provider;
    const create = async (modelName, enabledToolIds) =>
      (
        await api('/agents', {
          name: modelName,
          modelName,
          providerConnectionId: custom.id,
          enabledToolIds,
          maxSteps: 1,
        })
      ).agent;
    const limited = await create('limit', ['tool_calculator']);
    await (await api('/runs/stream', { agentId: limited.id, input: 'Compute' })).text();
    const exhausted = (await api('/runs')).runs[0];
    assert.equal(exhausted.status, 'failed');
    assert.match(exhausted.error, /Step limit/);
    assert.equal(exhausted.toolInvocations[0].status, 'completed');
    assert.equal(exhausted.usage.totalTokens, 7);
    const http = (await api('/tools')).tools.find((t) => t.name === 'http_request');
    const approval = await create('approval', [http.id]);
    const cancelled = await stopDuring(approval.id, 'tool_approval_required');
    assert.equal(cancelled.toolInvocations[0].status, 'denied');
    console.log(
      'PASS stop during display, repeated stop, step exhaustion, tool execution, approval cancellation',
    );
  },
);
