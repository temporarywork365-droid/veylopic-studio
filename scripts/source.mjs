import fs from 'node:fs';
import { crc32, deflateRawSync } from 'node:zlib';
// Only distribute explicitly listed project files, never the working directory.
const names = [
  '.dockerignore',
  'Start Studio.cmd',
  '.env.example',
  '.gitignore',
  '.gitattributes',
  'docs/desktop.png',
  'docs/mobile.png',
  'docs/home.png',
  'CODE_OF_CONDUCT.md',
  'CONTRIBUTING.md',
  'docker-compose.yml',
  'Dockerfile',
  'index.html',
  'LICENSE',
  'metadata.json',
  'package-lock.json',
  'package.json',
  'README.md',
  'SECURITY.md',
  'server.ts',
  'THIRD_PARTY_NOTICES.md',
  'tsconfig.json',
  'vite.config.ts',
  'src/App.tsx',
  'src/index.css',
  'src/main.tsx',
  'src/components/BrandLogo.tsx',
  'src/components/ProviderIcons.tsx',
  'src/components/PWAInstallButton.tsx',
  'src/hooks/usePWA.ts',
  'src/lib/api.ts',
  'src/shared/brand.ts',
  'src/shared/monitor.test.ts',
  'src/shared/monitor.ts',
  'src/shared/plugins.ts',
  'src/shared/templates.ts',
  'src/shared/types.ts',
  'src/shared/validation.test.ts',
  'src/views/AgentBuilderView.tsx',
  'src/views/AgentsView.tsx',
  'src/views/DiagnosticsView.tsx',
  'src/views/HistoryView.tsx',
  'src/views/KnowledgeView.tsx',
  'src/views/LandingPage.tsx',
  'src/views/OpenRouterView.tsx',
  'src/views/OverviewView.tsx',
  'src/views/PlaygroundView.tsx',
  'src/views/PluginsView.tsx',
  'src/views/ProvidersView.tsx',
  'src/views/SettingsView.tsx',
  'src/views/ToolsView.tsx',
  'src/views/WorkflowsView.tsx',
  'src/components/ui/StudioHero.tsx',
  'src/components/ui/Primitives.tsx',
  'public/apple-touch-icon.png',
  'public/icon.svg',
  'public/pwa-192x192.png',
  'public/pwa-512x512.png',
  'public/pwa-maskable-512x512.png',
  'server/engine.ts',
  'server/knowledge.ts',
  'server/mcp.ts',
  'server/openapi.ts',
  'server/plugins.test.ts',
  'server/plugins.ts',
  'server/providers.ts',
  'server/providers.test.ts',
  'server/security.test.ts',
  'server/security.ts',
  'server/store.ts',
  'server/tools.test.ts',
  'server/tools.ts',
  'server/workflow.test.ts',
  'server/workflow.ts',
  'scripts/setup.mjs',
  'scripts/release.test.mjs',
  'scripts/browser.mjs',
  'scripts/smoke.mjs',
  '.github/workflows/check.yml',
  'scripts/source.mjs',
];
if (fs.existsSync('dist')) {
  for (const path of ['LICENSE','THIRD_PARTY_NOTICES.md']) fs.copyFileSync(path, 'dist/' + path);
}
const body = [],
  central = [];
let offset = 0;
function fields(...values) {
  const b = Buffer.alloc(values.length * 2);
  values.forEach((v, i) => b.writeUInt16LE(v & 65535, i * 2));
  return b;
}
for (const path of names) {
  const name = Buffer.from('veylopic-studio/' + path);
  const raw = fs.readFileSync(path),
    packed = deflateRawSync(raw),
    crc = crc32(raw);
  const header = fields(
    20,
    2048,
    8,
    0,
    33,
    crc,
    crc >>> 16,
    packed.length,
    packed.length >>> 16,
    raw.length,
    raw.length >>> 16,
    name.length,
    0,
  );
  body.push(fields(0x4b50, 0x0403), header, name, packed);
  central.push(fields(0x4b50, 0x0201, 20), header, fields(0, 0, 0, 0, 0, offset, offset >>> 16), name);
  offset += 30 + name.length + packed.length;
}
const index = Buffer.concat(central);
fs.mkdirSync('exports', { recursive: true });
fs.writeFileSync(
  'exports/veylopic-studio-source.zip',
  Buffer.concat([
    ...body,
    index,
    fields(
      0x4b50,
      0x0605,
      0,
      0,
      names.length,
      names.length,
      index.length,
      index.length >>> 16,
      offset,
      offset >>> 16,
      0,
    ),
  ]),
);
