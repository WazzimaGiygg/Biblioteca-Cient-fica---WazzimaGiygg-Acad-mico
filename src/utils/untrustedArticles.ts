import type { Article } from '../types/academico';
import type { UntrustedArticleRecord } from '../types/extensions';
import {
  normalizeScholarDoi,
  normalizeScholarOpenAlexId,
  normalizeScholarTitle,
  normalizeScholarUrl,
} from './duplicateChecker';

export const MAX_UNTRUSTED_ARTICLES = 2000;

export const UNTRUSTED_PRESET_REASONS: readonly string[] = [
  'Fonte predatória ou sem revisão por pares confiável',
  'Artigo retratado, corrigido ou formalmente contestado',
  'Metadados inconsistentes, enganosos ou incompletos',
  'Link externo suspeito, quebrado ou incompatível',
  'Conteúdo fora do escopo científico verificado',
];

export interface UntrustedIndex {
  byDoi: Map<string, UntrustedArticleRecord>;
  byOpenAlexId: Map<string, UntrustedArticleRecord>;
  byPmid: Map<string, UntrustedArticleRecord>;
  byUrl: Map<string, UntrustedArticleRecord>;
  byUid: Map<string, UntrustedArticleRecord>;
  byArticleId: Map<string, UntrustedArticleRecord>;
  byTitle: Map<string, UntrustedArticleRecord>;
}

function sanitizeSafeHttpUrl(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    if (parsed.username || parsed.password) return undefined;
    return trimmed.slice(0, 500);
  } catch {
    return undefined;
  }
}

export function buildUntrustedRecordId(
  candidate: Pick<
    UntrustedArticleRecord,
    'doi' | 'openAlexId' | 'pmid' | 'originalUrl' | 'uid' | 'articleId' | 'title'
  >,
): string {
  const doi = normalizeScholarDoi(candidate.doi);
  if (doi) return `doi:${doi}`;
  const oa = normalizeScholarOpenAlexId(candidate.openAlexId);
  if (oa) return `oa:${oa}`;
  const pmid = candidate.pmid?.trim().toLowerCase();
  if (pmid) return `pmid:${pmid}`;
  const url = normalizeScholarUrl(candidate.originalUrl);
  if (url && !url.includes('doi.org/')) return `url:${url.slice(0, 120)}`;
  const artId = candidate.articleId?.trim().toLowerCase();
  if (artId && !artId.startsWith('ext-')) return `art:${artId.slice(0, 120)}`;
  const uid = candidate.uid?.trim().toLowerCase();
  if (uid && !uid.startsWith('ext-')) return `uid:${uid.slice(0, 120)}`;
  const title = normalizeScholarTitle(candidate.title);
  return `title:${title.slice(0, 120) || 'untitled'}`;
}

