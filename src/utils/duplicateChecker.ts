import type { Article } from '../types/academico';
import { generateUID } from './formatters';

export type DuplicateReason = 'DOI' | 'OpenAlex ID' | 'PMID' | 'Título' | 'URL' | 'UID';

export interface DuplicateMatchResult {
  isDuplicate: boolean;
  reason?: DuplicateReason;
  matchedArticle?: Article;
}

export interface DuplicateIndex {
  byDoi: Map<string, Article>;
  byOpenAlexId: Map<string, Article>;
  byPmid: Map<string, Article>;
  byTitle: Map<string, Article>;
  byUrl: Map<string, Article>;
  byUid: Map<string, Article>;
}

export function normalizeScholarDoi(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .replace(/[.,;)\]]+$/, '')
    .toLowerCase();
}

export function normalizeScholarTitle(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeScholarOpenAlexId(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/^https?:\/\/(?:api\.)?openalex\.org\/works\//i, '')
    .toLowerCase();
}

export function normalizeScholarUrl(raw?: string | null): string {
  if (!raw) return '';
  const cleaned = raw.trim().replace(/#.*$/, '');
  if (!cleaned) return '';
  return cleaned
    .replace(/^https?:\/\/(www\.)?/i, '')
    .replace(/\/+$/, '')
    .toLowerCase();
}

function scoreCompleteness(art: Article): number {
  let score = 0;
  if (art.doi) score += 5;
  if (art.description) score += Math.min(4, Math.floor(art.description.length / 80));
  if (art.oaPdfUrl) score += 3;
  if (art.openAlexId) score += 2;
  if (art.authors.length > 0) score += 2;
  if (typeof art.citedByCount === 'number' && art.citedByCount > 0) score += 1;
  return score;
}

export function registerArticleInIndex(index: DuplicateIndex, article: Article): void {
  const doi = normalizeScholarDoi(article.doi);
  if (doi && !index.byDoi.has(doi)) index.byDoi.set(doi, article);

  const oaId = normalizeScholarOpenAlexId(article.openAlexId);
  if (oaId && !index.byOpenAlexId.has(oaId)) index.byOpenAlexId.set(oaId, article);

  const pmid = article.pmid?.trim().toLowerCase();
  if (pmid && !index.byPmid.has(pmid)) index.byPmid.set(pmid, article);

  const normTitle = normalizeScholarTitle(article.title);
  if (normTitle && !index.byTitle.has(normTitle)) index.byTitle.set(normTitle, article);

  const uid = article.uid?.trim().toLowerCase() || generateUID(article.title).toLowerCase();
  if (uid && !index.byUid.has(uid)) index.byUid.set(uid, article);

  const origUrl = normalizeScholarUrl(article.originalUrl);
  if (origUrl && !origUrl.includes('doi.org/') && !index.byUrl.has(origUrl)) {
    index.byUrl.set(origUrl, article);
  }
}

export function buildDuplicateIndex(existingArticles: Article[]): DuplicateIndex {
  const index: DuplicateIndex = {
    byDoi: new Map(),
    byOpenAlexId: new Map(),
    byPmid: new Map(),
    byTitle: new Map(),
    byUrl: new Map(),
    byUid: new Map(),
  };

  for (const art of existingArticles) {
    registerArticleInIndex(index, art);
  }

  return index;
}

export function findDuplicateArticle(
  candidate: Pick<Article, 'title' | 'doi' | 'openAlexId' | 'pmid' | 'originalUrl' | 'uid'>,
  index: DuplicateIndex,
): DuplicateMatchResult {
  const doi = normalizeScholarDoi(candidate.doi);
  if (doi && index.byDoi.has(doi)) {
    return { isDuplicate: true, reason: 'DOI', matchedArticle: index.byDoi.get(doi) };
  }

  const oaId = normalizeScholarOpenAlexId(candidate.openAlexId);
  if (oaId && index.byOpenAlexId.has(oaId)) {
    return { isDuplicate: true, reason: 'OpenAlex ID', matchedArticle: index.byOpenAlexId.get(oaId) };
  }

  const pmid = candidate.pmid?.trim().toLowerCase();
  if (pmid && index.byPmid.has(pmid)) {
    return { isDuplicate: true, reason: 'PMID', matchedArticle: index.byPmid.get(pmid) };
  }

  const normTitle = normalizeScholarTitle(candidate.title);
  if (normTitle && index.byTitle.has(normTitle)) {
    return { isDuplicate: true, reason: 'Título', matchedArticle: index.byTitle.get(normTitle) };
  }

  const candidateUid = (candidate.uid || generateUID(candidate.title)).trim().toLowerCase();
  if (candidateUid && index.byUid.has(candidateUid)) {
    return { isDuplicate: true, reason: 'UID', matchedArticle: index.byUid.get(candidateUid) };
  }

  const normUrl = normalizeScholarUrl(candidate.originalUrl);
  if (normUrl && !normUrl.includes('doi.org/') && index.byUrl.has(normUrl)) {
    return { isDuplicate: true, reason: 'URL', matchedArticle: index.byUrl.get(normUrl) };
  }

  return { isDuplicate: false };
}

/**
 * Deduplicates an incoming batch internally (preferring the richest metadata record)
 */
export function deduplicateArticleBatch(items: Article[]): {
  uniqueItems: Article[];
  internalDuplicatesRemoved: number;
} {
  const sortedByRichness = [...items].sort((a, b) => scoreCompleteness(b) - scoreCompleteness(a));
  const index = buildDuplicateIndex([]);
  const uniqueSet = new Set<Article>();
  let removed = 0;

  for (const item of sortedByRichness) {
    const match = findDuplicateArticle(item, index);
    if (match.isDuplicate) {
      removed += 1;
      continue;
    }
    registerArticleInIndex(index, item);
    uniqueSet.add(item);
  }

  // Preserve original display order for the kept unique items
  const uniqueItems = items.filter((item) => uniqueSet.has(item));
  return {
    uniqueItems,
    internalDuplicatesRemoved: removed,
  };
}
