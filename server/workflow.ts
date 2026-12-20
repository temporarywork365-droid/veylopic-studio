import type { WorkflowDefinition } from '../src/shared/types';

export interface WorkflowValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  executionOrder: string[];
}

/**
 * Validates graph connectivity, detects cycles, and computes topological execution order.
 */
export function validateWorkflow(
  workflow: Pick<WorkflowDefinition, 'nodes' | 'edges'>,
): WorkflowValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const nodeMap = new Map(workflow.nodes.map((n) => [n.id, n]));

  if (nodeMap.size !== workflow.nodes.length) errors.push('Each node needs a unique ID.');
  if (workflow.nodes.length === 0) {
    return {
      valid: false,
      errors: ['Workflow has no nodes. Add a Start node to begin.'],
      warnings,
      executionOrder: [],
    };
  }

  const startNodes = workflow.nodes.filter((n) => n.data.nodeType === 'start');
  if (startNodes.length === 0) {
    errors.push('Workflow must include at least one Start node.');
  } else if (startNodes.length > 1) {
    warnings.push('Multiple Start nodes detected; execution begins from all Start nodes.');
  }

  const endNodes = workflow.nodes.filter((n) => n.data.nodeType === 'end' || n.data.nodeType === 'output');
  if (endNodes.length === 0) {
    warnings.push('Add an Output or End node to capture the final workflow result.');
  }

  const adj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  for (const n of workflow.nodes) {
    adj.set(n.id, []);
    inDegree.set(n.id, 0);
  }

  for (const e of workflow.edges) {
    if (!nodeMap.has(e.source) || !nodeMap.has(e.target)) {
      errors.push(`Edge "${e.id}" references a missing node.`);
      continue;
    }
    adj.get(e.source)!.push(e.target);
    inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
  }

  // Kahn's algorithm for cycle detection & topological order
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const order: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    order.push(id);
    for (const next of adj.get(id) ?? []) {
      const nextDeg = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }

  if (order.length !== workflow.nodes.length) {
    errors.push('Workflow contains a cycle. Remove looping edges so execution remains deterministic.');
  }

  // Reachability warning from start nodes
  if (startNodes.length > 0) {
    const visited = new Set<string>();
    const stack = startNodes.map((n) => n.id);
    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (visited.has(curr)) continue;
      visited.add(curr);
      for (const next of adj.get(curr) ?? []) stack.push(next);
    }
    const unreachable = workflow.nodes.filter((n) => !visited.has(n.id));
    if (unreachable.length > 0) {
      errors.push(
        `Unreachable node(s): ${unreachable.map((n) => n.data.label).join(', ')}. Connect them from Start.`,
      );
    }
  }

  return { valid: errors.length === 0, errors, warnings, executionOrder: order };
}

/**
 * Safe expression evaluator for Condition nodes (NO eval/Function).
 * Supports:
 * - contains("text")
 * - not_contains("text")
 * - length > N / length < N / length >= N / length == N
 * - equals("text")
 * - non_empty
 */
export function evaluateConditionExpression(expression: string, inputValue: string): boolean {
  const expr = expression.trim();
  if (!expr || expr === 'non_empty' || expr === 'truthy') {
    return inputValue.trim().length > 0;
  }

  const containsMatch = expr.match(/^contains\(\s*["'](.+)["']\s*\)$/i);
  if (containsMatch) {
    return inputValue.toLowerCase().includes(containsMatch[1].toLowerCase());
  }

  const notContainsMatch = expr.match(/^not_contains\(\s*["'](.+)["']\s*\)$/i);
  if (notContainsMatch) {
    return !inputValue.toLowerCase().includes(notContainsMatch[1].toLowerCase());
  }

  const equalsMatch = expr.match(/^equals\(\s*["'](.+)["']\s*\)$/i);
  if (equalsMatch) {
    return inputValue.trim().toLowerCase() === equalsMatch[1].trim().toLowerCase();
  }

  const lenMatch = expr.match(/^length\s*(>=|<=|>|<|==|!=)\s*(\d+)$/i);
  if (lenMatch) {
    const op = lenMatch[1];
    const target = Number(lenMatch[2]);
    const len = inputValue.length;
    switch (op) {
      case '>=':
        return len >= target;
      case '<=':
        return len <= target;
      case '>':
        return len > target;
      case '<':
        return len < target;
      case '==':
        return len === target;
      case '!=':
        return len !== target;
    }
  }

  // Fallback substring check
  return inputValue.toLowerCase().includes(expr.toLowerCase());
}

export function workflowInput(
  edges: WorkflowDefinition['edges'],
  id: string,
  outputs: Map<string, string>,
  fallback: string,
) {
  const sources = edges.filter((e) => e.target === id);
  if (!sources.length) return fallback;
  const inputs = sources.flatMap((e) => (outputs.has(e.source) ? [outputs.get(e.source)!] : []));
  return inputs.length ? inputs.join('\n') : null;
}
export function workflowToolInput(template: string, value: string): Record<string, unknown> {
  const raw = template.replace(/\{\{input\}\}/g, () => JSON.stringify(value).slice(1, -1));
  const result = JSON.parse(raw);
  if (!result || typeof result !== 'object' || Array.isArray(result))
    throw new Error('Tool input must be a JSON object.');
  return result;
}