export function sanitizeUntrustedArticles(raw: unknown): UntrustedArticleRecord[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: UntrustedArticleRecord[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 300) : '';
    if (!title) continue;

    const doi = normalizeScholarDoi(typeof obj.doi === 'string' ? obj.doi : undefined) || undefined;
    const openAlexId =
      normalizeScholarOpenAlexId(typeof obj.openAlexId === 'string' ? obj.openAlexId : undefined) ||
      undefined;
    const pmid =
      typeof obj.pmid === 'string' && obj.pmid.trim()
        ? obj.pmid.trim().toLowerCase().slice(0, 64)
        : undefined;
    const originalUrl = sanitizeSafeHttpUrl(
      typeof obj.originalUrl === 'string' ? obj.originalUrl : undefined,
    );
    const uid =
      typeof obj.uid === 'string' && obj.uid.trim() ? obj.uid.trim().slice(0, 160) : undefined;
    const articleId =
      typeof obj.articleId === 'string' && obj.articleId.trim()
        ? obj.articleId.trim().slice(0, 160)
        : undefined;
    const sourceRepo =
      typeof obj.sourceRepo === 'string' && obj.sourceRepo.trim()
        ? obj.sourceRepo.trim().slice(0, 120)
        : undefined;
    const reason =
      typeof obj.reason === 'string' && obj.reason.trim()
        ? obj.reason.trim().slice(0, 500)
        : 'Marcado como não confiável pela administração.';
    const authors = Array.isArray(obj.authors)
      ? obj.authors
          .map((a) => (typeof a === 'string' ? a.trim().slice(0, 100) : ''))
          .filter(Boolean)
          .slice(0, 10)
      : undefined;
    const year =
      typeof obj.year === 'string' && /^\d{4}$/.test(obj.year.trim())
        ? obj.year.trim()
        : undefined;
    const flaggedAt =
      typeof obj.flaggedAt === 'string' && Number.isFinite(Date.parse(obj.flaggedAt))
        ? obj.flaggedAt
        : new Date().toISOString();
    const flaggedByEmail =
      typeof obj.flaggedByEmail === 'string' && obj.flaggedByEmail.trim()
        ? obj.flaggedByEmail.trim().slice(0, 120)
        : undefined;

    const rawId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 160) : '';
    const id =
      rawId ||
      buildUntrustedRecordId({
        doi,
        openAlexId,
        pmid,
        originalUrl,
        uid,
        articleId,
        title,
      });

    if (seen.has(id)) continue;
    seen.add(id);

    const record: UntrustedArticleRecord = {
      id,
      title,
      reason,
      flaggedAt,
    };
    if (sourceRepo) record.sourceRepo = sourceRepo;
    if (doi) record.doi = doi;
    if (openAlexId) record.openAlexId = openAlexId;
    if (pmid) record.pmid = pmid;
    if (originalUrl) record.originalUrl = originalUrl;
    if (uid) record.uid = uid;
    if (articleId) record.articleId = articleId;
    if (authors && authors.length > 0) record.authors = authors;
    if (year) record.year = year;
    if (flaggedByEmail) record.flaggedByEmail = flaggedByEmail;

    out.push(record);
    if (out.length >= MAX_UNTRUSTED_ARTICLES) break;
  }

  return out;
}

export function buildUntrustedIndex(records: UntrustedArticleRecord[]): UntrustedIndex {
  const index: UntrustedIndex = {
    byDoi: new Map(),
    byOpenAlexId: new Map(),
    byPmid: new Map(),
    byUrl: new Map(),
    byUid: new Map(),
    byArticleId: new Map(),
    byTitle: new Map(),
  };

  for (const rec of records) {
    const doi = normalizeScholarDoi(rec.doi);
    if (doi && !index.byDoi.has(doi)) index.byDoi.set(doi, rec);

    const oaId = normalizeScholarOpenAlexId(rec.openAlexId);
    if (oaId && !index.byOpenAlexId.has(oaId)) index.byOpenAlexId.set(oaId, rec);

    const pmid = rec.pmid?.trim().toLowerCase();
    if (pmid && !index.byPmid.has(pmid)) index.byPmid.set(pmid, rec);

    const url = normalizeScholarUrl(rec.originalUrl);
    if (url && !url.includes('doi.org/') && !index.byUrl.has(url)) {
      index.byUrl.set(url, rec);
    }

    const artId = rec.articleId?.trim().toLowerCase();
    if (artId && !index.byArticleId.has(artId)) index.byArticleId.set(artId, rec);

    const uid = rec.uid?.trim().toLowerCase();
    if (uid && !index.byUid.has(uid)) index.byUid.set(uid, rec);

    const normTitle = normalizeScholarTitle(rec.title);
    if (normTitle && !index.byTitle.has(normTitle)) index.byTitle.set(normTitle, rec);
  }

  return index;
}

export function findUntrustedArticle(
  candidate:
    | Pick<Article, 'id' | 'uid' | 'title' | 'doi' | 'openAlexId' | 'pmid' | 'originalUrl'>
    | null
    | undefined,
  index: UntrustedIndex,
): UntrustedArticleRecord | null {
  if (!candidate) return null;

  const doi = normalizeScholarDoi(candidate.doi);
  if (doi && index.byDoi.has(doi)) return index.byDoi.get(doi) || null;

  const oaId = normalizeScholarOpenAlexId(candidate.openAlexId);
  if (oaId && index.byOpenAlexId.has(oaId)) return index.byOpenAlexId.get(oaId) || null;

  const pmid = candidate.pmid?.trim().toLowerCase();
  if (pmid && index.byPmid.has(pmid)) return index.byPmid.get(pmid) || null;

  const artId = candidate.id?.trim().toLowerCase();
  if (artId && index.byArticleId.has(artId)) return index.byArticleId.get(artId) || null;

  const uid = candidate.uid?.trim().toLowerCase();
  if (uid && index.byUid.has(uid)) return index.byUid.get(uid) || null;

  const url = normalizeScholarUrl(candidate.originalUrl);
  if (url && !url.includes('doi.org/') && index.byUrl.has(url)) {
    return index.byUrl.get(url) || null;
  }

  const normTitle = normalizeScholarTitle(candidate.title);
  if (normTitle && index.byTitle.has(normTitle)) return index.byTitle.get(normTitle) || null;

  return null;
}

