import type {
  Article,
  DataSourceMode,
  ResearchAlert,
  SavedLibraryRecord,
  SearchField,
} from '../types/academico';
import { getSavedArticleIds, setSavedArticleIds, buildCitations, buildBulkLatex } from './formatters';
import {
  buildDuplicateIndex,
  findDuplicateArticle,
  normalizeScholarDoi,
  registerArticleInIndex,
} from './duplicateChecker';

const LIBRARY_RECORDS_KEY = 'academico_library_records_v2';
const CUSTOM_LABELS_KEY = 'academico_library_labels_v2';
const RESEARCH_ALERTS_KEY = 'academico_research_alerts_v1';
const SEARCH_HISTORY_KEY = 'academico_search_history_v1';

const DEFAULT_LABELS = ['Para ler', 'Referência chave', 'Metodologia', 'Revisão'];

export function getCustomLabels(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_LABELS_KEY);
    if (!raw) return DEFAULT_LABELS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((x): x is string => typeof x === 'string');
    }
    return DEFAULT_LABELS;
  } catch {
    return DEFAULT_LABELS;
  }
}

export function saveCustomLabels(labels: string[]): void {
  try {
    localStorage.setItem(CUSTOM_LABELS_KEY, JSON.stringify(Array.from(new Set(labels))));
  } catch {
    // Ignore storage errors
  }
}

export function getSavedLibraryMap(): Record<string, SavedLibraryRecord> {
  try {
    const raw = localStorage.getItem(LIBRARY_RECORDS_KEY);
    const parsed: Record<string, SavedLibraryRecord> = raw ? JSON.parse(raw) : {};

    // Migrate legacy IDs seamlessly
    const legacyIds = getSavedArticleIds();
    let changed = false;
    for (const id of legacyIds) {
      if (!parsed[id]) {
        parsed[id] = {
          id,
          savedAt: new Date().toISOString(),
          labels: [],
          note: '',
        };
        changed = true;
      }
    }
    if (changed) {
      localStorage.setItem(LIBRARY_RECORDS_KEY, JSON.stringify(parsed));
    }
    return parsed;
  } catch {
    return {};
  }
}

export function persistSavedLibraryMap(map: Record<string, SavedLibraryRecord>): void {
  try {
    localStorage.setItem(LIBRARY_RECORDS_KEY, JSON.stringify(map));
    setSavedArticleIds(Object.keys(map));
  } catch {
    // Ignore storage errors
  }
}

export function toggleArticleInLibrary(
  article: Article,
  currentMap: Record<string, SavedLibraryRecord>,
): { nextMap: Record<string, SavedLibraryRecord>; added: boolean } {
  const next = { ...currentMap };
  if (next[article.id]) {
    delete next[article.id];
    persistSavedLibraryMap(next);
    return { nextMap: next, added: false };
  }

  next[article.id] = {
    id: article.id,
    savedAt: new Date().toISOString(),
    labels: [],
    note: '',
    snapshot: article.isExternal ? article : undefined,
  };
  persistSavedLibraryMap(next);
  return { nextMap: next, added: true };
}

export function updateSavedRecordMeta(
  id: string,
  patch: Partial<Pick<SavedLibraryRecord, 'labels' | 'note'>>,
  currentMap: Record<string, SavedLibraryRecord>,
): Record<string, SavedLibraryRecord> {
  const existing = currentMap[id];
  if (!existing) return currentMap;
  const next = {
    ...currentMap,
    [id]: {
      ...existing,
      ...patch,
    },
  };
  persistSavedLibraryMap(next);
  return next;
}

