import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  Bot,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  GitBranch,
  History,
  Home,
  KeyRound,
  LayoutDashboard,
  Link2,
  Menu,
  Moon,
  Play,
  Plus,
  Puzzle,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  UserCircle2,
  Wrench,
  X,
} from 'lucide-react';
import { BrandLogo } from './components/BrandLogo';
import { ProviderIcon } from './components/ProviderIcons';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  Button,
  Input,
  Modal,
  OfflineIndicator,
  Select,
  StatusLabel,
  ToastStack,
  type ToastItem,
} from './components/ui/Primitives';
import { apiFetch, downloadSourceZip, formatRelativeTime, setApiContext } from './lib/api';
import { BRAND } from './shared/brand';
import type { PluginDefinition } from './shared/plugins';
import type {
  Agent,
  AgentRun,
  DashboardSummary,
  KnowledgeDocument,
  McpServer,
  MemoryEntry,
  OpenApiSource,
  ProviderConnectionPublic,
  TestCase,
  ToolDefinition,
  WorkflowDefinition,
  Workspace,
} from './shared/types';
const AgentBuilderView = lazy(() =>
  import('./views/AgentBuilderView').then((m) => ({ default: m.AgentBuilderView })),
);
import { AgentsView } from './views/AgentsView';
import { DiagnosticsView } from './views/DiagnosticsView';
import { HistoryView } from './views/HistoryView';
const KnowledgeView = lazy(() => import('./views/KnowledgeView').then((m) => ({ default: m.KnowledgeView })));
const LandingPage = lazy(() => import('./views/LandingPage').then((m) => ({ default: m.LandingPage })));
const OpenRouterView = lazy(() =>
  import('./views/OpenRouterView').then((m) => ({ default: m.OpenRouterView })),
);
import { OverviewView } from './views/OverviewView';
import { PlaygroundView } from './views/PlaygroundView';
const PluginsView = lazy(() => import('./views/PluginsView').then((m) => ({ default: m.PluginsView })));
import { ProvidersView } from './views/ProvidersView';
import { SettingsView } from './views/SettingsView';
const ToolsView = lazy(() => import('./views/ToolsView').then((m) => ({ default: m.ToolsView })));

const WorkflowsView = lazy(() => import('./views/WorkflowsView').then((m) => ({ default: m.WorkflowsView })));

type ViewId =
  | 'overview'
  | 'agents'
  | 'builder'
  | 'playground'
  | 'workflows'
  | 'history'
  | 'diagnostics'
  | 'providers'
  | 'openrouter'
  | 'tools'
  | 'plugins'
  | 'knowledge'
  | 'settings'
  | 'docs';

interface NavItemDef {
  id: string;
  target: ViewId;
  label: string;
  icon: React.ReactNode;
  accent: string;
  action?: 'create_agent';
}

