import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addEdge,
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  Bot,
  CheckCircle2,
  Cpu,
  Flag,
  GitBranch,
  MessageSquare,
  Play,
  Plus,
  Save,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import { apiFetch, formatDuration, streamSse } from '../lib/api';
import type {
  Agent,
  ProviderConnectionPublic,
  ToolDefinition,
  WorkflowDefinition,
  WorkflowNodeData,
  WorkflowNodeType,
} from '../shared/types';
import { Button, FieldLabel, Input, Select, Textarea } from '../components/ui/Primitives';

interface WorkflowsViewProps {
  workflows: WorkflowDefinition[];
  agents: Agent[];
  providers: ProviderConnectionPublic[];
  tools: ToolDefinition[];
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', msg: string) => void;
}

const NODE_PALETTE: Array<{ type: WorkflowNodeType; label: string; icon: React.ReactNode }> = [
  { type: 'start', label: 'Start', icon: <Flag className="w-3.5 h-3.5" /> },
  { type: 'user_input', label: 'User Input', icon: <MessageSquare className="w-3.5 h-3.5" /> },
  { type: 'agent', label: 'AI Agent', icon: <Bot className="w-3.5 h-3.5" /> },
  { type: 'model', label: 'Model', icon: <Cpu className="w-3.5 h-3.5" /> },
  { type: 'tool', label: 'Tool', icon: <Wrench className="w-3.5 h-3.5" /> },
  { type: 'condition', label: 'Condition', icon: <GitBranch className="w-3.5 h-3.5" /> },
  { type: 'output', label: 'Output', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  { type: 'end', label: 'End', icon: <Flag className="w-3.5 h-3.5" /> },
];

const StudioNode: React.FC<NodeProps<Node<WorkflowNodeData & Record<string, unknown>>>> = ({
  data,
  selected,
}) => {
  const status = data.executionStatus ?? 'idle';
  const borderClass =
    status === 'running'
      ? 'border-blue-500 ring-2 ring-blue-200 dark:ring-blue-900'
      : status === 'completed'
        ? 'border-emerald-500'
        : status === 'failed'
          ? 'border-red-500'
          : selected
            ? 'border-blue-600'
            : 'border-slate-200 dark:border-slate-700';

  return (
    <div
      className={`min-w-[168px] max-w-[220px] rounded-xl bg-white dark:bg-slate-900 border px-3.5 py-2.5 shadow-xs ${borderClass}`}
    >
      {data.nodeType !== 'start' && (
        <Handle
          type="target"
          position={Position.Left}
          className="!w-2.5 !h-2.5 !bg-slate-400 !border-white dark:!border-slate-900"
        />
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
          {data.nodeType.replace('_', ' ')}
        </span>
        {status === 'skipped' && <span className="text-xs text-slate-500">Skipped</span>}
        {status === 'completed' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
        {status === 'failed' && <XCircle className="w-3.5 h-3.5 text-red-600" />}
      </div>
      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
        {data.label}
      </div>
      {data.durationMs !== undefined && (
        <div className="text-[10px] font-mono text-slate-500 mt-1 tabular-nums">
          {formatDuration(data.durationMs)}
        </div>
      )}
      {data.nodeType !== 'end' && (
        <Handle
          type="source"
          position={Position.Right}
          className="!w-2.5 !h-2.5 !bg-blue-600 !border-white dark:!border-slate-900"
        />
      )}
    </div>
  );
};

export const WorkflowsView: React.FC<WorkflowsViewProps> = ({
  workflows,
  agents,
  providers,
  tools,
  onRefresh,
  onToast,
}) => {
  const [selectedWfId, setSelectedWfId] = useState<string>(workflows[0]?.id ?? '');
  const activeWf = workflows.find((w) => w.id === selectedWfId) ?? workflows[0] ?? null;

  const nodeTypes = useMemo(() => ({ studioNode: StudioNode }), []);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<WorkflowNodeData & Record<string, unknown>>>(
    [],
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [finalOutput, setFinalOutput] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (activeWf) {
      setDirty(false);
      setSelectedWfId(activeWf.id);
      setNodes(activeWf.nodes as Node<WorkflowNodeData & Record<string, unknown>>[]);
      setEdges(activeWf.edges as Edge[]);
      setSelectedNodeId(null);
      setFinalOutput(null);
      setRunError(null);
    }
  }, [activeWf?.id]);

  const onConnect = useCallback(
    (conn: Connection) => {
      setDirty(true);
      setEdges((eds) => addEdge(conn, eds));
    },
    [setEdges],
  );

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;

  const addNodeToCanvas = (type: WorkflowNodeType, label: string) => {
    const id = `node_${Date.now().toString(36)}`;
    const newNode: Node<WorkflowNodeData & Record<string, unknown>> = {
      id,
      type: 'studioNode',
      position: { x: 180 + (nodes.length % 4) * 60, y: 100 + (nodes.length % 3) * 80 },
      data: {
        label,
        nodeType: type,
        toolId: type === 'tool' ? tools.find((t) => t.name === 'text_processor')?.id : undefined,
        toolInputJson: type === 'tool' ? '{"operation":"stats","text":"{{input}}"}' : undefined,
        conditionExpression: type === 'condition' ? 'length > 5' : undefined,
      },
    };
    setDirty(true);
    setNodes((nds) => [...nds, newNode]);
    setSelectedNodeId(id);
  };

  const updateSelectedNodeData = (patch: Partial<WorkflowNodeData>) => {
    if (!selectedNodeId) return;
    setDirty(true);
    setNodes((nds) =>
      nds.map((n) => (n.id === selectedNodeId ? { ...n, data: { ...n.data, ...patch } } : n)),
    );
  };

  const handleSave = async () => {
    if (!activeWf || saving || running) return false;
    setSaving(true);
    try {
      const cleanNodes = nodes.map((n) => ({
        ...n,
        data: { ...n.data, executionStatus: 'idle' },
      }));
      await apiFetch(`/workflows/${activeWf.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ nodes: cleanNodes, edges }),
      });
      await onRefresh();
      setDirty(false);
      onToast('success', 'Workflow saved.');
      return true;
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateWorkflow = async () => {
    if (dirty && !confirm('Discard your unsaved workflow changes?')) return;
    try {
      const res = await apiFetch<{ workflow: WorkflowDefinition }>('/workflows', {
        method: 'POST',
        body: JSON.stringify({ name: `Workflow ${workflows.length + 1}` }),
      });
      await onRefresh();
      setSelectedWfId(res.workflow.id);
      onToast('success', `Created "${res.workflow.name}".`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Create failed.');
    }
  };

  const handleRun = async () => {
    if (!activeWf || running) return;
    const approvals = tools.filter(
      (t) => t.requiresApproval && nodes.some((n) => n.data.nodeType === 'tool' && n.data.toolId === t.id),
    );
    if (
      approvals.length &&
      !confirm(
        'Allow these tools for this workflow run? Review their inputs before approving.\n' +
          approvals.map((t) => t.displayName).join('\n'),
      )
    )
      return;
    if (saving || !(await handleSave())) return;
    setRunning(true);
    setFinalOutput(null);
    setRunError(null);
    setNodes((nds) =>
      nds.map((n) => ({
        ...n,
        data: {
          ...n.data,
          executionStatus: 'idle',
          durationMs: undefined,
          lastOutput: undefined,
          lastError: undefined,
        },
      })),
    );

    try {
      await streamSse(
        `/workflows/${activeWf.id}/run`,
        { approvedToolIds: approvals.map((t) => t.id) },
        (evName, payload) => {
          if (evName !== 'workflow_event') return;
          const type = payload.type as string;
          if (type === 'node_skipped') {
            setNodes((nds) =>
              nds.map((n) =>
                n.id === payload.nodeId ? { ...n, data: { ...n.data, executionStatus: 'skipped' } } : n,
              ),
            );
          } else if (type === 'error') {
            const errs = (payload.errors as string[] | undefined) ?? ['Validation failed'];
            setRunError(errs.join(' '));
            onToast('error', errs[0]);
          } else if (type === 'node_start') {
            const nid = payload.nodeId as string;
            setNodes((nds) =>
              nds.map((n) => (n.id === nid ? { ...n, data: { ...n.data, executionStatus: 'running' } } : n)),
            );
          } else if (type === 'node_done') {
            const nid = payload.nodeId as string;
            setNodes((nds) =>
              nds.map((n) =>
                n.id === nid
                  ? {
                      ...n,
                      data: {
                        ...n.data,
                        executionStatus: 'completed',
                        durationMs: payload.durationMs as number,
                        lastOutput: String(payload.output ?? ''),
                      },
                    }
                  : n,
              ),
            );
          } else if (type === 'node_error') {
            const nid = payload.nodeId as string;
            const errMsg = String(payload.error ?? 'Node failed');
            setRunError(errMsg);
            setNodes((nds) =>
              nds.map((n) =>
                n.id === nid
                  ? {
                      ...n,
                      data: {
                        ...n.data,
                        executionStatus: 'failed',
                        durationMs: payload.durationMs as number,
                        lastError: errMsg,
                      },
                    }
                  : n,
              ),
            );
          } else if (type === 'done') {
            setFinalOutput(String(payload.finalOutput ?? ''));
            onToast(
              payload.status === 'completed' ? 'success' : 'error',
              `Workflow finished: ${payload.status}.`,
            );
          }
        },
      );
      await onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Workflow execution failed.';
      setRunError(msg);
      onToast('error', msg);
    } finally {
      setRunning(false);
    }
  };

  const handleDeleteNode = () => {
    if (!selectedNodeId) return;
    setDirty(true);
    setNodes((nds) => nds.filter((n) => n.id !== selectedNodeId));
    setEdges((eds) => eds.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId));
    setSelectedNodeId(null);
  };

  return (
    <div data-unsaved={dirty} className="space-y-4 flex flex-col lg:h-[calc(100vh-8rem)] min-h-[580px]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Select
            aria-label="Choose workflow"
            value={activeWf?.id ?? ''}
            disabled={running || saving}
            onChange={(e) => {
              if (!dirty || confirm('Discard your unsaved workflow changes?'))
                setSelectedWfId(e.target.value);
            }}
            className="w-auto min-w-0 max-w-[300px] font-medium"
          >
            {workflows.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
          <Button
            variant="secondary"
            size="sm"
            disabled={saving || running}
            onClick={() => void handleCreateWorkflow()}
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </Button>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            disabled={running || !activeWf}
            loading={saving}
            onClick={() => void handleSave()}
          >
            <Save className="w-3.5 h-3.5" />
            {dirty ? 'Save changes' : 'Save'}
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={saving || !activeWf}
            loading={running}
            onClick={() => void handleRun()}
          >
            <Play className="w-3.5 h-3.5" />
            Run workflow
          </Button>
        </div>
      </div>

      {/* Main Canvas + Palette + Inspector */}
      <div
        inert={saving || running}
        className="flex-1 min-h-0 grid grid-cols-1 max-lg:grid-rows-[auto_460px_auto] lg:grid-cols-12 gap-3"
      >
        {/* Palette */}
        <div className="lg:col-span-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 overflow-y-auto flex lg:flex-col gap-1.5">
          <div className="hidden lg:block text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1 mb-1">
            Add nodes
          </div>
          {NODE_PALETTE.map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() => addNodeToCanvas(item.type, item.label)}
              className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-400 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>

        {/* React Flow Canvas */}
        <div className="lg:col-span-7 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-hidden relative min-h-[340px]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeDragStop={() => setDirty(true)}
            onNodesDelete={() => setDirty(true)}
            onEdgesDelete={() => setDirty(true)}
            onConnect={onConnect}
            onNodeClick={(_e, node) => setSelectedNodeId(node.id)}
            fitView
            fitViewOptions={{ padding: 0.18 }}
          >
            <Background gap={20} size={1} color="#CBD5E1" />
            <Controls />
            <MiniMap zoomable pannable className="!hidden sm:!block" />
          </ReactFlow>
        </div>

        {/* Inspector & Output */}
        <div className="lg:col-span-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 overflow-y-auto space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-50">
              {selectedNode ? `Node: ${selectedNode.data.label}` : 'Execution inspector'}
            </h2>
            {selectedNode && (
              <button
                type="button"
                onClick={handleDeleteNode}
                aria-label="Delete selected node"
                className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {selectedNode ? (
            <div className="space-y-3">
              <div>
                <FieldLabel htmlFor="n-label" label="Label" />
                <Input
                  id="n-label"
                  value={selectedNode.data.label}
                  onChange={(e) => updateSelectedNodeData({ label: e.target.value })}
                />
              </div>

              {selectedNode.data.nodeType === 'user_input' && (
                <div>
                  <FieldLabel htmlFor="n-sample" label="Default input payload" />
                  <Textarea
                    id="n-sample"
                    rows={3}
                    value={selectedNode.data.sampleInput ?? ''}
                    onChange={(e) => updateSelectedNodeData({ sampleInput: e.target.value })}
                  />
                </div>
              )}

              {selectedNode.data.nodeType === 'tool' && (
                <>
                  <div>
                    <FieldLabel htmlFor="n-tool" label="Tool" />
                    <Select
                      id="n-tool"
                      value={selectedNode.data.toolId ?? ''}
                      onChange={(e) => updateSelectedNodeData({ toolId: e.target.value })}
                    >
                      <option value="">Select tool</option>
                      {tools.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.displayName}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="n-tool-in" label="Input JSON ({{input}} supported)" />
                    <Textarea
                      id="n-tool-in"
                      rows={4}
                      className="font-mono text-xs"
                      value={selectedNode.data.toolInputJson ?? '{}'}
                      onChange={(e) => updateSelectedNodeData({ toolInputJson: e.target.value })}
                    />
                  </div>
                </>
              )}

              {selectedNode.data.nodeType === 'condition' && (
                <div>
                  <FieldLabel
                    htmlFor="n-cond"
                    label="Condition expression"
                    hint='Continue only when true. Try length > 10, contains("studio") or non_empty.'
                  />
                  <Input
                    id="n-cond"
                    className="font-mono text-xs"
                    value={selectedNode.data.conditionExpression ?? ''}
                    onChange={(e) => updateSelectedNodeData({ conditionExpression: e.target.value })}
                  />
                </div>
              )}

              {selectedNode.data.nodeType === 'agent' && (
                <div>
                  <FieldLabel htmlFor="n-agent" label="AI Agent" />
                  <Select
                    id="n-agent"
                    value={selectedNode.data.agentId ?? ''}
                    onChange={(e) => updateSelectedNodeData({ agentId: e.target.value })}
                  >
                    <option value="">Select agent</option>
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              {selectedNode.data.nodeType === 'model' && (
                <>
                  <div>
                    <FieldLabel htmlFor="n-prov" label="Provider" />
                    <Select
                      id="n-prov"
                      value={selectedNode.data.providerConnectionId ?? ''}
                      onChange={(e) => updateSelectedNodeData({ providerConnectionId: e.target.value })}
                    >
                      <option value="">Select provider</option>
                      {providers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="n-prompt" label="Prompt template" />
                    <Textarea
                      id="n-prompt"
                      rows={3}
                      value={selectedNode.data.prompt ?? '{{input}}'}
                      onChange={(e) => updateSelectedNodeData({ prompt: e.target.value })}
                    />
                  </div>
                </>
              )}

              {selectedNode.data.lastOutput && (
                <div>
                  <FieldLabel label="Last node output" />
                  <pre className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono overflow-x-auto max-h-40">
                    {selectedNode.data.lastOutput}
                  </pre>
                </div>
              )}

              {selectedNode.data.lastError && (
                <div className="text-xs text-red-600 dark:text-red-400">{selectedNode.data.lastError}</div>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Connect each step to Start. A false condition skips its branch. Click any node to configure its
              parameters, or click <strong>Run workflow</strong> to execute the graph step by step against the
              live backend runtime.
            </p>
          )}

          {runError && (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300">
              {runError}
            </div>
          )}
          {finalOutput !== null && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                Final workflow output
              </div>
              <pre className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono overflow-x-auto max-h-48">
                {finalOutput}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