export function getResearchAlerts(): ResearchAlert[] {
  try {
    const raw = localStorage.getItem(RESEARCH_ALERTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveResearchAlerts(alerts: ResearchAlert[]): void {
  try {
    localStorage.setItem(RESEARCH_ALERTS_KEY, JSON.stringify(alerts));
  } catch {
    // Ignore storage errors
  }
}

export function createResearchAlert(
  queryText: string,
  scope: SearchField,
  sourceMode: DataSourceMode,
): ResearchAlert[] {
  const existing = getResearchAlerts();
  const normalized = queryText.trim();
  if (!normalized) return existing;

  const already = existing.find(
    (a) => a.query.toLowerCase() === normalized.toLowerCase() && a.scope === scope,
  );
  if (already) return existing;

  const nextAlert: ResearchAlert = {
    id: `alert-${Date.now().toString(36)}`,
    query: normalized,
    scope,
    sourceMode,
    createdAt: new Date().toISOString(),
    lastCheckedAt: new Date().toISOString(),
    latestMatchCount: 0,
  };

  const next = [nextAlert, ...existing];
  saveResearchAlerts(next);
  return next;
}

export function getSearchHistory(): string[] {
  try {
    const raw = localStorage.getItem(SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function pushSearchHistory(queryText: string): string[] {
  const clean = queryText.trim();
  if (!clean || clean.length < 2) return getSearchHistory();
  const existing = getSearchHistory().filter((item) => item.toLowerCase() !== clean.toLowerCase());
  const next = [clean, ...existing].slice(0, 10);
  try {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function buildBulkCsv(articles: Article[], origin: string): string {
  const escapeCsv = (val: string | number | undefined) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };

  const header = [
    'Title',
    'Authors',
    'Year',
    'Venue/Journal',
    'Type',
    'Language',
    'DOI',
    'Cited By',
    'Views',
    'URL',
    'ABNT Citation',
  ].join(',');

  const rows = articles.map((art) => {
    const citations = buildCitations(art, origin);
    const year = (art.lastModified || art.createdAt || new Date()).getFullYear();
    const url = art.originalUrl || `${origin}/?uid=${encodeURIComponent(art.uid || art.id)}`;
    return [
      escapeCsv(art.title),
      escapeCsv(art.authors.join('; ')),
      escapeCsv(year),
      escapeCsv(art.journal || 'WazzimaGiygg Acadêmico'),
      escapeCsv(art.type),
      escapeCsv(art.language),
      escapeCsv(art.doi || ''),
      escapeCsv(art.citedByCount ?? ''),
      escapeCsv(art.views || 0),
      escapeCsv(url),
      escapeCsv(citations.abnt),
    ].join(',');
  });

  return `\uFEFF${[header, ...rows].join('\n')}`;
}

const READING_HISTORY_KEY = 'academico_reading_history_v1';

export function getReadingHistory(): Article[] {
  try {
    const raw = localStorage.getItem(READING_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Article[]) : [];
  } catch {
    return [];
  }
}

export function pushReadingHistory(article: Article): Article[] {
  const existing = getReadingHistory().filter((item) => item.id !== article.id);
  const compact: Article = {
    ...article,
    content: '',
    formattedContent: '',
  };
  const next = [compact, ...existing].slice(0, 15);
  try {
    localStorage.setItem(READING_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function buildBulkFormattedBibliography(
  articles: Article[],
  style: 'abnt' | 'apa' | 'vancouver' | 'latex',
  origin: string,
): string {
  if (style === 'latex') {
    return buildBulkLatex(articles, origin);
  }
  return articles
    .map((art, index) => {
      const citations = buildCitations(art, origin);
      if (style === 'vancouver') {
        return `${index + 1}. ${citations.vancouver}`;
      }
      return citations[style];
    })
    .join('\n\n');
}

const IMPORTED_SCHOLAR_KEY = 'academico_scholar_imported_articles_v1';

export function getImportedScholarArticles(): Article[] {
  try {
    const raw = localStorage.getItem(IMPORTED_SCHOLAR_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...(item as Article),
      createdAt: item.createdAt ? new Date(item.createdAt) : new Date(),
      lastModified: item.lastModified ? new Date(item.lastModified) : new Date(),
      timestamp: item.timestamp ? new Date(item.timestamp) : new Date(),
      isExternal: false,
    }));
  } catch {
    return [];
  }
}

export interface LocalImportReport {
  articles: Article[];
  addedCount: number;
  skippedDuplicates: number;
}

export function upsertImportedScholarArticlesWithReport(
  newArticles: Article[],
  externalExistingArticles: Article[] = [],
): LocalImportReport {
  const existing = getImportedScholarArticles();
  const duplicateIndex = buildDuplicateIndex([...existing, ...externalExistingArticles]);
  const added: Article[] = [];
  let skippedDuplicates = 0;

  for (const art of newArticles) {
    const match = findDuplicateArticle(art, duplicateIndex);
    if (match.isDuplicate) {
      skippedDuplicates += 1;
      continue;
    }

    const cleanDoi = normalizeScholarDoi(art.doi);
    const normalized: Article = {
      ...art,
      doi: cleanDoi || undefined,
      isExternal: false,
      sourceRepo: art.sourceRepo || 'Google Acadêmico',
      createdAt: art.createdAt || new Date(),
      lastModified: art.lastModified || new Date(),
      timestamp: art.timestamp || new Date(),
    };
    registerArticleInIndex(duplicateIndex, normalized);
    added.push(normalized);
  }

  const merged = [...added, ...existing];
  if (added.length > 0) {
    try {
      localStorage.setItem(IMPORTED_SCHOLAR_KEY, JSON.stringify(merged));
    } catch {
      // Ignore storage quota errors
    }
  }

  return {
    articles: merged,
    addedCount: added.length,
    skippedDuplicates,
  };
}

export function upsertImportedScholarArticles(
  newArticles: Article[],
  externalExistingArticles: Article[] = [],
): Article[] {
  return upsertImportedScholarArticlesWithReport(newArticles, externalExistingArticles).articles;
}

export function removeImportedScholarArticle(articleId: string): Article[] {
  const next = getImportedScholarArticles().filter((a) => a.id !== articleId && a.uid !== articleId);
  try {
    localStorage.setItem(IMPORTED_SCHOLAR_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