export function createUntrustedRecordFromArticle(
  article: Pick<
    Article,
    | 'id'
    | 'uid'
    | 'title'
    | 'doi'
    | 'openAlexId'
    | 'pmid'
    | 'originalUrl'
    | 'sourceRepo'
    | 'authors'
    | 'lastModified'
    | 'createdAt'
    | 'timestamp'
  >,
  reason: string,
  adminEmail?: string | null,
): UntrustedArticleRecord {
  const doi = normalizeScholarDoi(article.doi) || undefined;
  const openAlexId = normalizeScholarOpenAlexId(article.openAlexId) || undefined;
  const pmid = article.pmid?.trim().toLowerCase() || undefined;
  const originalUrl = sanitizeSafeHttpUrl(article.originalUrl);
  const dateObj = article.lastModified || article.createdAt || article.timestamp;
  const year =
    dateObj instanceof Date && !Number.isNaN(dateObj.getTime())
      ? String(dateObj.getFullYear())
      : undefined;
  const id = buildUntrustedRecordId({
    doi,
    openAlexId,
    pmid,
    originalUrl,
    uid: article.uid,
    articleId: article.id,
    title: article.title,
  });

  const record: UntrustedArticleRecord = {
    id,
    title: article.title.trim().slice(0, 300),
    reason: reason.trim().slice(0, 500) || 'Marcado como não confiável pela administração.',
    flaggedAt: new Date().toISOString(),
  };
  if (article.sourceRepo) record.sourceRepo = article.sourceRepo.trim().slice(0, 120);
  if (doi) record.doi = doi;
  if (openAlexId) record.openAlexId = openAlexId;
  if (pmid) record.pmid = pmid;
  if (originalUrl) record.originalUrl = originalUrl;
  if (article.uid) record.uid = article.uid.trim().slice(0, 160);
  if (article.id) record.articleId = article.id.trim().slice(0, 160);
  if (article.authors?.length) {
    record.authors = article.authors
      .map((a) => a.trim().slice(0, 100))
      .filter(Boolean)
      .slice(0, 10);
  }
  if (year && /^\d{4}$/.test(year)) record.year = year;
  if (adminEmail?.trim()) record.flaggedByEmail = adminEmail.trim().slice(0, 120);

  return record;
}

/**
 * Converte um registro sinalizado em um objeto Article seguro para listagem pública na busca.
 * Nunca expõe e-mails internos ou dados privados de quem sinalizou o registro.
 */
export function untrustedRecordToPublicArticle(record: UntrustedArticleRecord): Article {
  const flaggedDate = Number.isFinite(Date.parse(record.flaggedAt))
    ? new Date(record.flaggedAt)
    : null;
  const yearDate =
    record.year && /^\d{4}$/.test(record.year.trim())
      ? new Date(`${record.year.trim()}-01-01T00:00:00.000Z`)
      : flaggedDate;
  const safeUrl = sanitizeSafeHttpUrl(record.originalUrl);
  const safeId = `reported-${record.id}`;

  return {
    id: safeId,
    uid: record.uid || safeId,
    title: record.title,
    description: record.reason,
    content: record.reason,
    ...(safeUrl ? { originalUrl: safeUrl } : {}),
    authors: record.authors && record.authors.length > 0 ? [...record.authors] : [],
    students: [],
    type: 'Artigo',
    language: 'pt',
    status: 'published',
    views: 0,
    shares: 0,
    citation: '',
    createdAt: yearDate,
    lastModified: flaggedDate || yearDate,
    timestamp: flaggedDate,
    sources: record.sourceRepo ? [record.sourceRepo] : [],
    ...(record.doi ? { doi: record.doi } : {}),
    ...(record.openAlexId ? { openAlexId: record.openAlexId } : {}),
    ...(record.pmid ? { pmid: record.pmid } : {}),
    ...(record.sourceRepo ? { sourceRepo: record.sourceRepo } : {}),
    isExternal: true,
  };
}

