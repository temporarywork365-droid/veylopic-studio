import React, { useState } from 'react';
import {
  BookOpen,
  Brain,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch, formatRelativeTime } from '../lib/api';
import type { Agent, KnowledgeDocument, MemoryEntry } from '../shared/types';
import {
  Button,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  Select,
  StatusLabel,
  Textarea,
} from '../components/ui/Primitives';

interface KnowledgeViewProps {
  documents: KnowledgeDocument[];
  memories: MemoryEntry[];
  agents: Agent[];
  onRefresh: () => Promise<void>;
  onToast: (tone: 'success' | 'error' | 'info' | 'warning', msg: string) => void;
}

interface SearchHit {
  documentTitle: string;
  chunkIndex: number;
  content: string;
  score: number;
  matchedTerms: string[];
}

export const KnowledgeView: React.FC<KnowledgeViewProps> = ({
  documents,
  memories,
  agents,
  onRefresh,
  onToast,
}) => {
  const [tab, setTab] = useState<'docs' | 'memory'>('docs');
  const [docModal, setDocModal] = useState(false);
  const [title, setTitle] = useState('');
  const [filename, setFilename] = useState('notes.md');
  const [content, setContent] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);

  const [memAgentId, setMemAgentId] = useState(agents[0]?.id ?? '');
  const [memKey, setMemKey] = useState('');
  const [memVal, setMemVal] = useState('');
  const [memScope, setMemScope] = useState<'persistent' | 'session'>('persistent');

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.(txt|md|markdown|csv|json)$/i.test(file.name)) {
      onToast(
        'warning',
        'Direct text extraction supports TXT, Markdown, CSV, and JSON. Paste extracted text for PDF/DOCX.',
      );
      return;
    }
    setFilename(file.name);
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
    const reader = new FileReader();
    reader.onload = () => setContent(String(reader.result ?? ''));
    reader.readAsText(file);
  };

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/knowledge', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), filename, content }),
      });
      await onRefresh();
      setDocModal(false);
      setTitle(''); setContent('');
      onToast('success', 'Document chunked and indexed for retrieval.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Indexing failed.');
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ hits: SearchHit[] }>('/knowledge/search', {
        method: 'POST',
        body: JSON.stringify({ query: searchQuery }),
      });
      setHits(res.hits);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Search failed.');
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetAgent = memAgentId || agents[0]?.id;
    if (!targetAgent) {
      onToast('warning', 'Create an agent first to attach memory entries.');
      return;
    }
    try {
      await apiFetch('/memories', {
        method: 'POST',
        body: JSON.stringify({ agentId: targetAgent, scope: memScope, key: memKey, value: memVal }),
      });
      await onRefresh();
      setMemKey(''); setMemVal('');
      onToast('success', 'Memory entry saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save memory.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Knowledge & memory
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Index documents with automatic chunking and keyword TF-IDF retrieval, and inspect transparent agent memory.
          </p>
        </div>
        <Button variant="primary" onClick={() => setDocModal(true)}>
          <Plus className="w-4 h-4" />
          Add document
        </Button>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
        <button
          type="button"
          onClick={() => setTab('docs')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'docs' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Documents ({documents.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('memory')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
            tab === 'memory' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          Agent memory ({memories.length})
        </button>
      </div>

      {tab === 'docs' && (
        <div className="space-y-5">
          {/* Retrieval Tester */}
          <form onSubmit={(e) => void handleSearch(e)} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  placeholder="Test retrieval across indexed documents..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Button variant="secondary" type="submit" disabled={!searchQuery.trim()}>
                Search index
              </Button>
            </div>
            {hits !== null && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {hits.length === 0 ? (
                  <p className="text-xs text-slate-500">No matching chunks found for &ldquo;{searchQuery}&rdquo;.</p>
                ) : (
                  hits.map((h, idx) => (
                    <div key={idx} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                      <div className="flex items-center justify-between text-slate-500 mb-1">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {h.documentTitle} · Chunk #{h.chunkIndex + 1}
                        </span>
                        <span className="font-mono tabular-nums">Score {h.score}</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 line-clamp-3">{h.content}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </form>

          {documents.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="w-5 h-5" />}
              title="No knowledge documents indexed"
              description="Upload Markdown, TXT, CSV, or JSON files—or paste text directly—to give your agents grounded context."
              action={
                <Button variant="primary" size="sm" onClick={() => setDocModal(true)}>
                  Add first document
                </Button>
              }
            />
          ) : (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 text-left">
                    <th className="px-4 py-3 font-medium">Document</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Chunks</th>
                    <th className="px-4 py-3 font-medium text-right">Size</th>
                    <th className="px-4 py-3 font-medium">Updated</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {documents.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">{doc.title}</div>
                        <div className="text-xs text-slate-500 font-mono">{doc.filename}</div>
                      </td>
                      <td className="px-4 py-3"><StatusLabel status={doc.status} /></td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">{doc.chunkCount}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                        {(doc.sizeBytes / 1024).toFixed(1)} KB
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{formatRelativeTime(doc.updatedAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Re-index ${doc.title}`}
                            onClick={() => void apiFetch(`/knowledge/${doc.id}/reindex`, { method: 'POST' }).then(() => { void onRefresh(); onToast('success', 'Re-indexed document.'); })}
                            className="p-1.5 rounded text-slate-400 hover:text-blue-600 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${doc.title}`}
                            onClick={() => void apiFetch(`/knowledge/${doc.id}`, { method: 'DELETE' }).then(() => { void onRefresh(); onToast('success', 'Deleted document.'); })}
                            className="p-1.5 rounded text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'memory' && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500">Enable matching memory in Agent Builder. Session notes expire when the server restarts. Never save secrets here.</p>
          <form onSubmit={(e) => void handleAddMemory(e)} className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-3">
              <FieldLabel htmlFor="mem-agt" label="Agent" />
              <Select id="mem-agt" value={memAgentId || agents[0]?.id || ''} onChange={(e) => setMemAgentId(e.target.value)}>
                {agents.length === 0 ? <option value="">No agents</option> : agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </div>
            <div className="md:col-span-2">
              <FieldLabel htmlFor="mem-scope" label="Scope" />
              <Select id="mem-scope" value={memScope} onChange={(e) => setMemScope(e.target.value as 'persistent' | 'session')}>
                <option value="persistent">Persistent</option>
                <option value="session">Until server restart</option>
              </Select>
            </div>
            <div className="md:col-span-2">
              <FieldLabel htmlFor="mem-key" label="Key" />
              <Input id="mem-key" placeholder="preferred_format" value={memKey} onChange={(e) => setMemKey(e.target.value)} required />
            </div>
            <div className="md:col-span-3">
              <FieldLabel htmlFor="mem-val" label="Value" />
              <Input id="mem-val" placeholder="Concise Markdown tables" value={memVal} onChange={(e) => setMemVal(e.target.value)} required />
            </div>
            <div className="md:col-span-2">
              <Button variant="primary" type="submit" className="w-full" disabled={agents.length === 0}>
                Add fact
              </Button>
            </div>
          </form>

          {memories.length === 0 ? (
            <EmptyState
              icon={<Brain className="w-5 h-5" />}
              title="No saved memory entries"
              description="Explicitly store facts per agent so memory stays completely transparent and deletable."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              {memories.map((m) => {
                const agt = agents.find((a) => a.id === m.agentId);
                return (
                  <div key={m.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        <span className="font-mono text-blue-600 dark:text-blue-400">{m.key}</span>: {m.value}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {agt?.name ?? 'Unknown agent'} · {m.scope} · {formatRelativeTime(m.updatedAt)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void apiFetch(`/memories/${m.id}`, { method: 'DELETE' }).then(onRefresh)}
                      aria-label={`Delete memory ${m.key}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <Modal open={docModal} onClose={() => setDocModal(false)} title="Add knowledge document" maxWidth="max-w-xl">
        <form onSubmit={(e) => void handleAddDoc(e)} className="space-y-4">
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="w-3.5 h-3.5" />
              Choose file (.md, .txt, .json, .csv)
              <input type="file" accept=".txt,.md,.markdown,.csv,.json" className="hidden" onChange={handleFileUpload} />
            </label>
            <span className="text-xs text-slate-500">{filename}</span>
          </div>
          <div>
            <FieldLabel htmlFor="doc-title" label="Document title" />
            <Input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Support Handbook" required />
          </div>
          <div>
            <FieldLabel htmlFor="doc-body" label="Content" />
            <Textarea id="doc-body" rows={9} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Paste Markdown or plain text content here..." required />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={() => setDocModal(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Index document</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