const NAV_GROUPS: Array<{ label: string; items: NavItemDef[] }> = [
  {
    label: 'BUILD',
    items: [
      {
        id: 'overview',
        target: 'overview',
        label: 'Dashboard',
        icon: <LayoutDashboard className="w-4 h-4" />,
        accent: 'text-[#3767F5]',
      },
      {
        id: 'agents',
        target: 'agents',
        label: 'My Agents',
        icon: <Bot className="w-4 h-4" />,
        accent: 'text-indigo-500',
      },
      {
        id: 'builder',
        target: 'builder',
        label: 'Agent Builder',
        icon: <Sliders className="w-4 h-4" />,
        accent: 'text-[#9B8AFB]',
      },
      {
        id: 'create',
        target: 'agents',
        label: 'Create Agent',
        icon: <Sparkles className="w-4 h-4" />,
        accent: 'text-cyan-600',
        action: 'create_agent',
      },
      {
        id: 'workflows',
        target: 'workflows',
        label: 'Visual Workflows',
        icon: <GitBranch className="w-4 h-4" />,
        accent: 'text-sky-600',
      },
    ],
  },
  {
    label: 'RUN',
    items: [
      {
        id: 'playground',
        target: 'playground',
        label: 'Agent Playground',
        icon: <Play className="w-4 h-4" />,
        accent: 'text-emerald-600',
      },
      {
        id: 'history',
        target: 'history',
        label: 'Execution History',
        icon: <History className="w-4 h-4" />,
        accent: 'text-slate-600 dark:text-slate-400',
      },
      {
        id: 'diagnostics',
        target: 'diagnostics',
        label: 'Testing Center',
        icon: <Activity className="w-4 h-4" />,
        accent: 'text-rose-500',
      },
    ],
  },
  {
    label: 'CONNECT',
    items: [
      {
        id: 'providers',
        target: 'providers',
        label: 'Model Providers',
        icon: <KeyRound className="w-4 h-4" />,
        accent: 'text-amber-600',
      },
      {
        id: 'openrouter',
        target: 'openrouter',
        label: 'OpenRouter',
        icon: <ProviderIcon providerId="openrouter" size="xs" className="!w-5 !h-5 !rounded-md !border-0" />,
        accent: 'text-[#6D4AFF]',
      },
      {
        id: 'tools',
        target: 'tools',
        label: 'Tools',
        icon: <Wrench className="w-4 h-4" />,
        accent: 'text-orange-500',
      },
      {
        id: 'plugins',
        target: 'plugins',
        label: 'Plugin Marketplace',
        icon: <Puzzle className="w-4 h-4" />,
        accent: 'text-violet-600',
      },
      {
        id: 'mcp',
        target: 'tools',
        label: 'MCP Connections',
        icon: <Server className="w-4 h-4" />,
        accent: 'text-teal-600',
      },
      {
        id: 'knowledge',
        target: 'knowledge',
        label: 'Knowledge Base',
        icon: <BookOpen className="w-4 h-4" />,
        accent: 'text-blue-600',
      },
    ],
  },
  {
    label: 'MANAGE',
    items: [
      {
        id: 'settings',
        target: 'settings',
        label: 'Workspace Settings',
        icon: <Settings className="w-4 h-4" />,
        accent: 'text-slate-600 dark:text-slate-400',
      },
      {
        id: 'connections',
        target: 'providers',
        label: 'API Connections',
        icon: <Link2 className="w-4 h-4" />,
        accent: 'text-cyan-600',
      },
      {
        id: 'security',
        target: 'docs',
        label: 'Security',
        icon: <ShieldCheck className="w-4 h-4" />,
        accent: 'text-emerald-600',
      },
    ],
  },
];

const VIEW_META: Record<ViewId, { group: string; label: string }> = {
  overview: { group: 'Build', label: 'Dashboard' },
  agents: { group: 'Build', label: 'My Agents' },
  builder: { group: 'Build', label: 'Agent Builder' },
  workflows: { group: 'Build', label: 'Visual Workflows' },
  playground: { group: 'Run', label: 'Agent Playground' },
  history: { group: 'Run', label: 'Execution History' },
  diagnostics: { group: 'Run', label: 'Testing Center' },
  providers: { group: 'Connect', label: 'Model Providers' },
  openrouter: { group: 'Connect', label: 'OpenRouter' },
  tools: { group: 'Connect', label: 'Tools & MCP' },
  plugins: { group: 'Connect', label: 'Plugin Marketplace' },
  knowledge: { group: 'Connect', label: 'Knowledge Base' },
  settings: { group: 'Manage', label: 'Workspace Settings' },
  docs: { group: 'Resources', label: 'Documentation' },
};

