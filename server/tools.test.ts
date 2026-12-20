import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateMathExpression, executeTool, getBuiltinTools } from './tools';

test('safe math parser evaluates arithmetic and functions without eval', () => {
  assert.equal(evaluateMathExpression('((12 + 8) * 3) / 4'), 15);
  assert.equal(evaluateMathExpression('2 ^ 8'), 256);
  assert.equal(evaluateMathExpression('round(sqrt(144) * 1.18, 2)'), 14.16);
  assert.equal(evaluateMathExpression('-5 + 12'), 7);
  assert.throws(() => evaluateMathExpression('1 / 0'));
  assert.throws(() => evaluateMathExpression('process.exit(1)'));
});

test('built-in calculator, text_processor, and json_parser execute accurately', async () => {
  const tools = getBuiltinTools('ws_test');
  const calc = tools.find((t) => t.name === 'calculator')!;
  const txt = tools.find((t) => t.name === 'text_processor')!;
  const jp = tools.find((t) => t.name === 'json_parser')!;

  const calcRes = (await executeTool(calc, { expression: '15 * 4' })) as { result: number };
  assert.equal(calcRes.result, 60);

  const txtRes = (await executeTool(txt, {
    text: 'Hello world! Visit https://example.com',
    operation: 'extract_urls',
  })) as { count: number; urls: string[] };
  assert.equal(txtRes.count, 1);
  assert.equal(txtRes.urls[0], 'https://example.com');

  const jsonRes = (await executeTool(jp, {
    json: '{"user":{"roles":["admin","editor"]}}',
    operation: 'query',
    path: 'user.roles.1',
  })) as { found: boolean; result: string };
  assert.equal(jsonRes.found, true);
  assert.equal(jsonRes.result, 'editor');
});
