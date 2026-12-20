import type { OpenApiSource } from '../src/shared/types';

export function parseOpenApiSpec(rawSpec: string): {
  specVersion: string;
  title: string;
  baseUrl: string;
  operations: OpenApiSource['operations'];
} {
  let doc: Record<string, unknown>;
  try {
    doc = JSON.parse(rawSpec) as Record<string, unknown>;
  } catch (err) {
    throw new Error(`Invalid OpenAPI JSON: ${err instanceof Error ? err.message : 'parse error'}. Paste OpenAPI 3.x or Swagger 2.0 JSON.`);
  }

  const openapiVer = typeof doc.openapi === 'string' ? doc.openapi : typeof doc.swagger === 'string' ? doc.swagger : '';
  if (!openapiVer) {
    throw new Error('Specification must include an "openapi" (3.x) or "swagger" (2.0) version field.');
  }

  const info = (doc.info as Record<string, unknown> | undefined) ?? {};
  const title = typeof info.title === 'string' ? info.title : 'Imported OpenAPI';

  let baseUrl = '';
  if (Array.isArray(doc.servers) && doc.servers[0] && typeof (doc.servers[0] as Record<string, unknown>).url === 'string') {
    baseUrl = String((doc.servers[0] as Record<string, unknown>).url);
  } else if (typeof doc.host === 'string') {
    const schemes = Array.isArray(doc.schemes) ? doc.schemes : ['https'];
    const basePath = typeof doc.basePath === 'string' ? doc.basePath : '';
    baseUrl = `${schemes[0]}://${doc.host}${basePath}`;
  }

  const paths = (doc.paths as Record<string, Record<string, unknown>> | undefined) ?? {};
  const operations: OpenApiSource['operations'] = [];
  const methods = ['get', 'post', 'put', 'patch', 'delete'];

  for (const [routePath, pathObj] of Object.entries(paths)) {
    if (!pathObj || typeof pathObj !== 'object') continue;
    for (const method of methods) {
      const op = pathObj[method] as Record<string, unknown> | undefined;
      if (!op || typeof op !== 'object') continue;
      const opId =
        typeof op.operationId === 'string'
          ? op.operationId
          : `${method}_${routePath.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '')}`;
      const params = Array.isArray(op.parameters)
        ? op.parameters.map((p) => {
            const po = p as Record<string, unknown>;
            return {
              name: String(po.name ?? 'param'),
              in: String(po.in ?? 'query'),
              required: Boolean(po.required),
              description: String(po.description ?? ''),
            };
          })
        : [];
      operations.push({
        operationId: opId,
        method: method.toUpperCase(),
        path: routePath,
        summary: String(op.summary ?? op.description ?? `${method.toUpperCase()} ${routePath}`).slice(0, 180),
        parameters: params,
        enabled: true,
      });
    }
  }

  if (operations.length === 0) {
    throw new Error('No HTTP operations found under "paths" in this OpenAPI document.');
  }

  return { specVersion: openapiVer, title, baseUrl, operations };
}