function shouldSkipLanding(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' || params.get('studio') === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const [showLanding, setShowLanding] = useState<boolean>(() => !shouldSkipLanding());
  const [view, setView] = useState<ViewId>('overview');
  const [activeNavId, setActiveNavId] = useState<string>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('openagent_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  // Optional protected-mode auth state
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [unlocked, setUnlocked] = useState(true);
  const [passcode, setPasscode] = useState('');

  // Studio data
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState('ws_default');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [providers, setProviders] = useState<ProviderConnectionPublic[]>([]);
  const [tools, setTools] = useState<ToolDefinition[]>([]);
  const [plugins, setPlugins] = useState<PluginDefinition[]>([]);
  const [mcpServers, setMcpServers] = useState<McpServer[]>([]);
  const [openApiSources, setOpenApiSources] = useState<OpenApiSource[]>([]);
  const [knowledgeDocs, setKnowledgeDocs] = useState<KnowledgeDocument[]>([]);
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowDefinition[]>([]);
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [initialRunId, setInitialRunId] = useState<string | null>(null);
  const [createAgentOpen, setCreateAgentOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toast = useCallback((tone: ToastItem['tone'], message: string) => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.filter((t) => t.message !== message).slice(-1), { id, tone, message }]);
    setTimeout(
      () => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      },
      tone === 'success' ? 2600 : 5000,
    );
  }, []);

  // Apply light/dark theme class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('openagent_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Keyboard shortcut Ctrl/Cmd + K for Command Palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setProfileOpen(false);
        setNotifOpen(false);
      }
      if (document.querySelector('[role="dialog"]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (showLanding) setShowLanding(false);
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showLanding]);

  const activeWs = useRef('ws_default');
  const generation = useRef(0);
  const [loadError, setLoadError] = useState('');
  const [authChecked, setAuthChecked] = useState(false);
  const canLeave = () =>
    !document.querySelector('main [data-unsaved="true"]') || window.confirm('Discard your unsaved changes?');
  const showHome = () => {
    if (canLeave()) {
      setShowLanding(true);
      setMobileMenuOpen(false);
      setCreateAgentOpen(false);
      window.scrollTo(0, 0);
    }
  };
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (document.querySelector('main [data-unsaved="true"]')) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const lock = () => {
      setApiContext({ authToken: '' });
      setUnlocked(false);
      setRequiresAuth(true);
      setPasscode('');
    };
    window.addEventListener('beforeunload', before);
    window.addEventListener('sessionexpired', lock);
    return () => {
      window.removeEventListener('beforeunload', before);
      window.removeEventListener('sessionexpired', lock);
    };
  }, []);
  const refreshAll = useCallback(
    async (wsOverride?: string) => {
      const ws = wsOverride ?? workspaceId;
      if (ws !== activeWs.current) return;
      const request = ++generation.current;
      setLoadError('');
      setApiContext({ workspaceId: ws });
      try {
        const [
          wsRes,
          dashRes,
          agtRes,
          provRes,
          toolRes,
          plugRes,
          mcpRes,
          oapiRes,
          docRes,
          memRes,
          runRes,
          wfRes,
          tcRes,
        ] = await Promise.all([
          apiFetch<{ workspaces: Workspace[] }>('/workspaces'),
          apiFetch<DashboardSummary>('/dashboard'),
          apiFetch<{ agents: Agent[] }>('/agents'),
          apiFetch<{ providers: ProviderConnectionPublic[] }>('/providers'),
          apiFetch<{ tools: ToolDefinition[] }>('/tools'),
          apiFetch<{ plugins: PluginDefinition[] }>('/plugins').catch(() => ({
            plugins: [] as PluginDefinition[],
          })),
          apiFetch<{ servers: McpServer[] }>('/mcp'),
          apiFetch<{ sources: OpenApiSource[] }>('/openapi'),
          apiFetch<{ documents: KnowledgeDocument[] }>('/knowledge'),
          apiFetch<{ memories: MemoryEntry[] }>('/memories'),
          apiFetch<{ runs: AgentRun[] }>('/runs'),
          apiFetch<{ workflows: WorkflowDefinition[] }>('/workflows'),
          apiFetch<{ testCases: TestCase[] }>('/test-cases'),
        ]);
        if (request !== generation.current) return;
        setWorkspaces(wsRes.workspaces);
        setSummary(dashRes);
        setAgents(agtRes.agents);
        setProviders(provRes.providers);
        setTools(toolRes.tools);
        setPlugins(plugRes.plugins);
        setMcpServers(mcpRes.servers);
        setOpenApiSources(oapiRes.sources);
        setKnowledgeDocs(docRes.documents);
        setMemories(memRes.memories);
        setRuns(runRes.runs);
        setWorkflows(wfRes.workflows);
        setTestCases(tcRes.testCases);
        setSelectedAgentId((current) =>
          agtRes.agents.some((a) => a.id === current) ? current : (agtRes.agents[0]?.id ?? null),
        );
      } catch (err) {
        if (request !== generation.current) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load workspace data.');
      } finally {
        if (request === generation.current) setLoading(false);
      }
    },
    [workspaceId],
  );
  const switchWorkspace = (id: string) => {
    if (id === activeWs.current || !canLeave()) return;
    activeWs.current = id;
    setLoading(true);
    setWorkspaceId(id);
    setSelectedAgentId(null);
    setInitialRunId(null);
    setSummary(null);
    setCreateAgentOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
    void refreshAll(id);
  };

  useEffect(() => {
    void apiFetch<{ requiresPasscode: boolean }>('/auth/status')
      .then((res) => {
        if (res.requiresPasscode) {
          setRequiresAuth(true);
          setUnlocked(false);
          setLoading(false);
        } else {
          void refreshAll();
        }
      })
      .catch(() => {
        void refreshAll();
      })
      .finally(() => setAuthChecked(true));
  }, []);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ token: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setApiContext({ authToken: res.token });
      setPasscode('');
      setUnlocked(true);
      setLoading(true);
      await refreshAll();
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Invalid passcode.');
    }
  };

  const navigate = (target: string, opts?: { agentId?: string; runId?: string; navId?: string }) => {
    if (!showLanding && (target !== view || opts?.agentId) && !canLeave()) return false;
    if (target !== view) setCreateAgentOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (opts?.agentId) setSelectedAgentId(opts.agentId);
    setInitialRunId(opts?.runId ?? null);
    setView(target as ViewId);
    setActiveNavId(opts?.navId ?? target);
    setMobileMenuOpen(false);
    setCommandOpen(false);
    setProfileOpen(false);
    setNotifOpen(false);
    return true;
  };

  const handleEnterStudio = (opts?: {
    view?: string;
    createTemplateId?: string;
    openCreateModal?: boolean;
  }) => {
    setShowLanding(false);
    if (!opts?.openCreateModal && opts?.view && opts.view in VIEW_META) {
      navigate(opts.view);
    } else if (opts?.openCreateModal) {
      if (navigate('agents')) setCreateAgentOpen(true);
    } else {
      navigate('overview');
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleDownloadSource = useCallback(async () => {
    try {
      await downloadSourceZip();
      toast('success', 'Downloading veylopic-studio-source.zip…');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Failed to download source zip.');
    }
  }, [toast]);

  // Public Cinematic Homepage (separate from internal dashboard shell)
  if (showLanding) {
    return (
      <>
        <Suspense fallback={<div className="p-8">Opening Studio…</div>}>
          <LandingPage
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            onEnterStudio={handleEnterStudio}
            onDownloadSource={authChecked && unlocked ? () => void handleDownloadSource() : undefined}
          />
        </Suspense>
        <ToastStack
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (!authChecked || (loading && unlocked))
    return (
      <div className="p-10 text-center" role="status">
        Opening your workspace…
      </div>
    );
  if (requiresAuth && !unlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFF] dark:bg-slate-950 p-4">
        <form
          onSubmit={(e) => void handleUnlock(e)}
          className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 p-6 space-y-4 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.18)]"
        >
          <BrandLogo />
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This workspace is protected. Enter your configured admin passcode to unlock.
          </p>
          <Input
            type="password"
            placeholder="Admin passcode"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            required
          />
          <Button variant="primary" type="submit" className="w-full">
            Unlock studio
          </Button>
          <button
            type="button"
            onClick={() => showHome()}
            className="w-full text-center text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            ← Back to homepage
          </button>
          <ToastStack toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
        </form>
      </div>
    );
  }

  if (loadError && !summary)
    return (
      <div role="alert" className="p-10 text-center">
        <h1>Workspace unavailable</h1>
        <p>{loadError}</p>
        <Button onClick={() => location.reload()}>Retry</Button>
      </div>
    );
  const currentMeta = VIEW_META[view] ?? VIEW_META.overview;
  const activeWorkspace = workspaces.find((w) => w.id === workspaceId) ?? workspaces[0];
  const recentActivity = runs.slice(0, 5);

  const flatCommands = [
    ...NAV_GROUPS.flatMap((g) =>
      g.items.map((item) => ({
        id: `nav_${item.id}`,
        label: item.action === 'create_agent' ? 'Create new agent' : `Go to ${item.label}`,
        group: g.label,
        action: () => {
          if (item.action === 'create_agent') {
            if (navigate('agents')) setCreateAgentOpen(true);
          } else {
            navigate(item.target, { navId: item.id });
          }
        },
      })),
    ),
    {
      id: 'nav_docs',
      label: 'Go to Documentation',
      group: 'RESOURCES',
      action: () => navigate('docs'),
    },
    {
      id: 'nav_home',
      label: 'Return to Homepage',
      group: 'RESOURCES',
      action: () => {
        setCommandOpen(false);
        showHome();
      },
    },
    ...agents.map((a) => ({
      id: `agt_${a.id}`,
      label: `Run agent: ${a.name}`,
      group: 'AGENTS',
      action: () => navigate('playground', { agentId: a.id }),
    })),
  ].filter((c) => c.label.toLowerCase().includes(commandQuery.trim().toLowerCase()));

  const SidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#EEF2F8] dark:border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={() => navigate('overview')}
          className="cursor-pointer min-w-0 text-left"
          title="Veylopic Studio Overview"
        >
          <BrandLogo compact={sidebarCollapsed} />
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-xl text-slate-400 hover:bg-[#F3F6FC] dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-0.5">
            {!sidebarCollapsed && (
              <div className="px-2.5 pb-1 text-[10px] font-semibold tracking-wider text-slate-400 dark:text-slate-500">
                {group.label}
              </div>
            )}
            {group.items.map((item) => {
              const isActive =
                item.action !== 'create_agent' &&
                (activeNavId === item.id || (activeNavId === item.target && item.id === item.target));
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.action === 'create_agent') {
                      if (navigate('agents')) setCreateAgentOpen(true);
                    } else {
                      navigate(item.target, { navId: item.id });
                    }
                  }}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`group w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[13px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-[#EEF5FF] to-[#F3F0FF] dark:from-blue-950/70 dark:to-indigo-950/50 text-[#3767F5] dark:text-blue-300 shadow-[inset_0_0_0_1px_rgba(55,103,245,0.12)]'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-[#F5F8FF] dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  } ${sidebarCollapsed ? 'justify-center' : ''}`}
                >
                  <span
                    className={`shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                      isActive ? 'text-[#3767F5] dark:text-blue-300' : item.accent
                    }`}
                  >
                    {item.icon}
                  </span>
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom Utility Links */}
      <div className="p-3 border-t border-[#EEF2F8] dark:border-slate-800/80 space-y-1 shrink-0">
        <button
          type="button"
          onClick={() => showHome()}
          title={sidebarCollapsed ? 'Homepage' : undefined}
          className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-[#F5F8FF] dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer ${
            sidebarCollapsed ? 'justify-center' : ''
          }`}
        >
          <Home className="w-4 h-4 text-[#3767F5] shrink-0" />
          {!sidebarCollapsed && <span className="truncate">Homepage</span>}
        </button>

        <button
          type="button"
          onClick={() => navigate('docs')}
          title={sidebarCollapsed ? 'Documentation' : undefined}
          className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            view === 'docs'
              ? 'bg-[#EEF5FF] dark:bg-blue-950/60 text-[#3767F5] dark:text-blue-300'
              : 'text-slate-600 dark:text-slate-400 hover:bg-[#F5F8FF] dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          } ${sidebarCollapsed ? 'justify-center' : ''}`}
        >
          <BookOpen className="w-4 h-4 text-sky-600 shrink-0" />
          {!sidebarCollapsed && <span className="truncate">Documentation</span>}
        </button>

        {BRAND.repoUrl && (
          <a
            href={BRAND.repoUrl}
            target="_blank"
            rel="noreferrer"
            title={sidebarCollapsed ? 'GitHub Repository' : undefined}
            className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-[#F5F8FF] dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap ${
              sidebarCollapsed ? 'justify-center' : ''
            }`}
          >
            <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
            {!sidebarCollapsed && <span className="truncate">GitHub</span>}
          </a>
        )}

        <div className="pt-2 mt-1 border-t border-[#EEF2F8] dark:border-slate-800/80 flex items-center justify-between gap-2">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2 min-w-0 px-1.5">
              <UserCircle2 className="w-5 h-5 text-slate-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {activeWorkspace?.name ?? 'Default Workspace'}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  Self-hosted · {requiresAuth ? 'Protected' : 'Local'}
                </div>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex items-center justify-center p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-[#F3F6FC] dark:hover:bg-slate-800 cursor-pointer shrink-0 mx-auto"
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFF] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-white dark:bg-slate-900 border-r border-[#E8EDF5] dark:border-slate-800 transition-all duration-200 sticky top-0 h-screen ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[256px]'
        }`}
      >
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/35 backdrop-blur-xs"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-[272px] max-w-[85vw] h-full bg-white dark:bg-slate-900 border-r border-[#E8EDF5] dark:border-slate-800 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Upgraded Top Header */}
        <header className="h-16 sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-[#E8EDF5] dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setSidebarCollapsed(false);
                setMobileMenuOpen(true);
              }}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-[#F3F6FC] dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400">
                <span className="truncate">{activeWorkspace?.name ?? 'Studio'}</span>
                <span>/</span>
                <span>{currentMeta.group}</span>
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                {currentMeta.label}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCommandQuery('');
                setCommandOpen(true);
              }}
              aria-label="Open command palette"
              className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[#E8EDF5] dark:border-slate-700 bg-[#F8FAFF] dark:bg-slate-800/60 text-xs text-slate-500 hover:text-slate-900 hover:border-[#CFDDF5] dark:hover:text-white transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              Search studio…
              <kbd className="font-mono text-[10px] text-slate-400 ml-1 px-1 py-0.5 rounded bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-700">
                {navigator.platform.includes('Mac') ? '⌘K' : 'Ctrl K'}
              </kbd>
            </button>

            <Button
              variant="primary"
              size="sm"
              className="max-sm:!hidden sm:inline-flex"
              onClick={() => {
                if (navigate('agents')) setCreateAgentOpen(true);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              New agent
            </Button>

            {workspaces.length > 1 && (
              <Select
                aria-label="Select workspace"
                value={workspaceId}
                onChange={(e) => switchWorkspace(e.target.value)}
                className="w-auto max-w-44 py-1.5 text-xs max-xl:!hidden xl:block"
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </Select>
            )}

            {view !== 'overview' && <PWAInstallButton compact />}

            {/* Activity Notifications Popover (real workspace runs) */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                aria-label="Recent activity"
                className="relative p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-[#F3F6FC] dark:hover:bg-slate-800 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {recentActivity.length > 0 && (
                  <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-[#3767F5]" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.2)] overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-[#EEF2F8] dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-50">
                      Recent runs
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate('history')}
                      className="text-[11px] font-medium text-[#3767F5] dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#EEF2F8] dark:divide-slate-800">
                    {recentActivity.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-slate-500">
                        No recent executions yet.
                      </div>
                    ) : (
                      recentActivity.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => navigate('history', { runId: r.id })}
                          className="w-full px-4 py-3 text-left hover:bg-[#F8FAFF] dark:hover:bg-slate-800/60 flex items-start justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                              {r.agentName}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {formatRelativeTime(r.startedAt)}
                            </div>
                          </div>
                          <StatusLabel status={r.status} />
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-[#F3F6FC] dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {/* Profile / Studio Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                aria-label="Workspace menu"
                className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#3767F5] to-[#9B8AFB] text-white text-xs font-semibold flex items-center justify-center shadow-xs cursor-pointer"
              >
                {(activeWorkspace?.name ?? 'OS').slice(0, 2).toUpperCase()}
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.2)] p-1.5 z-40">
                  <div className="px-3 py-2 border-b border-[#EEF2F8] dark:border-slate-800 mb-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-50 truncate">
                      {activeWorkspace?.name ?? 'Default Workspace'}
                    </div>
                    <div className="text-[11px] text-slate-400">Veylopic Studio</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('settings')}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs text-slate-700 dark:text-slate-200 hover:bg-[#F8FAFF] dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Workspace Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('docs')}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs text-slate-700 dark:text-slate-200 hover:bg-[#F8FAFF] dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Documentation
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      void handleDownloadSource();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs text-slate-700 dark:text-slate-200 hover:bg-[#F8FAFF] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#3767F5]" />
                    Download Source (.zip)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      showHome();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs text-[#3767F5] dark:text-blue-400 hover:bg-[#EEF5FF] dark:hover:bg-slate-800 cursor-pointer"
                  >
                    View Homepage
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Viewport Content */}
        <main key={workspaceId} className="flex-1 p-4 lg:p-6 max-w-[1520px] w-full mx-auto">
          <Suspense
            fallback={
              <div role="status" className="p-6">
                Loading view…
              </div>
            }
          >
            {loadError && (
              <div role="alert" className="mb-4 p-3 rounded-xl bg-amber-100 text-amber-950">
                Could not refresh. {loadError}{' '}
                <button className="underline" onClick={() => void refreshAll()}>
                  Retry
                </button>
              </div>
            )}
            {view === 'overview' && (
              <OverviewView
                key={workspaceId}
                summary={summary}
                loading={loading}
                onNavigate={navigate}
                onCreateAgent={() => {
                  if (navigate('agents')) setCreateAgentOpen(true);
                }}
              />
            )}

            {view === 'agents' && (
              <AgentsView
                agents={agents}
                providers={providers}
                createModalOpen={createAgentOpen}
                onSetCreateModalOpen={setCreateAgentOpen}
                onRefresh={() => refreshAll()}
                onOpenBuilder={(id) => navigate('builder', { agentId: id })}
                onOpenPlayground={(id) => navigate('playground', { agentId: id })}
                onToast={toast}
              />
            )}

            {view === 'builder' && (
              <AgentBuilderView
                agents={agents}
                selectedAgentId={selectedAgentId}
                providers={providers}
                tools={tools}
                plugins={plugins}
                knowledgeDocs={knowledgeDocs}
                onSelectAgent={(id) => {
                  if (canLeave()) setSelectedAgentId(id);
                }}
                onRefresh={() => refreshAll()}
                onOpenPlayground={(id) => navigate('playground', { agentId: id })}
                onOpenCreateAgent={() => {
                  if (navigate('agents')) setCreateAgentOpen(true);
                }}
                onNavigate={navigate}
                onToast={toast}
              />
            )}

            {view === 'playground' && (
              <PlaygroundView
                key={selectedAgentId}
                agents={agents}
                providers={providers}
                selectedAgentId={selectedAgentId}
                onSelectAgent={(id) => setSelectedAgentId(id)}
                onOpenBuilder={(id) => navigate('builder', { agentId: id })}
                onNavigate={navigate}
                onRunCompleted={() => refreshAll()}
                onToast={toast}
              />
            )}

            {view === 'workflows' && (
              <Suspense
                fallback={
                  <div className="h-[520px] rounded-2xl bg-white dark:bg-slate-900 border border-[#E8EDF5] dark:border-slate-800 flex items-center justify-center text-sm text-slate-500">
                    Loading visual workflow canvas…
                  </div>
                }
              >
                <WorkflowsView
                  workflows={workflows}
                  agents={agents}
                  providers={providers}
                  tools={tools}
                  onRefresh={() => refreshAll()}
                  onToast={toast}
                />
              </Suspense>
            )}

            {view === 'history' && (
              <HistoryView
                runs={runs}
                agents={agents}
                initialRunId={initialRunId}
                onOpenPlayground={(id) => navigate('playground', { agentId: id })}
                onToast={toast}
              />
            )}

            {view === 'tools' && (
              <ToolsView
                key={activeNavId}
                initialTab={activeNavId === 'mcp' ? 'mcp' : 'library'}
                tools={tools}
                mcpServers={mcpServers}
                openApiSources={openApiSources}
                onRefresh={() => refreshAll()}
                onToast={toast}
              />
            )}

            {view === 'plugins' && (
              <PluginsView plugins={plugins} onRefresh={() => refreshAll()} onToast={toast} />
            )}

            {view === 'knowledge' && (
              <KnowledgeView
                documents={knowledgeDocs}
                memories={memories}
                agents={agents}
                onRefresh={() => refreshAll()}
                onToast={toast}
              />
            )}

            {view === 'providers' && (
              <ProvidersView
                providers={providers}
                onRefresh={() => refreshAll()}
                onNavigate={navigate}
                onToast={toast}
              />
            )}

            {view === 'openrouter' && (
              <OpenRouterView
                providers={providers}
                agents={agents}
                onRefresh={() => refreshAll()}
                onToast={toast}
              />
            )}

            {view === 'diagnostics' && (
              <DiagnosticsView
                agents={agents}
                testCases={testCases}
                onRefresh={() => refreshAll()}
                onToast={toast}
              />
            )}

            {(view === 'settings' || view === 'docs') && (
              <SettingsView
                key={activeNavId}
                securityFirst={activeNavId === 'security'}
                protectedMode={requiresAuth}
                mode={view}
                theme={theme}
                onSetTheme={setTheme}
                workspaces={workspaces}
                activeWorkspaceId={workspaceId}
                onSelectWorkspace={switchWorkspace}
                onRefresh={() => refreshAll()}
                onToast={toast}
              />
            )}
          </Suspense>
        </main>
      </div>

      {/* Command Palette */}
      <Modal
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        title="Command palette"
        maxWidth="max-w-md"
      >
        <div className="space-y-3">
          <Input
            autoFocus
            placeholder="Jump to a screen, plugin, or agent..."
            value={commandQuery}
            onChange={(e) => setCommandQuery(e.target.value)}
          />
          <div className="max-h-72 overflow-y-auto divide-y divide-[#EEF2F8] dark:divide-slate-800">
            {flatCommands.map((cmd) => (
              <button
                key={cmd.id}
                type="button"
                onClick={cmd.action}
                className="w-full text-left px-3 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:bg-[#F8FAFF] dark:hover:bg-slate-800 rounded-xl flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="truncate">{cmd.label}</span>
                <span className="text-[10px] font-medium text-slate-400 shrink-0">{cmd.group}</span>
              </button>
            ))}
            {flatCommands.length === 0 && (
              <p className="py-6 text-center text-xs text-slate-500">No matching commands.</p>
            )}
          </div>
        </div>
      </Modal>

      <ToastStack toasts={toasts} onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))} />
      <OfflineIndicator />
    </div>
  );
}
