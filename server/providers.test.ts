import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { StoredProviderConnection } from './store';
import type { ProviderMessage } from './providers';
import { getBuiltinTools } from './tools';
import { PROVIDER_PRESETS, type ProviderId } from '../src/shared/types';

test('all provider adapters preserve a tool call and its response without network access', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-model-'));
  process.env.OPENAGENT_DATA_DIR = dir;
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const { invokeProviderChat } = await import('./providers');
  const { setSessionSecret } = await import('./store');
  setSessionSecret('mock', 'fixture');
  for (const id of Object.keys(PROVIDER_PRESETS) as ProviderId[])
    await t.test(id, async (sub) => {
      const connection = {
        id: 'mock',
        name: 'fixture',
        providerId: id,
        storageMode: 'session',
        baseUrl: 'https://provider.example/v1',
      } as StoredProviderConnection;
      const messages: ProviderMessage[] = [{ role: 'user', content: 'Calculate' }];
      const call = { name: 'calculator', arguments: { expression: '1+1' } };
      let round = 0;
      sub.mock.method(globalThis, 'fetch', async (_url: unknown, init: RequestInit) => {
        const body = JSON.parse(String(init.body));
        assert.equal(body.tools.length, 1);
        const second = round++ === 1;
        if (id === 'anthropic') {
          if (second) {
            assert.equal(body.messages[1].content[0].type, 'tool_use');
            assert.equal(body.messages[2].content[0].tool_use_id, 'tc');
          }
          return Response.json({
            content: second
              ? [{ type: 'text', text: 'two' }]
              : [{ type: 'tool_use', id: 'tc', name: call.name, input: call.arguments }],
          });
        }
        if (id === 'gemini') {
          if (second) {
            assert.equal(body.contents[1].parts[0].thoughtSignature, 'fixture');
            assert.equal(body.contents[2].parts[0].functionResponse.name, call.name);
          }
          return Response.json({
            candidates: [
              {
                content: {
                  parts: second
                    ? [{ text: 'two' }]
                    : [
                        {
                          thoughtSignature: 'fixture',
                          functionCall: { name: call.name, args: call.arguments },
                        },
                      ],
                },
              },
            ],
          });
        }
        if (id === 'ollama') {
          if (second) {
            assert.equal(body.messages[1].tool_calls[0].function.name, call.name);
            assert.equal(body.messages[2].tool_name, call.name);
          }
          return Response.json({
            message: second ? { content: 'two' } : { content: '', tool_calls: [{ function: call }] },
          });
        }
        if (second) {
          assert.equal(body.messages[1].tool_calls[0].id, 'tc');
          assert.equal(body.messages[2].tool_call_id, 'tc');
        }
        return Response.json({
          choices: [
            {
              message: second
                ? { content: 'two' }
                : {
                    tool_calls: [
                      { id: 'tc', function: { name: call.name, arguments: JSON.stringify(call.arguments) } },
                    ],
                  },
            },
          ],
        });
      });
      const params = {
        connection,
        modelName: 'fixture',
        temperature: 0,
        maxOutputTokens: 100,
        tools: getBuiltinTools('ws_default').filter((t) => t.name === call.name),
        messages,
      };
      const result = await invokeProviderChat(params);
      assert.deepEqual(result.toolCalls[0].arguments, call.arguments);
      messages.push(
        { role: 'assistant', content: '', toolCalls: result.toolCalls, originalParts: result.originalParts },
        { role: 'tool', content: '2', toolName: call.name, toolCallId: result.toolCalls[0].id },
      );
      assert.equal((await invokeProviderChat(params)).text, 'two');
    });
});
