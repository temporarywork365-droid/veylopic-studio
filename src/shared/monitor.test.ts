import test from 'node:test';
import assert from 'node:assert/strict';
import { clock, elapsed, recover, snapshot } from './monitor';
import type { AgentRun } from './types';
test('long timers, clock skew and frozen durations', () => {
  const r = { status: 'running', durationMs: null, startedAt: new Date(1000).toISOString() } as AgentRun;
  assert.equal(clock(elapsed(r, 90062000)), '25:01:01');
  assert.equal(elapsed(r, 500), 0);
  assert.equal(elapsed({ ...r, durationMs: 140 }, 9999), 140);
});
test('interruptions stop at last persisted event', () => {
  const r = {
    status: 'waiting_approval',
    startedAt: new Date(1000).toISOString(),
    events: [{ timestamp: new Date(1600).toISOString() }],
  } as AgentRun;
  assert.ok(recover(r, 10000));
  assert.equal(r.durationMs, 600);
  assert.equal(r.status, 'failed');
  assert.ok(!recover(r, 18000));
});
test('metrics omit prompts, results and tool arguments', () => {
  const r = {
    input: 'private',
    output: 'private',
    events: [{ message: 'private' }],
    toolInvocations: [{ toolName: 'Clock', input: { key: 'private' } }],
  } as unknown as AgentRun;
  assert.ok(!JSON.stringify(snapshot(r)).includes('private'));
  assert.equal(snapshot(r).tools[0].name, 'Clock');
});
