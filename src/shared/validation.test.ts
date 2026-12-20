import assert from 'node:assert/strict';
import test from 'node:test';
import { agentExportPackageSchema, buildExportAgentPackage, type Agent } from './types';

test('agent export package validates schema and excludes secrets', () => {
  const mockAgent: Agent = {
    id: 'agt_123',
    workspaceId: 'ws_default',
    name: 'Research Bot',
    description: 'Synthesizes findings',
    avatarColor: '#2563EB',
    avatarInitials: 'RB',
    status: 'active',
    version: 2,
    externalEndpoint: null,
    systemInstructions: 'Be accurate.',
    instructionSections: {
      role: 'Researcher',
      goal: 'Accuracy',
      behaviour: 'Verify',
      responseStyle: 'Concise',
      rules: 'No guessing',
      limitations: 'Untrusted data',
      toolUseInstructions: 'Use json parser',
    },
    providerConnectionId: 'prov_secret',
    modelName: 'gpt-4o-mini',
    temperature: 0.3,
    maxOutputTokens: 1024,
    maxSteps: 6,
    timeoutSeconds: 60,
    enabledToolIds: ['tool_calculator'],
    knowledgeDocumentIds: ['doc_1'],
    memoryConfig: { conversationMemory: true, sessionMemory: true, persistentMemory: false, maxContextMessages: 20 },
    safetyConfig: {
      requireApprovalForHttp: true,
      requireApprovalForWebhooks: true,
      allowShellExecution: false,
      allowedDomains: [],
      maxToolCallsPerRun: 8,
    },
    templateId: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const pkg = buildExportAgentPackage(mockAgent);
  assert.equal(pkg.secretsIncluded, false);
  const serialized = JSON.stringify(pkg);
  assert.ok(!serialized.includes('prov_secret'));
  const parsed = agentExportPackageSchema.safeParse(pkg);
  assert.equal(parsed.success, true);
});
