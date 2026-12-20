import crypto from 'node:crypto';
import type { KnowledgeDocument } from '../src/shared/types';

export function chunkText(text: string, chunkSize = 700, overlap = 120): KnowledgeDocument['chunks'] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const chunks: KnowledgeDocument['chunks'] = [];
  let start = 0;
  let index = 0;

  while (start < cleaned.length && index < 200) {
    let end = Math.min(start + chunkSize, cleaned.length);
    if (end < cleaned.length) {
      const paragraphBreak = cleaned.lastIndexOf('\n\n', end);
      const sentenceBreak = cleaned.lastIndexOf('. ', end);
      if (paragraphBreak > start + chunkSize * 0.4) {
        end = paragraphBreak + 2;
      } else if (sentenceBreak > start + chunkSize * 0.4) {
        end = sentenceBreak + 2;
      }
    }
    const content = cleaned.slice(start, end).trim();
    if (content) {
      chunks.push({
        id: `chk_${crypto.randomUUID().slice(0, 8)}`,
        index,
        content,
        tokenEstimate: Math.ceil(content.length / 4),
      });
      index++;
    }
    if (end >= cleaned.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}

export interface SearchHit {
  documentId: string;
  documentTitle: string;
  chunkId: string;
  chunkIndex: number;
  content: string;
  score: number;
  matchedTerms: string[];
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'this', 'that', 'it', 'as',
  'from', 'what', 'which', 'how', 'when', 'where', 'who', 'can', 'will', 'do', 'does',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

export function searchKnowledge(
  docs: KnowledgeDocument[],
  query: string,
  topK = 5,
): SearchHit[] {
  const queryTerms = Array.from(new Set(tokenize(query)));
  if (queryTerms.length === 0) return [];

  const allChunks: Array<{ doc: KnowledgeDocument; chunk: KnowledgeDocument['chunks'][number]; tokens: string[] }> = [];
  for (const doc of docs) {
    if (doc.status !== 'indexed') continue;
    for (const chunk of doc.chunks) {
      allChunks.push({ doc, chunk, tokens: tokenize(chunk.content) });
    }
  }
  if (allChunks.length === 0) return [];

  // Compute IDF across chunks
  const df = new Map<string, number>();
  for (const term of queryTerms) {
    let count = 0;
    for (const item of allChunks) {
      if (item.tokens.includes(term) || item.doc.title.toLowerCase().includes(term)) {
        count++;
      }
    }
    df.set(term, count);
  }

  const hits: SearchHit[] = [];
  for (const { doc, chunk, tokens } of allChunks) {
    const tfMap = new Map<string, number>();
    for (const t of tokens) tfMap.set(t, (tfMap.get(t) ?? 0) + 1);

    let score = 0;
    const matchedTerms: string[] = [];
    for (const term of queryTerms) {
      const tf = tfMap.get(term) ?? 0;
      const inTitle = doc.title.toLowerCase().includes(term) ? 1.5 : 0;
      if (tf > 0 || inTitle > 0) {
        matchedTerms.push(term);
        const idf = Math.log((allChunks.length + 1) / ((df.get(term) ?? 0) + 1)) + 1;
        score += (Math.log(1 + tf) + inTitle) * idf;
      }
    }

    if (score > 0) {
      hits.push({
        documentId: doc.id,
        documentTitle: doc.title,
        chunkId: chunk.id,
        chunkIndex: chunk.index,
        content: chunk.content,
        score: Number(score.toFixed(3)),
        matchedTerms,
      });
    }
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, topK);
}
