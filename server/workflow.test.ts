import assert from 'node:assert/strict';
import test from 'node:test';
import { chunkText, searchKnowledge } from './knowledge';
import { workflowInput, workflowToolInput, evaluateConditionExpression, validateWorkflow } from './workflow';
import type { KnowledgeDocument } from '../src/shared/types';

test('workflow validator detects cycles and orders valid DAG topologically', () => {
  const valid = validateWorkflow({
    nodes: [
      { id: 'a', type: 'studioNode', position: { x: 0, y: 0 }, data: { label: 'Start', nodeType: 'start' } },
      { id: 'b', type: 'studioNode', position: { x: 100, y: 0 }, data: { label: 'Tool', nodeType: 'tool' } },
      { id: 'c', type: 'studioNode', position: { x: 200, y: 0 }, data: { label: 'End', nodeType: 'end' } },
    ],
    edges: [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'b', target: 'c' },
    ],
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.executionOrder, ['a', 'b', 'c']);

  const cyclic = validateWorkflow({
    nodes: [
      { id: 'a', type: 'studioNode', position: { x: 0, y: 0 }, data: { label: 'Start', nodeType: 'start' } },
      { id: 'b', type: 'studioNode', position: { x: 100, y: 0 }, data: { label: 'Tool', nodeType: 'tool' } },
    ],
    edges: [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'b', target: 'a' },
    ],
  });
  assert.equal(cyclic.valid, false);
});

test('condition evaluator handles supported predicates safely', () => {
  assert.equal(evaluateConditionExpression('length > 5', 'Veylopic'), true);
  assert.equal(evaluateConditionExpression('length > 20', 'Veylopic'), false);
  assert.equal(evaluateConditionExpression('contains("studio")', 'Veylopic Studio'), true);
  assert.equal(evaluateConditionExpression('not_contains("error")', 'All good'), true);
  assert.equal(evaluateConditionExpression('non_empty', '  '), false);
});

test('knowledge chunking and TF-IDF search return ranked matches', () => {
  const chunks = chunkText(
    'Veylopic Studio supports local Ollama models and encrypted BYOK credentials.',
    60,
    10,
  );
  assert.ok(chunks.length >= 1);
  const doc: KnowledgeDocument = {
    id: 'doc_1',
    workspaceId: 'ws_default',
    title: 'Provider Guide',
    filename: 'providers.md',
    mimeType: 'text/markdown',
    sizeBytes: 100,
    status: 'indexed',
    chunkCount: chunks.length,
    chunks,
    errorMessage: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const hits = searchKnowledge([doc], 'Ollama encrypted credentials', 3);
  assert.ok(hits.length >= 1);
  assert.equal(hits[0].documentId, 'doc_1');
});

test('disconnected workflow nodes cannot run', () => {
  const nodes = ['start', 'end'].map((id) => ({
    id,
    type: 'studioNode',
    position: { x: 0, y: 0 },
    data: { label: id, nodeType: id as 'start' | 'end' },
  }));
  assert.equal(validateWorkflow({ nodes, edges: [] }).valid, false);
});
test('closed branches skip descendants and joins only consume active inputs', () => {
  const edges = [
    { id: 'a', source: 'first', target: 'join' },
    { id: 'b', source: 'second', target: 'join' },
  ];
  const out = new Map<string, string>();
  assert.equal(workflowInput(edges, 'join', out, 'stale'), null);
  out.set('second', 'two');
  assert.equal(workflowInput(edges, 'join', out, 'stale'), 'two');
  out.set('first', 'one');
  assert.equal(workflowInput(edges, 'join', out, ''), 'one\ntwo');
});
test('workflow input preserves quotes, newlines, backslashes and literal dollars', () => {
  const text = 'A "quote"\nfolder\\item $&';
  assert.deepEqual(workflowToolInput('{"text":"{{input}}"}', text), { text });
});
