import type { Article, DataSourceMode, SearchField, SortOrder } from '../types/academico';
import { parseScholarQuery } from '../utils/scholarQuery';
import { generateUID, stripHtml } from '../utils/formatters';
import { deduplicateArticleBatch } from '../utils/duplicateChecker';
import { searchGlobalScholarWorks } from './scholarApiService';
import { reportClientRepoError } from './repoErrorLogService';
import {
  apiUrl,
  fetchWithTimeout,
  hasBackendProxy,
  isMissingBackendResponse,
} from './backendAvailability';
import {
  STATIC_FALLBACK_MODE_IDS,
  hasStaticDirectFallback,
  mapFallbackItemsToArticles,
  runStaticDirectFallback,
} from './staticDirectFallbacks';

const DIRECT_BROWSER_MODES = new Set<string>([
  'scholar',
  'scielo',
  'global',
  'epmc',
  'doaj',
  'crossref',
  'zenodo',
  'plos',
  'hal',
  'pubmed',
  'bdtd',
  'openaire',
  'eric',
  'datacite',
  'lareferencia',
  'biorxiv',
  'elife',
  'clinicaltrials',
  'pmc',
  'ncbibooks',
  'gbif',
  'chembl',
  'biostudies',
  'crossrefbooks',
  'inspirehep',
  'cinii',
]);

// Serialize direct Crossref requests slightly in static mode to avoid 429 CORS-less bursts.
let crossrefQueue: Promise<void> = Promise.resolve();
async function scheduleCrossrefFetch(url: string, timeoutMs = 10_000): Promise<Response> {
  const prev = crossrefQueue;
  let release!: () => void;
  crossrefQueue = new Promise<void>((r) => {
    release = r;
  });
  await prev;
  try {
    return await fetchWithTimeout(url, {}, timeoutMs);
  } finally {
    setTimeout(release, 250);
  }
}

async function fetchCrossrefPayload<T>(
  url: URL,
  doiPath?: string,
): Promise<{ data: T | null; ok: boolean; status: number }> {
  if (await hasBackendProxy()) {
    const params: Record<string, string> = {};
    url.searchParams.forEach((value, key) => {
      if (key !== 'mailto') params[key] = value;
    });
    try {
      const resp = await fetchWithTimeout(
        apiUrl('/api/proxy/crossref_works'),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(doiPath ? { doi: doiPath } : { params }),
        },
        12_000,
      );
      if (isMissingBackendResponse(resp) || !resp.ok) {
        return { data: null, ok: false, status: resp.status };
      }
      const data = (await resp.json()) as T;
      return { data, ok: true, status: resp.status };
    } catch {
      return { data: null, ok: false, status: 0 };
    }
  }
  try {
    const resp = await scheduleCrossrefFetch(url.toString(), 10_000);
    if (!resp.ok) return { data: null, ok: false, status: resp.status };
    const data = (await resp.json()) as T;
    return { data, ok: true, status: resp.status };
  } catch {
    return { data: null, ok: false, status: 0 };
  }
}

async function postProxyJson(
  endpoint: string,
  payload: Record<string, unknown>,
  label: string,
): Promise<Response | null> {
  if (!(await hasBackendProxy())) return null;
  const resp = await fetchWithTimeout(
    apiUrl(endpoint),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    20_000,
  );
  if (isMissingBackendResponse(resp)) return null;
  if (!resp.ok) throw new Error(`${label} error (${resp.status})`);
  return resp;
}

export interface RepoSearchParams {
  queryText: string;
  scope?: SearchField;
  exactAuthor?: boolean;
  languageFilter?: string;
  yearStart?: string;
  yearEnd?: string;
  openAccessOnly?: boolean;
  sortBy?: SortOrder;
  page?: number;
  perPage?: number;
}

export interface RepoSearchResult {
  items: Article[];
  totalCount: number;
  externalPortalUrl?: string;
  usedFederatedFallback?: boolean;
}

export interface ScholarReferenceItem {
  title: string;
  doi?: string;
  author?: string;
  year?: string;
  journal?: string;
}

function buildEffectiveQuery(queryText: string, scope: SearchField = 'all'): string {
  const parsed = parseScholarQuery(queryText);
  const terms = [
    ...parsed.exactPhrases,
    ...parsed.mustTerms,
    ...parsed.anyTerms,
    ...parsed.titleTerms,
    ...parsed.authorTerms,
  ];
  const base = terms.join(' ').trim() || queryText.trim();
  if (!base) return 'science open access';
  if (scope === 'author' && !parsed.authorTerms.length) return base;
  return base;
}

/**
 * Search Europe PMC (PubMed, PubMed Central, bioRxiv, medRxiv)
 * Real CORS-enabled open REST API.
 */
export async function searchEuropePmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  const {
    queryText,
    scope = 'all',
    yearStart = '',
    yearEnd = '',
    openAccessOnly = false,
    sortBy = 'relevance',
    page = 1,
    perPage = 10,
  } = params;

  const baseQ = buildEffectiveQuery(queryText, scope);
  const clauses: string[] = [];

  if (scope === 'title') {
    clauses.push(`TITLE:"${baseQ}"`);
  } else if (scope === 'author') {
    clauses.push(`AUTH:"${baseQ}"`);
  } else if (scope === 'abstract') {
    clauses.push(`ABSTRACT:"${baseQ}"`);
  } else {
    clauses.push(baseQ);
  }

  if (yearStart || yearEnd) {
    const start = yearStart || '1900';
    const end = yearEnd || String(new Date().getFullYear());
    clauses.push(`PUB_YEAR:[${start} TO ${end}]`);
  }

  if (openAccessOnly) {
    clauses.push('OPEN_ACCESS:y');
  }

  const finalQuery = clauses.join(' AND ');
  const sortParam =
    sortBy === 'citations'
      ? 'CITED desc'
      : sortBy === 'recent'
        ? 'P_PDATE_D desc'
        : sortBy === 'oldest'
          ? 'P_PDATE_D asc'
          : '';

  const url = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
  url.searchParams.set('query', finalQuery);
  url.searchParams.set('format', 'json');
  url.searchParams.set('resultType', 'core');
  url.searchParams.set('pageSize', String(perPage));
  url.searchParams.set('page', String(page));
  if (sortParam) url.searchParams.set('sort', sortParam);

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Europe PMC API error (${res.status})`);

  const data = (await res.json()) as {
    hitCount?: number;
    resultList?: {
      result?: Array<{
        id?: string;
        source?: string;
        pmid?: string;
        pmcid?: string;
        doi?: string;
        title?: string;
        authorString?: string;
        journalTitle?: string;
        pubYear?: string;
        firstPublicationDate?: string;
        journalVolume?: string;
        issue?: string;
        pageInfo?: string;
        abstractText?: string;
        citedByCount?: number;
        isOpenAccess?: string;
        language?: string;
        fullTextUrlList?: {
          fullTextUrl?: Array<{
            url?: string;
            documentStyle?: string;
            availabilityCode?: string;
          }>;
        };
        meshHeadingList?: {
          meshHeading?: Array<{ descriptorName?: string }>;
        };
      }>;
    };
  };

  const results = data.resultList?.result || [];
  const items: Article[] = results.map((r) => {
    const yearNum = r.pubYear ? parseInt(r.pubYear, 10) : new Date().getFullYear();
    const pubDate = r.firstPublicationDate
      ? new Date(r.firstPublicationDate)
      : new Date(`${yearNum}-01-01`);
    const authors = r.authorString
      ? r.authorString
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean)
      : [];
    const cleanAbstract = r.abstractText ? stripHtml(r.abstractText) : '';
    const fullUrls = r.fullTextUrlList?.fullTextUrl || [];
    const pdfEntry = fullUrls.find((u) => u.documentStyle?.toLowerCase() === 'pdf');
    const htmlEntry = fullUrls.find((u) => u.availabilityCode === 'OA') || fullUrls[0];
    const cleanDoi = r.doi ? r.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : undefined;

    const landing =
      htmlEntry?.url ||
      (cleanDoi ? `https://doi.org/${cleanDoi}` : undefined) ||
      (r.id ? `https://europepmc.org/article/${r.source || 'MED'}/${r.id}` : undefined);

    const meshKeywords = (r.meshHeadingList?.meshHeading || [])
      .map((m) => m.descriptorName || '')
      .filter(Boolean)
      .slice(0, 6);

    const lang =
      r.language === 'por' ? 'pt-BR' : r.language === 'spa' ? 'es-ES' : 'en-US';

    return {
      id: `epmc:${r.source || 'MED'}-${r.id || Math.random().toString(36).slice(2)}`,
      uid: `epmc:${r.source || 'MED'}-${r.id}`,
      title: stripHtml(r.title || 'Sem título'),
      description: cleanAbstract,
      content: cleanAbstract ? `<p>${cleanAbstract}</p>` : '',
      formattedContent: cleanAbstract ? `<p>${cleanAbstract}</p>` : '',
      originalUrl: landing,
      oaPdfUrl: pdfEntry?.url || (r.pmcid ? `https://europepmc.org/articles/${r.pmcid}?pdf=render` : undefined),
      authors,
      students: [],
      type: 'cientifico',
      language: lang,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: meshKeywords,
      doi: cleanDoi,
      pmid: r.pmid,
      journal: r.journalTitle || 'Europe PMC',
      volume: r.journalVolume || undefined,
      issue: r.issue || undefined,
      pages: r.pageInfo || undefined,
      citedByCount: typeof r.citedByCount === 'number' ? r.citedByCount : 0,
      isExternal: true,
      sourceRepo: 'Europe PMC / PubMed',
    };
  });

  return {
    items,
    totalCount: data.hitCount || items.length,
  };
}

/**
 * Search DOAJ (Directory of Open Access Journals - SciELO, Redalyc, Open Peer-Reviewed Journals)
 */
export async function searchDoajArticles(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  const queryPrefix =
    scope === 'title' ? `bibjson.title:"${q}"` : scope === 'author' ? `bibjson.author.name:"${q}"` : q;

  const url = `https://doaj.org/api/search/articles/${encodeURIComponent(queryPrefix)}?page=${page}&pageSize=${perPage}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`DOAJ API error (${res.status})`);

  const data = (await res.json()) as {
    total?: number;
    results?: Array<{
      id: string;
      bibjson?: {
        title?: string;
        abstract?: string;
        year?: string;
        author?: Array<{ name?: string }>;
        journal?: {
          title?: string;
          volume?: string;
          number?: string;
          language?: string[];
          license?: Array<{ type?: string }>;
        };
        identifier?: Array<{ type?: string; id?: string }>;
        link?: Array<{ url?: string; type?: string; content_type?: string }>;
        keywords?: string[];
        start_page?: string;
        end_page?: string;
      };
    }>;
  };

  const items: Article[] = (data.results || []).map((r) => {
    const b = r.bibjson || {};
    const year = b.year ? parseInt(b.year, 10) : new Date().getFullYear();
    const pubDate = new Date(`${Number.isNaN(year) ? new Date().getFullYear() : year}-01-01`);
    const doiObj = (b.identifier || []).find((i) => i.type?.toLowerCase() === 'doi');
    const cleanDoi = doiObj?.id?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
    const fullLink = (b.link || []).find((l) => l.type === 'fulltext') || (b.link || [])[0];
    const pdfLink = (b.link || []).find(
      (l) => l.content_type?.toLowerCase().includes('pdf') || l.url?.toLowerCase().endsWith('.pdf'),
    );
    const langs = b.journal?.language || [];
    const langCode = langs.some((l) => l.toUpperCase() === 'PT')
      ? 'pt-BR'
      : langs.some((l) => l.toUpperCase() === 'ES')
        ? 'es-ES'
        : 'en-US';
    const pages =
      b.start_page && b.end_page
        ? `${b.start_page}-${b.end_page}`
        : b.start_page || undefined;
    const desc = b.abstract ? stripHtml(b.abstract) : '';

    return {
      id: `doaj:${r.id}`,
      uid: `doaj:${r.id}`,
      title: stripHtml(b.title || 'Sem título'),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: fullLink?.url || (cleanDoi ? `https://doi.org/${cleanDoi}` : undefined),
      oaPdfUrl: pdfLink?.url || fullLink?.url,
      authors: (b.author || []).map((a) => a.name?.trim() || '').filter(Boolean),
      students: [],
      type: 'cientifico',
      language: langCode,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: (b.keywords || []).slice(0, 6),
      doi: cleanDoi,
      journal: b.journal?.title || 'DOAJ Open Access',
      volume: b.journal?.volume,
      issue: b.journal?.number,
      pages,
      license: b.journal?.license?.[0]?.type,
      isExternal: true,
      sourceRepo: 'DOAJ Open Access',
    };
  });

  return {
    items,
    totalCount: data.total || items.length,
  };
}

/**
 * Search Crossref Official DOI Registry
 */
export async function searchCrossrefWorks(params: RepoSearchParams): Promise<RepoSearchResult> {
  const {
    queryText,
    scope = 'all',
    yearStart = '',
    yearEnd = '',
    sortBy = 'relevance',
    page = 1,
    perPage = 10,
  } = params;

  const q = buildEffectiveQuery(queryText, scope);
  const offset = Math.max(0, (page - 1) * perPage);

  const url = new URL('https://api.crossref.org/works');
  url.searchParams.set('rows', String(perPage));
  url.searchParams.set('offset', String(offset));
  url.searchParams.set('mailto', 'academico@wazzimagiygg.org');

  if (scope === 'title') {
    url.searchParams.set('query.title', q);
  } else if (scope === 'author') {
    url.searchParams.set('query.author', q);
  } else {
    url.searchParams.set('query', q);
  }

  const filters: string[] = [];
  if (yearStart) filters.push(`from-pub-date:${yearStart}-01-01`);
  if (yearEnd) filters.push(`until-pub-date:${yearEnd}-12-31`);
  if (filters.length > 0) {
    url.searchParams.set('filter', filters.join(','));
  }

  if (sortBy === 'citations') {
    url.searchParams.set('sort', 'is-referenced-by-count');
    url.searchParams.set('order', 'desc');
  } else if (sortBy === 'recent') {
    url.searchParams.set('sort', 'published');
    url.searchParams.set('order', 'desc');
  } else if (sortBy === 'oldest') {
    url.searchParams.set('sort', 'published');
    url.searchParams.set('order', 'asc');
  }

  const { data, ok } = await fetchCrossrefPayload<{
    message?: {
      'total-results'?: number;
      items?: Array<{
        DOI: string;
        title?: string[];
        abstract?: string;
        author?: Array<{ given?: string; family?: string }>;
        'container-title'?: string[];
        volume?: string;
        issue?: string;
        page?: string;
        URL?: string;
        language?: string;
        'is-referenced-by-count'?: number;
        'references-count'?: number;
        published?: { 'date-parts'?: number[][] };
        link?: Array<{ URL?: string; 'content-type'?: string }>;
        subject?: string[];
      }>;
    };
  }>(url);
  if (!ok || !data) {
    return { items: [], totalCount: 0 };
  }

  const rawItems = data.message?.items || [];
  const items: Article[] = rawItems.map((c) => {
    const parts = c.published?.['date-parts']?.[0] || [];
    const yr = parts[0] || new Date().getFullYear();
    const mo = parts[1] ? String(parts[1]).padStart(2, '0') : '01';
    const dy = parts[2] ? String(parts[2]).padStart(2, '0') : '01';
    const pubDate = new Date(`${yr}-${mo}-${dy}`);

    const authors = (c.author || [])
      .map((a) => [a.given, a.family].filter(Boolean).join(' ').trim())
      .filter(Boolean);

    const desc = c.abstract ? stripHtml(c.abstract) : '';
    const pdfLink = (c.link || []).find((l) => l['content-type']?.includes('pdf'));
    const lang =
      c.language === 'pt' ? 'pt-BR' : c.language === 'es' ? 'es-ES' : 'en-US';

    return {
      id: `crossref:${c.DOI}`,
      uid: `crossref:${c.DOI}`,
      title: stripHtml(c.title?.[0] || c.DOI),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: c.URL || `https://doi.org/${c.DOI}`,
      oaPdfUrl: pdfLink?.URL,
      authors,
      students: [],
      type: 'cientifico',
      language: lang,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: (c.subject || []).slice(0, 6),
      doi: c.DOI,
      journal: c['container-title']?.[0] || 'Crossref DOI',
      volume: c.volume,
      issue: c.issue,
      pages: c.page,
      citedByCount: c['is-referenced-by-count'] || 0,
      referencedWorksCount: c['references-count'],
      isExternal: true,
      sourceRepo: 'Crossref DOI',
    };
  });

  if (!ok || !data) {
    return { items: [], totalCount: 0 };
  }
  return {
    items,
    totalCount: data.message?.['total-results'] || items.length,
  };
}

/**
 * Fetch authentic bibliography reference list for any DOI via Crossref Works endpoint
 */
export async function fetchReferencesByDoi(doi: string): Promise<ScholarReferenceItem[]> {
  const clean = doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim();
  if (!clean) return [];

  const url = new URL(`https://api.crossref.org/works/${encodeURIComponent(clean)}`);
  const { data, ok } = await fetchCrossrefPayload<{
    message?: {
      reference?: Array<{
        'article-title'?: string;
        unstructured?: string;
        DOI?: string;
        author?: string;
        year?: string;
        'journal-title'?: string;
      }>;
    };
  }>(url, clean);
  if (!ok || !data) return [];

  return (data.message?.reference || [])
    .map((ref) => ({
      title: ref['article-title'] || ref.unstructured || ref.DOI || 'Referência bibliográfica',
      doi: ref.DOI,
      author: ref.author,
      year: ref.year,
      journal: ref['journal-title'],
    }))
    .slice(0, 30);
}

/**
 * Direct SciELO Search Portal URL (wrapped later with formatExternalUrl)
 */
export function buildScieloExternalSearchUrl(
  queryText: string,
  languageFilter = 'pt-BR',
): string {
  const url = new URL('https://search.scielo.org/');
  const clean = queryText.trim();
  if (clean) url.searchParams.set('q', clean);
  url.searchParams.set(
    'lang',
    languageFilter === 'en-US' ? 'en' : languageFilter === 'es-ES' ? 'es' : 'pt',
  );
  return url.toString();
}

/**
 * Direct Google Scholar Search Portal URL (wrapped later with formatExternalUrl)
 */
export function buildGoogleScholarExternalSearchUrl(
  queryText: string,
  scope: SearchField = 'all',
  yearStart = '',
  yearEnd = '',
  languageFilter = 'pt-BR',
): string {
  const url = new URL('https://scholar.google.com/scholar');
  let q = queryText.trim() || 'ciência pesquisa acadêmica';
  if (scope === 'title' && !/intitle:/i.test(q)) {
    q = `intitle:${q}`;
  } else if (scope === 'author' && !/author:/i.test(q)) {
    q = `author:"${q.replace(/"/g, '')}"`;
  }
  url.searchParams.set('q', q);
  url.searchParams.set(
    'hl',
    languageFilter === 'en-US' ? 'en' : languageFilter === 'es-ES' ? 'es' : 'pt-BR',
  );
  if (yearStart) url.searchParams.set('as_ylo', yearStart);
  if (yearEnd) url.searchParams.set('as_yhi', yearEnd);
  return url.toString();
}

/**
 * Search SciELO Scientific Electronic Library Online (~595,000+ indexed works across Brasil, Chile, España, Livros)
 * Uses Crossref's official SciELO publisher members (530 FapUNIFESP/SciELO, 2516 ANID Chile, 2868 SciELO España)
 */
export async function searchScieloArticles(params: RepoSearchParams): Promise<RepoSearchResult> {
  const {
    queryText,
    scope = 'all',
    languageFilter = 'all',
    yearStart = '',
    yearEnd = '',
    sortBy = 'relevance',
    page = 1,
    perPage = 10,
  } = params;

  const trimmed = queryText.trim();
  const q = trimmed ? buildEffectiveQuery(trimmed, scope) : '';
  const offset = Math.max(0, (page - 1) * perPage);

  const url = new URL('https://api.crossref.org/works');
  url.searchParams.set('rows', String(perPage));
  url.searchParams.set('offset', String(offset));
  url.searchParams.set('mailto', 'academico@wazzimagiygg.org');

  if (q) {
    if (scope === 'title') {
      url.searchParams.set('query.title', q);
    } else if (scope === 'author') {
      url.searchParams.set('query.author', q);
    } else {
      url.searchParams.set('query', q);
    }
  }

  // Official SciELO Crossref Members: 530 (Brasil/Livros), 2516 (Chile), 2868 (España)
  const filters: string[] = ['member:530', 'member:2516', 'member:2868'];
  if (yearStart) filters.push(`from-pub-date:${yearStart}-01-01`);
  if (yearEnd) filters.push(`until-pub-date:${yearEnd}-12-31`);
  url.searchParams.set('filter', filters.join(','));

  if (sortBy === 'citations' || (!q && sortBy === 'relevance')) {
    url.searchParams.set('sort', 'is-referenced-by-count');
    url.searchParams.set('order', 'desc');
  } else if (sortBy === 'recent') {
    url.searchParams.set('sort', 'published');
    url.searchParams.set('order', 'desc');
  } else if (sortBy === 'oldest') {
    url.searchParams.set('sort', 'published');
    url.searchParams.set('order', 'asc');
  }

  const { data, ok } = await fetchCrossrefPayload<{
    message?: {
      'total-results'?: number;
      items?: Array<{
        DOI: string;
        title?: string[];
        abstract?: string;
        author?: Array<{ given?: string; family?: string }>;
        'container-title'?: string[];
        volume?: string;
        issue?: string;
        page?: string;
        URL?: string;
        language?: string;
        'is-referenced-by-count'?: number;
        'references-count'?: number;
        published?: { 'date-parts'?: number[][] };
        resource?: { primary?: { URL?: string } };
        link?: Array<{ URL?: string; 'content-type'?: string }>;
        subject?: string[];
      }>;
    };
  }>(url);
  if (!ok || !data) {
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: buildScieloExternalSearchUrl(
        trimmed,
        languageFilter === 'all' ? 'pt-BR' : languageFilter,
      ),
    };
  }

  const rawItems = data.message?.items || [];
  const items: Article[] = rawItems.map((c) => {
    const parts = c.published?.['date-parts']?.[0] || [];
    const yr = parts[0] || new Date().getFullYear();
    const mo = parts[1] ? String(parts[1]).padStart(2, '0') : '01';
    const dy = parts[2] ? String(parts[2]).padStart(2, '0') : '01';
    const pubDate = new Date(`${yr}-${mo}-${dy}`);

    const authors = (c.author || [])
      .map((a) => [a.given, a.family].filter(Boolean).join(' ').trim())
      .filter(Boolean);

    const desc = c.abstract
      ? stripHtml(c.abstract)
          .replace(/^(?:RESUMO|ABSTRACT|RESUMEN)\s*[:.-]?\s*/i, '')
          .trim()
      : '';

    const primaryResourceUrl = c.resource?.primary?.URL;
    const pdfLink = (c.link || []).find(
      (l) =>
        l['content-type']?.toLowerCase().includes('pdf') ||
        l.URL?.toLowerCase().includes('.pdf'),
    );

    const isSpanishPrefix =
      c.DOI.startsWith('10.4067/') ||
      c.DOI.startsWith('10.4321/') ||
      (primaryResourceUrl || '').includes('scielo.cl') ||
      (primaryResourceUrl || '').includes('scielo.isciii.es');

    const inferredLang =
      c.language === 'en'
        ? 'en-US'
        : c.language === 'es' || isSpanishPrefix
          ? 'es-ES'
          : 'pt-BR';

    const title = stripHtml(c.title?.[0] || c.DOI);
    const journal = stripHtml(c['container-title']?.[0] || 'SciELO');

    return {
      id: `scielo:${c.DOI}`,
      uid: `scielo:${c.DOI}`,
      title,
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: primaryResourceUrl || c.URL || `https://doi.org/${c.DOI}`,
      oaPdfUrl: pdfLink?.URL,
      authors,
      students: [],
      type: c.DOI.startsWith('10.7476/') ? 'monografia' : 'cientifico',
      language: inferredLang,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: (c.subject || []).slice(0, 6),
      doi: c.DOI,
      journal,
      volume: c.volume,
      issue: c.issue,
      pages: c.page,
      citedByCount: c['is-referenced-by-count'] || 0,
      referencedWorksCount: c['references-count'],
      isExternal: true,
      sourceRepo: 'SciELO',
    };
  });

  return {
    items,
    totalCount: data.message?.['total-results'] || items.length,
    externalPortalUrl: buildScieloExternalSearchUrl(
      trimmed,
      languageFilter === 'all' ? 'pt-BR' : languageFilter,
    ),
  };
}

/**
 * Integrated Google Scholar Search:
 * Attempts direct Google Scholar query via server endpoint (/api/scholar/search)
 * and transparently falls back to federated Scholar-indexed repositories when rate-limited/CAPTCHA.
 */
export async function searchGoogleScholarIntegrated(
  params: RepoSearchParams,
): Promise<RepoSearchResult> {
  const {
    queryText,
    scope = 'all',
    languageFilter = 'all',
    yearStart = '',
    yearEnd = '',
    openAccessOnly = false,
    sortBy = 'relevance',
    page = 1,
    perPage = 10,
  } = params;

  const trimmed = queryText.trim();
  const effectiveQuery = trimmed || 'pesquisa científica metodologia';
  const scholarPortalUrl = buildGoogleScholarExternalSearchUrl(
    effectiveQuery,
    scope,
    yearStart,
    yearEnd,
    languageFilter === 'all' ? 'pt-BR' : languageFilter,
  );

  // 1. Try direct server-side Google Scholar fetch when backend is available
  if (await hasBackendProxy()) try {
    const resp = await fetchWithTimeout(
      apiUrl('/api/scholar/search'),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          queryText: effectiveQuery,
          scope,
          languageFilter,
          yearStart,
          yearEnd,
          sortBy: sortBy === 'recent' ? 'recent' : 'relevance',
          page,
        }),
      },
      12_000,
    );

    if (!isMissingBackendResponse(resp) && resp.ok) {
      const payload = (await resp.json()) as {
        blockedByCaptcha?: boolean;
        scholarSearchUrl?: string;
        items?: Array<{
          title: string;
          description: string;
          authors: string[];
          journal?: string;
          doi?: string;
          pdfUrl?: string;
          originalUrl: string;
          year?: string;
          citedByCount?: number;
        }>;
      };

      if (!payload.blockedByCaptcha && payload.items && payload.items.length > 0) {
        const directItems: Article[] = payload.items.map((item) => {
          const yr = item.year && /^\d{4}$/.test(item.year) ? item.year : String(new Date().getFullYear());
          const pubDate = new Date(`${yr}-01-01`);
          const uid = generateUID(item.title);
          return {
            id: `gs-live-${uid}`,
            uid: `gs-live-${uid}`,
            title: item.title,
            description: item.description || '',
            content: item.description ? `<p>${item.description}</p>` : '',
            formattedContent: item.description ? `<p>${item.description}</p>` : '',
            originalUrl: item.originalUrl,
            oaPdfUrl: item.pdfUrl,
            authors: item.authors || [],
            students: [],
            type: 'cientifico',
            language: languageFilter === 'all' ? 'pt-BR' : languageFilter,
            status: 'published',
            views: 0,
            shares: 0,
            citation: '',
            createdAt: pubDate,
            lastModified: pubDate,
            timestamp: pubDate,
            sources: [],
            doi: item.doi,
            journal: item.journal || 'Google Acadêmico',
            citedByCount: item.citedByCount,
            isExternal: true,
            sourceRepo: 'Google Acadêmico',
          };
        });

        return {
          items: directItems,
          totalCount: directItems.length * 10,
          externalPortalUrl: payload.scholarSearchUrl || scholarPortalUrl,
          usedFederatedFallback: false,
        };
      }
    }
  } catch {
    // Proceed to federated Scholar partners seamlessly
  }

  // 2. Federated Google Scholar index query (OpenAlex + SciELO + Crossref + Europe PMC + DOAJ)
  const settled = await Promise.allSettled([
    searchGlobalScholarWorks({
      queryText: effectiveQuery,
      scope,
      languageFilter,
      yearStart,
      yearEnd,
      openAccessOnly,
      sortBy,
      page,
      perPage: Math.max(4, Math.ceil(perPage / 2)),
    }),
    searchScieloArticles({
      queryText: effectiveQuery,
      scope,
      languageFilter,
      yearStart,
      yearEnd,
      sortBy,
      page,
      perPage: 4,
    }),
    searchCrossrefWorks({
      queryText: effectiveQuery,
      scope,
      yearStart,
      yearEnd,
      sortBy,
      page,
      perPage: 4,
    }),
    searchEuropePmc({
      queryText: effectiveQuery,
      scope,
      yearStart,
      yearEnd,
      openAccessOnly,
      sortBy,
      page,
      perPage: 4,
    }),
    searchDoajArticles({
      queryText: effectiveQuery,
      scope,
      page,
      perPage: 3,
    }),
  ]);

  const rawMerged: Article[] = [];
  let total = 0;

  for (const outcome of settled) {
    if (outcome.status === 'fulfilled') {
      total += outcome.value.totalCount || 0;
      for (const item of outcome.value.items) {
        rawMerged.push({
          ...item,
          sourceRepo: `Google Acadêmico · ${item.sourceRepo || 'Indexado'}`,
        });
      }
    }
  }

  const { uniqueItems } = deduplicateArticleBatch(rawMerged);

  return {
    items: uniqueItems.slice(0, Math.max(perPage, 12)),
    totalCount: total || uniqueItems.length,
    externalPortalUrl: scholarPortalUrl,
    usedFederatedFallback: true,
  };
}

/**
 * Search arXiv Pre-prints (Physics, CS, AI, Math, Quantitative Biology) via server XML proxy
 */
export async function searchArxivPapers(params: RepoSearchParams): Promise<RepoSearchResult> {
  const {
    queryText,
    scope = 'all',
    sortBy = 'relevance',
    page = 1,
    perPage = 10,
  } = params;

  const q = buildEffectiveQuery(queryText, scope);
  const resp = await postProxyJson(
    '/api/repos/arxiv',
    {
      queryText: q,
      scope,
      sortBy: sortBy === 'recent' ? 'recent' : 'relevance',
      page,
      perPage,
    },
    'arXiv',
  );
  if (!resp) {
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: `https://arxiv.org/search/?query=${encodeURIComponent(q)}&searchtype=all`,
    };
  }

  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      pdfUrl?: string;
      doi?: string;
      category?: string;
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const pubDate = entry.published ? new Date(entry.published) : new Date();
    const cleanDoi = entry.doi ? entry.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : undefined;
    return {
      id: `arxiv:${entry.id}`,
      uid: `arxiv:${entry.id}`,
      title: entry.title,
      description: entry.summary,
      content: entry.summary ? `<p>${entry.summary}</p>` : '',
      formattedContent: entry.summary ? `<p>${entry.summary}</p>` : '',
      originalUrl: entry.landingUrl,
      oaPdfUrl: entry.pdfUrl,
      authors: entry.authors,
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: entry.category ? [entry.category] : undefined,
      doi: cleanDoi,
      journal: entry.category ? `arXiv (${entry.category})` : 'arXiv Pre-print',
      isExternal: true,
      sourceRepo: 'arXiv Pre-prints',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://arxiv.org/search/?query=${encodeURIComponent(q)}&searchtype=all`,
  };
}

/**
 * Search Zenodo / CERN OpenAIRE Open Science Repository
 */
export async function searchZenodoRecords(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', sortBy = 'relevance', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const url = new URL('https://zenodo.org/api/records');
  url.searchParams.set('q', q);
  url.searchParams.set('type', 'publication');
  url.searchParams.set('page', String(page));
  url.searchParams.set('size', String(perPage));
  url.searchParams.set('sort', sortBy === 'recent' ? 'mostrecent' : 'bestmatch');

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Zenodo API error (${res.status})`);

  const data = (await res.json()) as {
    hits?: {
      total?: number;
      hits?: Array<{
        id: number;
        doi?: string;
        links?: { self_html?: string; html?: string };
        files?: Array<{ links?: { self?: string }; key?: string }>;
        metadata?: {
          title?: string;
          description?: string;
          publication_date?: string;
          creators?: Array<{ name?: string }>;
          journal?: { title?: string; volume?: string; issue?: string; pages?: string };
          keywords?: string[];
          language?: string;
          license?: { id?: string };
        };
      }>;
    };
  };

  const hits = data.hits?.hits || [];
  const items: Article[] = hits.map((h) => {
    const m = h.metadata || {};
    const pubDate = m.publication_date ? new Date(m.publication_date) : new Date();
    const desc = m.description ? stripHtml(m.description) : '';
    const pdfFile = (h.files || []).find((f) => f.key?.toLowerCase().endsWith('.pdf'));
    const cleanDoi = h.doi ? h.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : undefined;
    const lang =
      m.language === 'por' || m.language === 'pt'
        ? 'pt-BR'
        : m.language === 'spa' || m.language === 'es'
          ? 'es-ES'
          : 'en-US';

    return {
      id: `zenodo:${h.id}`,
      uid: `zenodo:${h.id}`,
      title: stripHtml(m.title || `Zenodo #${h.id}`),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: h.links?.self_html || h.links?.html || `https://zenodo.org/records/${h.id}`,
      oaPdfUrl: pdfFile?.links?.self,
      authors: (m.creators || []).map((c) => c.name?.trim() || '').filter(Boolean),
      students: [],
      type: 'cientifico',
      language: lang,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: (m.keywords || []).slice(0, 6),
      doi: cleanDoi,
      journal: m.journal?.title || 'Zenodo / CERN OpenAIRE',
      volume: m.journal?.volume,
      issue: m.journal?.issue,
      pages: m.journal?.pages,
      license: m.license?.id,
      isExternal: true,
      sourceRepo: 'Zenodo / CERN',
    };
  });

  return {
    items,
    totalCount: data.hits?.total || items.length,
    externalPortalUrl: `https://zenodo.org/search?q=${encodeURIComponent(q)}`,
  };
}

/**
 * Search PLOS (Public Library of Science: PLOS ONE, Biology, Medicine, Computational Biology)
 */
export async function searchPlosArticles(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', sortBy = 'relevance', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const start = Math.max(0, (page - 1) * perPage);

  const solrQ =
    scope === 'title'
      ? `title:${JSON.stringify(q)}`
      : scope === 'author'
        ? `author:${JSON.stringify(q)}`
        : scope === 'abstract'
          ? `abstract:${JSON.stringify(q)}`
          : `everything:${JSON.stringify(q)}`;

  const url = new URL('https://api.plos.org/search');
  url.searchParams.set('q', solrQ);
  url.searchParams.set('wt', 'json');
  url.searchParams.set('rows', String(perPage));
  url.searchParams.set('start', String(start));
  url.searchParams.set(
    'fl',
    'id,title_display,author_display,journal,publication_date,abstract,article_type,counter_total_all',
  );
  if (sortBy === 'recent') {
    url.searchParams.set('sort', 'publication_date desc');
  } else if (sortBy === 'oldest') {
    url.searchParams.set('sort', 'publication_date asc');
  }

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`PLOS API error (${res.status})`);

  const data = (await res.json()) as {
    response?: {
      numFound?: number;
      docs?: Array<{
        id: string;
        title_display?: string;
        author_display?: string[];
        journal?: string;
        publication_date?: string;
        abstract?: string[];
        article_type?: string;
        counter_total_all?: number;
      }>;
    };
  };

  const docs = data.response?.docs || [];
  const items: Article[] = docs.map((d) => {
    const pubDate = d.publication_date ? new Date(d.publication_date) : new Date();
    const abstractText = d.abstract?.[0] ? stripHtml(d.abstract[0]) : '';
    const doi = d.id.startsWith('10.') ? d.id : undefined;

    return {
      id: `plos:${d.id}`,
      uid: `plos:${d.id}`,
      title: stripHtml(d.title_display || d.id),
      description: abstractText,
      content: abstractText ? `<p>${abstractText}</p>` : '',
      formattedContent: abstractText ? `<p>${abstractText}</p>` : '',
      originalUrl: doi ? `https://doi.org/${doi}` : `https://journals.plos.org/plosone/article?id=${encodeURIComponent(d.id)}`,
      oaPdfUrl: doi ? `https://journals.plos.org/plosone/article/file?id=${encodeURIComponent(doi)}&type=printable` : undefined,
      authors: d.author_display || [],
      students: [],
      type: d.article_type?.toLowerCase().includes('review') ? 'revisao' : 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      doi,
      journal: d.journal || 'PLOS Open Science',
      isExternal: true,
      sourceRepo: 'PLOS Open Science',
    };
  });

  return {
    items,
    totalCount: data.response?.numFound || items.length,
    externalPortalUrl: `https://journals.plos.org/plosone/search?q=${encodeURIComponent(q)}`,
  };
}

/**
 * Search HAL Science Ouverte (Open Archive for peer-reviewed papers, theses, and preprints)
 */
export async function searchHalArchives(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', sortBy = 'relevance', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const start = Math.max(0, (page - 1) * perPage);

  const halQ =
    scope === 'title'
      ? `title_t:(${q})`
      : scope === 'author'
        ? `authFullName_t:(${q})`
        : q;

  const url = new URL('https://api.archives-ouvertes.fr/search/');
  url.searchParams.set('q', halQ);
  url.searchParams.set('wt', 'json');
  url.searchParams.set('rows', String(perPage));
  url.searchParams.set('start', String(start));
  url.searchParams.set(
    'fl',
    'docid,title_s,authFullName_s,abstract_s,journalTitle_s,doiId_s,uri_s,publicationDateY_i,fileMain_s,language_s,docType_s',
  );
  if (sortBy === 'recent') {
    url.searchParams.set('sort', 'publicationDate_tdate desc');
  } else if (sortBy === 'oldest') {
    url.searchParams.set('sort', 'publicationDate_tdate asc');
  }

  let data: {
    response?: {
      numFound?: number;
      docs?: Array<{
        docid: string | number;
        title_s?: string[];
        authFullName_s?: string[];
        abstract_s?: string[];
        journalTitle_s?: string;
        doiId_s?: string;
        uri_s?: string;
        publicationDateY_i?: number;
        fileMain_s?: string;
        language_s?: string[];
        docType_s?: string;
      }>;
    };
  };
  try {
    const res = await fetchWithTimeout(url.toString(), {}, 8_000);
    if (!res.ok) {
      return {
        items: [],
        totalCount: 0,
        externalPortalUrl: `https://hal.science/search/index?q=${encodeURIComponent(q)}`,
      };
    }
    data = (await res.json()) as typeof data;
  } catch {
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: `https://hal.science/search/index?q=${encodeURIComponent(q)}`,
    };
  }

  const docs = data.response?.docs || [];
  const items: Article[] = docs.map((d) => {
    const yr = d.publicationDateY_i || new Date().getFullYear();
    const pubDate = new Date(`${yr}-01-01`);
    const desc = d.abstract_s?.[0] ? stripHtml(d.abstract_s[0]) : '';
    const langRaw = d.language_s?.[0] || 'en';
    const lang = langRaw === 'pt' ? 'pt-BR' : langRaw === 'es' ? 'es-ES' : 'en-US';
    const mappedType =
      d.docType_s === 'THESE' ? 'tese' : d.docType_s === 'HDR' ? 'monografia' : 'cientifico';

    return {
      id: `hal:${d.docid}`,
      uid: `hal:${d.docid}`,
      title: stripHtml(d.title_s?.[0] || `HAL #${d.docid}`),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: d.uri_s || `https://hal.science/hal-${d.docid}`,
      oaPdfUrl: d.fileMain_s || undefined,
      authors: d.authFullName_s || [],
      students: [],
      type: mappedType,
      language: lang,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      doi: d.doiId_s || undefined,
      journal: d.journalTitle_s || 'HAL Science Ouverte',
      isExternal: true,
      sourceRepo: 'HAL Science Ouverte',
    };
  });

  return {
    items,
    totalCount: data.response?.numFound || items.length,
    externalPortalUrl: `https://hal.science/search/index?q=${encodeURIComponent(q)}`,
  };
}

/**
 * Search PubMed / NCBI (MEDLINE & Biomedical literature via official CORS-enabled E-utilities)
 */
export async function searchPubMedArticles(params: RepoSearchParams): Promise<RepoSearchResult> {
  const {
    queryText,
    scope = 'all',
    yearStart = '',
    yearEnd = '',
    sortBy = 'relevance',
    page = 1,
    perPage = 10,
  } = params;

  const baseQ = buildEffectiveQuery(queryText, scope);
  const scopedQ =
    scope === 'title'
      ? `(${baseQ})[Title]`
      : scope === 'author'
        ? `(${baseQ})[Author]`
        : scope === 'abstract'
          ? `(${baseQ})[Title/Abstract]`
          : baseQ;

  const termParts = [scopedQ];
  const yStart = yearStart.trim();
  const yEnd = yearEnd.trim();
  if (yStart || yEnd) {
    termParts.push(`("${yStart || '1800'}"[Date - Publication] : "${yEnd || '3000'}"[Date - Publication])`);
  }
  const fullTerm = termParts.join(' AND ');
  const retstart = Math.max(0, (page - 1) * perPage);

  const searchUrl = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi');
  searchUrl.searchParams.set('db', 'pubmed');
  searchUrl.searchParams.set('term', fullTerm);
  searchUrl.searchParams.set('retstart', String(retstart));
  searchUrl.searchParams.set('retmax', String(perPage));
  searchUrl.searchParams.set('retmode', 'json');
  if (sortBy === 'recent') {
    searchUrl.searchParams.set('sort', 'pub_date');
  } else {
    searchUrl.searchParams.set('sort', 'relevance');
  }

  const searchRes = await fetch(searchUrl.toString());
  if (!searchRes.ok) throw new Error(`PubMed search error (${searchRes.status})`);

  const searchData = (await searchRes.json()) as {
    esearchresult?: { count?: string; idlist?: string[] };
  };

  const idList = searchData.esearchresult?.idlist || [];
  const totalCount = Number(searchData.esearchresult?.count || 0) || idList.length;

  if (idList.length === 0) {
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(fullTerm)}`,
    };
  }

  const summaryUrl = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi');
  summaryUrl.searchParams.set('db', 'pubmed');
  summaryUrl.searchParams.set('id', idList.join(','));
  summaryUrl.searchParams.set('retmode', 'json');

  const summaryRes = await fetch(summaryUrl.toString());
  if (!summaryRes.ok) throw new Error(`PubMed summary error (${summaryRes.status})`);

  const summaryData = (await summaryRes.json()) as {
    result?: Record<
      string,
      {
        uid?: string;
        title?: string;
        pubdate?: string;
        epubdate?: string;
        source?: string;
        fulljournalname?: string;
        volume?: string;
        issue?: string;
        pages?: string;
        authors?: Array<{ name?: string }>;
        articleids?: Array<{ idtype?: string; value?: string }>;
        lang?: string[];
      }
    >;
  };

  const resultMap = summaryData.result || {};
  const items: Article[] = idList
    .map((pmid) => {
      const rec = resultMap[pmid];
      if (!rec) return null;
      const doiEntry = (rec.articleids || []).find((a) => a.idtype === 'doi')?.value;
      const pmcEntry = (rec.articleids || []).find((a) => a.idtype === 'pmc')?.value;
      const cleanDoi = doiEntry ? doiEntry.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : undefined;
      const rawDate = rec.epubdate || rec.pubdate || '';
      const parsedDate = rawDate ? new Date(rawDate) : new Date();
      const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
      const title = stripHtml(rec.title || `PubMed #${pmid}`).replace(/\.$/, '');
      const journal = rec.fulljournalname || rec.source || 'PubMed / MEDLINE';
      const summary = `Registro indexado no PubMed/MEDLINE (PMID: ${pmid})${journal ? ` — ${journal}` : ''}.`;
      const langRaw = rec.lang?.[0]?.toLowerCase() || 'eng';
      const language =
        langRaw === 'por' ? 'pt-BR' : langRaw === 'spa' ? 'es-ES' : 'en-US';

      const article: Article = {
        id: `pubmed:${pmid}`,
        uid: `pubmed:${pmid}`,
        title,
        description: summary,
        content: `<p>${summary}</p>`,
        formattedContent: `<p>${summary}</p>`,
        originalUrl: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
        oaPdfUrl: pmcEntry ? `https://pmc.ncbi.nlm.nih.gov/articles/${pmcEntry}/pdf/` : undefined,
        authors: (rec.authors || []).map((a) => a.name?.trim() || '').filter(Boolean),
        students: [],
        type: 'cientifico',
        language,
        status: 'published',
        views: 0,
        shares: 0,
        citation: '',
        createdAt: pubDate,
        lastModified: pubDate,
        timestamp: pubDate,
        sources: [],
        doi: cleanDoi,
        pmid,
        journal,
        volume: rec.volume || undefined,
        issue: rec.issue || undefined,
        pages: rec.pages || undefined,
        isExternal: true,
        sourceRepo: 'PubMed / NCBI',
      };
      return article;
    })
    .filter((item): item is Article => item !== null);

  return {
    items,
    totalCount,
    externalPortalUrl: `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(fullTerm)}`,
  };
}

/**
 * Search BDTD Brasil (Biblioteca Digital Brasileira de Teses e Dissertações — IBICT)
 */
export async function searchBdtdTheses(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', sortBy = 'relevance', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const vufindType =
    scope === 'title' ? 'Title' : scope === 'author' ? 'Author' : 'AllFields';

  const url = new URL('https://bdtd.ibict.br/vufind/api/v1/search');
  url.searchParams.set('lookfor', q);
  url.searchParams.set('type', vufindType);
  url.searchParams.set('page', String(page));
  url.searchParams.set('limit', String(perPage));
  if (sortBy === 'recent') {
    url.searchParams.set('sort', 'year');
  } else if (sortBy === 'oldest') {
    url.searchParams.set('sort', 'year asc');
  }
  [
    'id',
    'title',
    'authors',
    'publicationDates',
    'summary',
    'urls',
    'formats',
    'languages',
    'institutions',
    'subjects',
  ].forEach((field) => url.searchParams.append('field[]', field));

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`BDTD Brasil error (${res.status})`);

  const data = (await res.json()) as {
    resultCount?: number;
    records?: Array<{
      id?: string;
      title?: string;
      authors?: {
        primary?: Record<string, unknown>;
        secondary?: Record<string, unknown>;
      };
      publicationDates?: string[];
      summary?: string[];
      urls?: Array<{ url?: string; desc?: string }>;
      formats?: string[];
      languages?: string[];
      institutions?: string[];
      subjects?: Array<string[] | string>;
    }>;
  };

  const records = data.records || [];
  const items: Article[] = records.map((rec, idx) => {
    const id = rec.id || `bdtd-${page}-${idx}`;
    const yearRaw = rec.publicationDates?.[0];
    const yrNum = yearRaw ? Number(yearRaw.replace(/\D/g, '').slice(0, 4)) : NaN;
    const pubDate = Number.isFinite(yrNum) && yrNum > 1900 ? new Date(`${yrNum}-01-01`) : new Date();
    const primaryAuthors = rec.authors?.primary ? Object.keys(rec.authors.primary) : [];
    const authors = primaryAuthors.map((a) => a.trim()).filter(Boolean);
    const summaryText = stripHtml(rec.summary?.[0] || '');
    const fmt = (rec.formats?.[0] || '').toLowerCase();
    const mappedType = fmt.includes('doctoral')
      ? 'tese'
      : fmt.includes('master')
        ? 'dissertacao'
        : 'cientifico';
    const langRaw = (rec.languages?.[0] || 'por').toLowerCase();
    const language =
      langRaw.startsWith('eng') ? 'en-US' : langRaw.startsWith('spa') ? 'es-ES' : 'pt-BR';
    const institution = rec.institutions?.[0] || 'BDTD / IBICT';
    const landingUrl =
      rec.urls?.find((u) => u.url && /^https?:\/\//i.test(u.url))?.url ||
      `https://bdtd.ibict.br/vufind/Record/${encodeURIComponent(id)}`;
    const flatSubjects = (rec.subjects || [])
      .flatMap((s) => (Array.isArray(s) ? s : [s]))
      .map((s) => stripHtml(String(s || '')))
      .filter((s) => s && !s.includes('::'))
      .slice(0, 6);

    return {
      id: `bdtd:${id}`,
      uid: `bdtd:${id}`,
      title: stripHtml(rec.title || `BDTD #${id}`),
      description: summaryText,
      content: summaryText ? `<p>${summaryText}</p>` : '',
      formattedContent: summaryText ? `<p>${summaryText}</p>` : '',
      originalUrl: landingUrl,
      authors,
      students: [],
      type: mappedType,
      language,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: flatSubjects.length > 0 ? flatSubjects : undefined,
      journal: `${institution} (BDTD)`,
      isExternal: true,
      sourceRepo: 'BDTD Brasil',
    };
  });

  return {
    items,
    totalCount: data.resultCount || items.length,
    externalPortalUrl: `https://bdtd.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&type=${encodeURIComponent(vufindType)}`,
  };
}

function readOpenAireText(node: unknown): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) {
    const first = node.find((item) => readOpenAireText(item));
    return first ? readOpenAireText(first) : '';
  }
  if (typeof node === 'object' && '$' in (node as Record<string, unknown>)) {
    const val = (node as Record<string, unknown>).$;
    return typeof val === 'string' || typeof val === 'number' ? String(val) : '';
  }
  return '';
}

function readOpenAireList(node: unknown): string[] {
  if (!node) return [];
  const arr = Array.isArray(node) ? node : [node];
  return arr.map((item) => readOpenAireText(item).trim()).filter(Boolean);
}

/**
 * Search OpenAIRE (European Open Science Graph — 150M+ open publications)
 */
export async function searchOpenAirePublications(
  params: RepoSearchParams,
): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', sortBy = 'relevance', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  const url = new URL('https://api.openaire.eu/search/publications');
  if (scope === 'title') {
    url.searchParams.set('title', q);
  } else if (scope === 'author') {
    url.searchParams.set('author', q);
  } else {
    url.searchParams.set('keywords', q);
  }
  url.searchParams.set('page', String(page));
  url.searchParams.set('size', String(perPage));
  url.searchParams.set('format', 'json');
  if (sortBy === 'recent') {
    url.searchParams.set('sortBy', 'resultdateofacceptance,descending');
  } else if (sortBy === 'oldest') {
    url.searchParams.set('sortBy', 'resultdateofacceptance,ascending');
  }

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`OpenAIRE API error (${res.status})`);

  const data = (await res.json()) as {
    response?: {
      header?: { total?: { $?: number } };
      results?: {
        result?: Array<{
          header?: { 'dri:objIdentifier'?: { $?: string } };
          metadata?: {
            'oaf:entity'?: {
              'oaf:result'?: Record<string, unknown>;
            };
          };
        }>;
      };
    };
  };

  const results = data.response?.results?.result || [];
  const items: Article[] = results.map((entry, idx) => {
    const r = entry.metadata?.['oaf:entity']?.['oaf:result'] || {};
    const objId = entry.header?.['dri:objIdentifier']?.$ || `openaire-${page}-${idx}`;
    const title = stripHtml(readOpenAireText(r.title) || `OpenAIRE #${objId}`);
    const description = stripHtml(readOpenAireText(r.description));
    const authors = readOpenAireList(r.creator);
    const dateRaw = readOpenAireText(r.dateofacceptance);
    const parsedDate = dateRaw ? new Date(dateRaw) : new Date();
    const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const pidArr = Array.isArray(r.pid) ? r.pid : r.pid ? [r.pid] : [];
    const doiNode = pidArr.find(
      (p) =>
        p &&
        typeof p === 'object' &&
        String((p as Record<string, unknown>)['@classid'] || '').toLowerCase() === 'doi',
    );
    const cleanDoi = readOpenAireText(doiNode).replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') || undefined;

    const langObj = r.language as Record<string, unknown> | undefined;
    const langCode = String(langObj?.['@classid'] || 'eng').toLowerCase();
    const language =
      langCode === 'por' ? 'pt-BR' : langCode === 'spa' ? 'es-ES' : 'en-US';

    const publisher = readOpenAireText(r.publisher) || readOpenAireText(r.journal) || 'OpenAIRE';
    const children = r.children as { instance?: unknown } | undefined;
    const instances = Array.isArray(children?.instance)
      ? children.instance
      : children?.instance
        ? [children.instance]
        : [];
    let landingUrl = cleanDoi ? `https://doi.org/${cleanDoi}` : `https://explore.openaire.eu/search/result?pid=${encodeURIComponent(objId)}`;
    for (const inst of instances) {
      const webRes = (inst as Record<string, unknown> | undefined)?.webresource as
        | { url?: unknown }
        | Array<{ url?: unknown }>
        | undefined;
      const firstWeb = Array.isArray(webRes) ? webRes[0] : webRes;
      const candidateUrl = readOpenAireText(firstWeb?.url);
      if (candidateUrl && /^https?:\/\//i.test(candidateUrl)) {
        landingUrl = candidateUrl;
        break;
      }
    }

    const measures = Array.isArray(r.measure) ? r.measure : [];
    const citeNode = measures.find(
      (m) =>
        m &&
        typeof m === 'object' &&
        (m as Record<string, unknown>)['@id'] === 'citationCount',
    ) as Record<string, unknown> | undefined;
    const citedByCount = citeNode ? Number(citeNode['@score'] || 0) : undefined;

    return {
      id: `openaire:${objId}`,
      uid: `openaire:${objId}`,
      title,
      description,
      content: description ? `<p>${description}</p>` : '',
      formattedContent: description ? `<p>${description}</p>` : '',
      originalUrl: landingUrl,
      authors,
      students: [],
      type: 'cientifico',
      language,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      doi: cleanDoi,
      journal: publisher,
      citedByCount: Number.isFinite(citedByCount) && (citedByCount || 0) > 0 ? citedByCount : undefined,
      isExternal: true,
      sourceRepo: 'OpenAIRE (EU)',
    };
  });

  return {
    items,
    totalCount: data.response?.header?.total?.$ || items.length,
    externalPortalUrl: `https://explore.openaire.eu/search/find/publications?fv0=${encodeURIComponent(q)}&f0=q`,
  };
}

/**
 * Search ERIC (Education Resources Information Center — U.S. Dept. of Education)
 */
export async function searchEricArticles(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const start = Math.max(0, (page - 1) * perPage);
  const ericQ =
    scope === 'title'
      ? `title:${q}`
      : scope === 'author'
        ? `author:${q}`
        : scope === 'abstract'
          ? `description:${q}`
          : q;

  const url = new URL('https://api.ies.ed.gov/eric/');
  url.searchParams.set('search', ericQ);
  url.searchParams.set('rows', String(perPage));
  url.searchParams.set('start', String(start));
  url.searchParams.set('format', 'json');

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`ERIC API error (${res.status})`);

  const data = (await res.json()) as {
    response?: {
      numFound?: number;
      docs?: Array<{
        id: string;
        title?: string;
        author?: string[];
        description?: string;
        subject?: string[];
        publicationdateyear?: number;
        language?: string[];
        publicationtype?: string[];
        source?: string;
        url?: string;
      }>;
    };
  };

  const docs = data.response?.docs || [];
  const items: Article[] = docs.map((d) => {
    const yr = d.publicationdateyear || new Date().getFullYear();
    const pubDate = new Date(`${yr}-01-01`);
    const desc = stripHtml(d.description || '');
    const langRaw = (d.language?.[0] || '').toLowerCase();
    const language =
      langRaw.includes('portuguese')
        ? 'pt-BR'
        : langRaw.includes('spanish')
          ? 'es-ES'
          : 'en-US';
    const isEdDoc = /^ED\d+$/i.test(d.id);
    const oaPdfUrl = isEdDoc ? `https://files.eric.ed.gov/fulltext/${d.id}.pdf` : undefined;

    return {
      id: `eric:${d.id}`,
      uid: `eric:${d.id}`,
      title: stripHtml(d.title || d.id),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: d.url || `https://eric.ed.gov/?id=${encodeURIComponent(d.id)}`,
      oaPdfUrl,
      authors: d.author || [],
      students: [],
      type: d.publicationtype?.some((t) => /dissertation|theses/i.test(t)) ? 'tese' : 'cientifico',
      language,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: (d.subject || []).slice(0, 6),
      journal: d.source || 'ERIC (Education)',
      isExternal: true,
      sourceRepo: 'ERIC (Educação)',
    };
  });

  return {
    items,
    totalCount: data.response?.numFound || items.length,
    externalPortalUrl: `https://eric.ed.gov/?q=${encodeURIComponent(q)}`,
  };
}

/**
 * Search DataCite Commons (Global DOI Registry for Articles, Reports, Theses & Open Research)
 */
export async function searchDataciteWorks(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', sortBy = 'relevance', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const url = new URL('https://api.datacite.org/dois');
  url.searchParams.set('query', q);
  url.searchParams.set('resource-type-id', 'journal-article');
  url.searchParams.set('page[number]', String(page));
  url.searchParams.set('page[size]', String(perPage));
  if (sortBy === 'recent') {
    url.searchParams.set('sort', '-created');
  } else if (sortBy === 'oldest') {
    url.searchParams.set('sort', 'created');
  }

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`DataCite API error (${res.status})`);

  const data = (await res.json()) as {
    meta?: { total?: number };
    data?: Array<{
      id: string;
      attributes?: {
        doi?: string;
        url?: string;
        titles?: Array<{ title?: string }>;
        descriptions?: Array<{ description?: string; descriptionType?: string }>;
        creators?: Array<{ name?: string; givenName?: string; familyName?: string }>;
        publisher?: string;
        container?: { title?: string; volume?: string; issue?: string };
        publicationYear?: number;
        subjects?: Array<{ subject?: string }>;
        language?: string;
        rightsList?: Array<{ rights?: string; rightsIdentifier?: string }>;
      };
    }>;
  };

  const rows = data.data || [];
  const items: Article[] = rows.map((entry) => {
    const attr = entry.attributes || {};
    const doi = (attr.doi || entry.id || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
    const yr = attr.publicationYear || new Date().getFullYear();
    const pubDate = new Date(`${yr}-01-01`);
    const absObj =
      (attr.descriptions || []).find((d) => d.descriptionType === 'Abstract') ||
      attr.descriptions?.[0];
    const desc = stripHtml(absObj?.description || '');
    const authors = (attr.creators || [])
      .map((c) => c.name?.trim() || [c.givenName, c.familyName].filter(Boolean).join(' ').trim())
      .filter(Boolean);
    const langRaw = (attr.language || 'en').toLowerCase();
    const language =
      langRaw.startsWith('pt') ? 'pt-BR' : langRaw.startsWith('es') ? 'es-ES' : 'en-US';

    return {
      id: `datacite:${doi || entry.id}`,
      uid: `datacite:${doi || entry.id}`,
      title: stripHtml(attr.titles?.[0]?.title || doi || entry.id),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: attr.url || (doi ? `https://doi.org/${doi}` : `https://commons.datacite.org/doi.org/${entry.id}`),
      authors,
      students: [],
      type: 'cientifico',
      language,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: (attr.subjects || []).map((s) => s.subject?.trim() || '').filter(Boolean).slice(0, 6),
      doi: doi || undefined,
      journal: attr.container?.title || attr.publisher || 'DataCite Commons',
      volume: attr.container?.volume || undefined,
      issue: attr.container?.issue || undefined,
      license: attr.rightsList?.[0]?.rightsIdentifier || attr.rightsList?.[0]?.rights || undefined,
      isExternal: true,
      sourceRepo: 'DataCite Commons',
    };
  });

  return {
    items,
    totalCount: data.meta?.total || items.length,
    externalPortalUrl: `https://commons.datacite.org/doi.org?query=${encodeURIComponent(q)}`,
  };
}

/**
 * Search OSF Preprints (PsyArXiv, SocArXiv, EdArXiv, MetaArXiv, AfricArXiv, LawArXiv) via backend proxy
 */
export async function searchOsfPreprints(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  const resp = await postProxyJson(
    '/api/repos/osf',
    {
      queryText: q,
      scope,
      page,
      perPage,
    },
    'OSF Preprints',
  );
  if (!resp) {
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: `https://osf.io/preprints/discover?q=${encodeURIComponent(q)}`,
    };
  }

  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      doi?: string;
      provider?: string;
      keywords?: string[];
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const parsedDate = entry.published ? new Date(entry.published) : new Date();
    const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const desc = stripHtml(entry.summary || '');
    return {
      id: `osf:${entry.id}`,
      uid: `osf:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: entry.landingUrl,
      authors: entry.authors || [],
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: entry.keywords && entry.keywords.length > 0 ? entry.keywords : undefined,
      doi: entry.doi || undefined,
      journal: entry.provider || 'OSF Preprints',
      isExternal: true,
      sourceRepo: 'OSF Preprints',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://osf.io/preprints/discover?q=${encodeURIComponent(q)}`,
  };
}

/**
 * Search LA Referencia (Latin American Federated Network of Open Access Repositories)
 */
export async function searchLaReferenciaWorks(
  params: RepoSearchParams,
): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', sortBy = 'relevance', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const vufindType =
    scope === 'title' ? 'Title' : scope === 'author' ? 'Author' : 'AllFields';

  const url = new URL('https://www.lareferencia.info/vufind/api/v1/search');
  url.searchParams.set('lookfor', q);
  url.searchParams.set('type', vufindType);
  url.searchParams.set('page', String(page));
  url.searchParams.set('limit', String(perPage));
  if (sortBy === 'recent') {
    url.searchParams.set('sort', 'year');
  } else if (sortBy === 'oldest') {
    url.searchParams.set('sort', 'year asc');
  }
  [
    'id',
    'title',
    'authors',
    'publicationDates',
    'summary',
    'urls',
    'formats',
    'languages',
    'institutions',
    'subjects',
  ].forEach((field) => url.searchParams.append('field[]', field));

  type LaRefPayload = {
    resultCount?: number;
    records?: Array<{
      id?: string;
      title?: string;
      authors?: { primary?: Record<string, unknown> };
      publicationDates?: string[];
      summary?: string[];
      urls?: Array<{ url?: string }>;
      formats?: string[];
      languages?: string[];
      institutions?: string[];
      subjects?: Array<string[] | string>;
    }>;
  };
  let data: LaRefPayload | null = null;
  if (await hasBackendProxy()) {
    try {
      const pRes = await fetchWithTimeout(
        apiUrl('/api/proxy/lareferencia'),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ queryText: q, type: vufindType, sortBy, page, perPage }),
        },
        12_000,
      );
      if (!isMissingBackendResponse(pRes) && pRes.ok) {
        data = (await pRes.json()) as LaRefPayload;
      }
    } catch {
      data = null;
    }
  } else {
    try {
      const res = await fetchWithTimeout(url.toString(), {}, 8_000);
      if (res.ok) {
        data = (await res.json()) as LaRefPayload;
      }
    } catch {
      data = null;
    }
  }
  if (!data) {
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: `https://www.lareferencia.info/vufind/Search/Results?lookfor=${encodeURIComponent(q)}`,
    };
  }

  const records = data.records || [];
  const items: Article[] = records.map((rec, idx) => {
    const id = rec.id || `lareferencia-${page}-${idx}`;
    const yrRaw = rec.publicationDates?.[0];
    const yrNum = yrRaw ? Number(yrRaw.replace(/\D/g, '').slice(0, 4)) : NaN;
    const pubDate = Number.isFinite(yrNum) && yrNum > 1900 ? new Date(`${yrNum}-01-01`) : new Date();
    const authors = rec.authors?.primary ? Object.keys(rec.authors.primary).map((a) => a.trim()).filter(Boolean) : [];
    const summaryText = stripHtml(rec.summary?.[0] || '');
    const fmt = (rec.formats?.[0] || '').toLowerCase();
    const mappedType = fmt.includes('doctoral')
      ? 'tese'
      : fmt.includes('master')
        ? 'dissertacao'
        : 'cientifico';
    const langRaw = (rec.languages?.[0] || 'por').toLowerCase();
    const language =
      langRaw.startsWith('eng') ? 'en-US' : langRaw.startsWith('spa') ? 'es-ES' : 'pt-BR';
    const institution = rec.institutions?.[0] || 'LA Referencia';
    const landingUrl =
      rec.urls?.find((u) => u.url && /^https?:\/\//i.test(u.url))?.url ||
      `https://www.lareferencia.info/vufind/Record/${encodeURIComponent(id)}`;
    const flatSubjects = (rec.subjects || [])
      .flatMap((s) => (Array.isArray(s) ? s : [s]))
      .map((s) => stripHtml(String(s || '')))
      .filter((s) => s && !s.includes('::'))
      .slice(0, 6);

    return {
      id: `lareferencia:${id}`,
      uid: `lareferencia:${id}`,
      title: stripHtml(rec.title || `LA Referencia #${id}`),
      description: summaryText,
      content: summaryText ? `<p>${summaryText}</p>` : '',
      formattedContent: summaryText ? `<p>${summaryText}</p>` : '',
      originalUrl: landingUrl,
      authors,
      students: [],
      type: mappedType,
      language,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: flatSubjects.length > 0 ? flatSubjects : undefined,
      journal: `${institution} (LA Referencia)`,
      isExternal: true,
      sourceRepo: 'LA Referencia',
    };
  });

  return {
    items,
    totalCount: data.resultCount || items.length,
    externalPortalUrl: `https://www.lareferencia.info/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&type=${encodeURIComponent(vufindType)}`,
  };
}

/**
 * Search bioRxiv & medRxiv Pre-prints via Europe PMC Preprint Index (SRC:PPR)
 */
export async function searchBiorxivPreprints(
  params: RepoSearchParams,
): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', sortBy = 'relevance', page = 1, perPage = 10 } = params;
  const baseQ = buildEffectiveQuery(queryText, scope);
  const scoped =
    scope === 'title'
      ? `TITLE:(${baseQ})`
      : scope === 'author'
        ? `AUTH:(${baseQ})`
        : scope === 'abstract'
          ? `ABSTRACT:(${baseQ})`
          : baseQ;
  const fullQuery = `SRC:PPR AND (${scoped})`;

  const url = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
  url.searchParams.set('query', fullQuery);
  url.searchParams.set('format', 'json');
  url.searchParams.set('resultType', 'core');
  url.searchParams.set('pageSize', String(perPage));
  url.searchParams.set('page', String(page));
  if (sortBy === 'recent') {
    url.searchParams.set('sort', 'P_PDATE_D desc');
  } else if (sortBy === 'citations') {
    url.searchParams.set('sort', 'CITED desc');
  }

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`bioRxiv/medRxiv error (${res.status})`);

  const data = (await res.json()) as {
    hitCount?: number;
    resultList?: {
      result?: Array<{
        id: string;
        title?: string;
        authorString?: string;
        abstractText?: string;
        pubYear?: string;
        firstPublicationDate?: string;
        doi?: string;
        bookOrReportDetails?: { publisher?: string };
        citedByCount?: number;
      }>;
    };
  };

  const rows = data.resultList?.result || [];
  const items: Article[] = rows.map((r) => {
    const cleanDoi = r.doi ? r.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : undefined;
    const rawDate = r.firstPublicationDate || (r.pubYear ? `${r.pubYear}-01-01` : '');
    const parsedDate = rawDate ? new Date(rawDate) : new Date();
    const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const absText = stripHtml(r.abstractText || '');
    const publisher = r.bookOrReportDetails?.publisher || 'bioRxiv / medRxiv';
    const authors = (r.authorString || '')
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);

    return {
      id: `biorxiv:${r.id}`,
      uid: `biorxiv:${r.id}`,
      title: stripHtml(r.title || `Preprint #${r.id}`),
      description: absText,
      content: absText ? `<p>${absText}</p>` : '',
      formattedContent: absText ? `<p>${absText}</p>` : '',
      originalUrl: cleanDoi ? `https://doi.org/${cleanDoi}` : `https://europepmc.org/article/PPR/${encodeURIComponent(r.id)}`,
      authors,
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      doi: cleanDoi,
      journal: publisher,
      citedByCount: r.citedByCount || undefined,
      isExternal: true,
      sourceRepo: 'bioRxiv / medRxiv',
    };
  });

  return {
    items,
    totalCount: data.hitCount || items.length,
    externalPortalUrl: `https://www.biorxiv.org/search/${encodeURIComponent(baseQ)}`,
  };
}

/**
 * Search eLife Sciences (Open-access peer-reviewed life sciences & biomedicine journal)
 */
export async function searchElifeArticles(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', sortBy = 'relevance', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  const url = new URL('https://api.elifesciences.org/search');
  url.searchParams.set('for', q);
  url.searchParams.set('page', String(page));
  url.searchParams.set('per-page', String(perPage));
  url.searchParams.set('sort', sortBy === 'recent' ? 'date' : 'relevance');
  url.searchParams.set('order', sortBy === 'oldest' ? 'asc' : 'desc');

  const res = await fetch(url.toString(), {
    headers: { Accept: 'application/vnd.elife.search+json; version=2' },
  });
  if (!res.ok) throw new Error(`eLife API error (${res.status})`);

  const data = (await res.json()) as {
    total?: number;
    items?: Array<{
      id: string;
      doi?: string;
      title?: string;
      published?: string;
      authorLine?: string;
      pdf?: string;
      volume?: number;
      elocationId?: string;
      subjects?: Array<{ name?: string }>;
      abstract?: { content?: Array<{ text?: string }> };
    }>;
  };

  const rows = data.items || [];
  const items: Article[] = rows.map((entry) => {
    const cleanDoi = entry.doi ? entry.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : undefined;
    const parsedDate = entry.published ? new Date(entry.published) : new Date();
    const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const absText = (entry.abstract?.content || [])
      .map((c) => stripHtml(c.text || ''))
      .filter(Boolean)
      .join(' ');
    const authors = (entry.authorLine || '')
      .replace(/\.\.\./g, ',')
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);

    return {
      id: `elife:${entry.id}`,
      uid: `elife:${entry.id}`,
      title: stripHtml(entry.title || `eLife #${entry.id}`),
      description: absText,
      content: absText ? `<p>${absText}</p>` : '',
      formattedContent: absText ? `<p>${absText}</p>` : '',
      originalUrl: cleanDoi ? `https://doi.org/${cleanDoi}` : `https://elifesciences.org/articles/${encodeURIComponent(entry.id)}`,
      oaPdfUrl: entry.pdf || undefined,
      authors,
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: (entry.subjects || []).map((s) => s.name?.trim() || '').filter(Boolean).slice(0, 6),
      doi: cleanDoi,
      journal: 'eLife Sciences',
      volume: entry.volume ? String(entry.volume) : undefined,
      pages: entry.elocationId || undefined,
      isExternal: true,
      sourceRepo: 'eLife Sciences',
    };
  });

  return {
    items,
    totalCount: data.total || items.length,
    externalPortalUrl: `https://elifesciences.org/search?for=${encodeURIComponent(q)}`,
  };
}

/**
 * Search ClinicalTrials.gov (Official NIH Clinical Studies Registry)
 */
export async function searchClinicalTrialsStudies(
  params: RepoSearchParams,
): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  const url = new URL('https://clinicaltrials.gov/api/v2/studies');
  url.searchParams.set('query.term', q);
  url.searchParams.set('pageSize', String(perPage));
  url.searchParams.set('countTotal', 'true');

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`ClinicalTrials.gov error (${res.status})`);

  const data = (await res.json()) as {
    totalCount?: number;
    studies?: Array<{
      protocolSection?: {
        identificationModule?: {
          nctId?: string;
          briefTitle?: string;
          officialTitle?: string;
          organization?: { fullName?: string };
        };
        descriptionModule?: {
          briefSummary?: string;
        };
        statusModule?: {
          overallStatus?: string;
          startDateStruct?: { date?: string };
        };
        sponsorCollaboratorsModule?: {
          leadSponsor?: { name?: string };
        };
        conditionsModule?: {
          conditions?: string[];
        };
      };
    }>;
  };

  const studies = data.studies || [];
  const items: Article[] = studies.map((study, idx) => {
    const p = study.protocolSection || {};
    const idMod = p.identificationModule || {};
    const nctId = idMod.nctId || `ct-${idx}`;
    const rawDate = p.statusModule?.startDateStruct?.date || '';
    const parsedDate = rawDate ? new Date(rawDate) : new Date();
    const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const summary = stripHtml(p.descriptionModule?.briefSummary || '');
    const sponsor = p.sponsorCollaboratorsModule?.leadSponsor?.name || idMod.organization?.fullName || 'NIH / ClinicalTrials.gov';
    const statusText = p.statusModule?.overallStatus ? ` · Status: ${p.statusModule.overallStatus}` : '';

    return {
      id: `clinicaltrials:${nctId}`,
      uid: `clinicaltrials:${nctId}`,
      title: stripHtml(idMod.officialTitle || idMod.briefTitle || nctId),
      description: summary,
      content: summary ? `<p>${summary}</p>` : '',
      formattedContent: summary ? `<p>${summary}</p>` : '',
      originalUrl: `https://clinicaltrials.gov/study/${encodeURIComponent(nctId)}`,
      authors: [sponsor],
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: (p.conditionsModule?.conditions || []).slice(0, 6),
      journal: `ClinicalTrials.gov (${nctId}${statusText})`,
      isExternal: true,
      sourceRepo: 'ClinicalTrials.gov',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://clinicaltrials.gov/search?term=${encodeURIComponent(q)}`,
  };
}

/**
 * Search NASA NTRS (NASA Technical Reports Server) via backend proxy
 */
export async function searchNasaNtrsWorks(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  const resp = await postProxyJson('/api/repos/nasa', { queryText: q, page, perPage }, 'NASA NTRS');
  if (!resp) {
    return { items: [], totalCount: 0, externalPortalUrl: `https://ntrs.nasa.gov/search?q=${encodeURIComponent(q)}` };
  }

  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      pdfUrl?: string;
      center?: string;
      keywords?: string[];
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const parsedDate = entry.published ? new Date(entry.published) : new Date();
    const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const desc = stripHtml(entry.summary || '');
    return {
      id: `nasa:${entry.id}`,
      uid: `nasa:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: entry.landingUrl,
      oaPdfUrl: entry.pdfUrl,
      authors: entry.authors || [],
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: entry.keywords && entry.keywords.length > 0 ? entry.keywords : undefined,
      journal: entry.center || 'NASA NTRS',
      isExternal: true,
      sourceRepo: 'NASA NTRS',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://ntrs.nasa.gov/search?q=${encodeURIComponent(q)}`,
  };
}

/**
 * Search World Bank Documents & Reports via backend proxy
 */
export async function searchWorldBankPapers(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  const resp = await postProxyJson('/api/repos/worldbank', { queryText: q, page, perPage }, 'World Bank');
  if (!resp) {
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: `https://documents.worldbank.org/en/publication/documents-reports/documentlist?qterm=${encodeURIComponent(q)}`,
    };
  }

  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      pdfUrl?: string;
      docType?: string;
      lang?: string;
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const parsedDate = entry.published ? new Date(entry.published) : new Date();
    const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const desc = stripHtml(entry.summary || '');
    const langLow = (entry.lang || '').toLowerCase();
    const language = langLow.includes('portuguese')
      ? 'pt-BR'
      : langLow.includes('spanish')
        ? 'es-ES'
        : 'en-US';
    return {
      id: `worldbank:${entry.id}`,
      uid: `worldbank:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: entry.landingUrl,
      oaPdfUrl: entry.pdfUrl,
      authors: entry.authors || ['World Bank'],
      students: [],
      type: 'cientifico',
      language,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      journal: entry.docType || 'Banco Mundial',
      isExternal: true,
      sourceRepo: 'Banco Mundial',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://documents.worldbank.org/en/publication/documents-reports/documentlist?qterm=${encodeURIComponent(q)}`,
  };
}

/**
 * Search Dryad Open Research Datasets via backend proxy
 */
export async function searchDryadDatasets(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  const resp = await postProxyJson('/api/repos/dryad', { queryText: q, page, perPage }, 'Dryad');
  if (!resp) {
    return { items: [], totalCount: 0, externalPortalUrl: `https://datadryad.org/search?q=${encodeURIComponent(q)}` };
  }

  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      doi?: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      keywords?: string[];
      license?: string;
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const parsedDate = entry.published ? new Date(entry.published) : new Date();
    const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const desc = stripHtml(entry.summary || '');
    return {
      id: `dryad:${entry.id}`,
      uid: `dryad:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: entry.landingUrl,
      authors: entry.authors || [],
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: entry.keywords && entry.keywords.length > 0 ? entry.keywords : undefined,
      doi: entry.doi || undefined,
      license: entry.license || undefined,
      journal: 'Dryad Digital Repository',
      isExternal: true,
      sourceRepo: 'Dryad Data',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://datadryad.org/search?q=${encodeURIComponent(q)}`,
  };
}

/**
 * Search PubMed Central (4M+ full-text open-access biomedical articles via NCBI E-utilities)
 */
export async function searchPmcFullText(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', yearStart = '', yearEnd = '', sortBy = 'relevance', page = 1, perPage = 10 } = params;
  const baseQ = buildEffectiveQuery(queryText, scope);
  const scopedQ =
    scope === 'title'
      ? `(${baseQ})[Title]`
      : scope === 'author'
        ? `(${baseQ})[Author]`
        : scope === 'abstract'
          ? `(${baseQ})[Abstract]`
          : baseQ;
  const termParts = [scopedQ];
  if (yearStart.trim() || yearEnd.trim()) {
    termParts.push(`("${yearStart.trim() || '1900'}"[Date - Publication] : "${yearEnd.trim() || '3000'}"[Date - Publication])`);
  }
  const fullTerm = termParts.join(' AND ');
  const retstart = Math.max(0, (page - 1) * perPage);

  const searchUrl = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi');
  searchUrl.searchParams.set('db', 'pmc');
  searchUrl.searchParams.set('term', fullTerm);
  searchUrl.searchParams.set('retstart', String(retstart));
  searchUrl.searchParams.set('retmax', String(perPage));
  searchUrl.searchParams.set('retmode', 'json');
  searchUrl.searchParams.set('sort', sortBy === 'recent' ? 'pub_date' : 'relevance');

  const searchRes = await fetch(searchUrl.toString());
  if (!searchRes.ok) throw new Error(`PubMed Central search error (${searchRes.status})`);
  const searchData = (await searchRes.json()) as {
    esearchresult?: { count?: string; idlist?: string[] };
  };
  const idList = searchData.esearchresult?.idlist || [];
  const totalCount = Number(searchData.esearchresult?.count || 0) || idList.length;

  if (idList.length === 0) {
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: `https://pmc.ncbi.nlm.nih.gov/search/?term=${encodeURIComponent(fullTerm)}`,
    };
  }

  const summaryUrl = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi');
  summaryUrl.searchParams.set('db', 'pmc');
  summaryUrl.searchParams.set('id', idList.join(','));
  summaryUrl.searchParams.set('retmode', 'json');

  const summaryRes = await fetch(summaryUrl.toString());
  if (!summaryRes.ok) throw new Error(`PubMed Central summary error (${summaryRes.status})`);
  const summaryData = (await summaryRes.json()) as {
    result?: Record<
      string,
      {
        title?: string;
        pubdate?: string;
        epubdate?: string;
        fulljournalname?: string;
        source?: string;
        volume?: string;
        issue?: string;
        pages?: string;
        authors?: Array<{ name?: string }>;
        articleids?: Array<{ idtype?: string; value?: string }>;
      }
    >;
  };

  const resultMap = summaryData.result || {};
  const items: Article[] = idList
    .map((id) => {
      const rec = resultMap[id];
      if (!rec) return null;
      const pmcid = (rec.articleids || []).find((a) => a.idtype === 'pmcid')?.value || `PMC${id}`;
      const pmid = (rec.articleids || []).find((a) => a.idtype === 'pmid')?.value;
      const doiEntry = (rec.articleids || []).find((a) => a.idtype === 'doi')?.value;
      const cleanDoi = doiEntry ? doiEntry.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : undefined;
      const rawDate = rec.epubdate || rec.pubdate || '';
      const parsedDate = rawDate ? new Date(rawDate) : new Date();
      const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
      const journal = rec.fulljournalname || rec.source || 'PubMed Central';
      const summary = `Artigo de texto integral em acesso aberto no PubMed Central (${pmcid}) — ${journal}.`;

      const article: Article = {
        id: `pmc:${pmcid}`,
        uid: `pmc:${pmcid}`,
        title: stripHtml(rec.title || pmcid).replace(/\.$/, ''),
        description: summary,
        content: `<p>${summary}</p>`,
        formattedContent: `<p>${summary}</p>`,
        originalUrl: `https://pmc.ncbi.nlm.nih.gov/articles/${encodeURIComponent(pmcid)}/`,
        oaPdfUrl: `https://pmc.ncbi.nlm.nih.gov/articles/${encodeURIComponent(pmcid)}/pdf/`,
        authors: (rec.authors || []).map((a) => a.name?.trim() || '').filter(Boolean),
        students: [],
        type: 'cientifico',
        language: 'en-US',
        status: 'published',
        views: 0,
        shares: 0,
        citation: '',
        createdAt: pubDate,
        lastModified: pubDate,
        timestamp: pubDate,
        sources: [],
        doi: cleanDoi,
        pmid,
        journal,
        volume: rec.volume || undefined,
        issue: rec.issue || undefined,
        pages: rec.pages || undefined,
        isExternal: true,
        sourceRepo: 'PubMed Central (OA)',
      };
      return article;
    })
    .filter((x): x is Article => x !== null);

  return {
    items,
    totalCount,
    externalPortalUrl: `https://pmc.ncbi.nlm.nih.gov/search/?term=${encodeURIComponent(fullTerm)}`,
  };
}

/**
 * Search NCBI Bookshelf (Open-access scientific textbooks, chapters, monographs & clinical guides)
 */
export async function searchNcbiBookshelf(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const baseQ = buildEffectiveQuery(queryText, scope);
  const fullTerm = `(${baseQ}) AND (book[rtype] OR chapter[rtype])`;
  const retstart = Math.max(0, (page - 1) * perPage);

  const searchUrl = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi');
  searchUrl.searchParams.set('db', 'books');
  searchUrl.searchParams.set('term', fullTerm);
  searchUrl.searchParams.set('retstart', String(retstart));
  searchUrl.searchParams.set('retmax', String(perPage));
  searchUrl.searchParams.set('retmode', 'json');

  const searchRes = await fetch(searchUrl.toString());
  if (!searchRes.ok) throw new Error(`NCBI Bookshelf search error (${searchRes.status})`);
  const searchData = (await searchRes.json()) as {
    esearchresult?: { count?: string; idlist?: string[] };
  };
  const idList = searchData.esearchresult?.idlist || [];
  const totalCount = Number(searchData.esearchresult?.count || 0) || idList.length;

  if (idList.length === 0) {
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: `https://www.ncbi.nlm.nih.gov/books/?term=${encodeURIComponent(baseQ)}`,
    };
  }

  const summaryUrl = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi');
  summaryUrl.searchParams.set('db', 'books');
  summaryUrl.searchParams.set('id', idList.join(','));
  summaryUrl.searchParams.set('retmode', 'json');

  const summaryRes = await fetch(summaryUrl.toString());
  if (!summaryRes.ok) throw new Error(`NCBI Bookshelf summary error (${summaryRes.status})`);
  const summaryData = (await summaryRes.json()) as {
    result?: Record<
      string,
      {
        uid?: string;
        title?: string;
        accessionid?: string;
        pubdate?: string;
        rtype?: string;
        text?: string;
      }
    >;
  };

  const resultMap = summaryData.result || {};
  const items: Article[] = idList
    .map((id) => {
      const rec = resultMap[id];
      if (!rec) return null;
      const nbk = rec.accessionid || id;
      const rawDate = rec.pubdate || '';
      const parsedDate = rawDate ? new Date(rawDate.replace(/\//g, '-')) : new Date();
      const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
      const desc =
        stripHtml(rec.text || '') ||
        `Capítulo ou livro científico em acesso aberto disponível no NCBI Bookshelf (${nbk}).`;

      const article: Article = {
        id: `ncbibooks:${nbk}`,
        uid: `ncbibooks:${nbk}`,
        title: stripHtml(rec.title || nbk),
        description: desc,
        content: `<p>${desc}</p>`,
        formattedContent: `<p>${desc}</p>`,
        originalUrl: `https://www.ncbi.nlm.nih.gov/books/${encodeURIComponent(nbk)}/`,
        authors: ['NCBI Bookshelf'],
        students: [],
        type: rec.rtype === 'book' ? 'monografia' : 'cientifico',
        language: 'en-US',
        status: 'published',
        views: 0,
        shares: 0,
        citation: '',
        createdAt: pubDate,
        lastModified: pubDate,
        timestamp: pubDate,
        sources: [],
        journal: 'NCBI Bookshelf',
        isExternal: true,
        sourceRepo: 'NCBI Bookshelf',
      };
      return article;
    })
    .filter((x): x is Article => x !== null);

  return {
    items,
    totalCount,
    externalPortalUrl: `https://www.ncbi.nlm.nih.gov/books/?term=${encodeURIComponent(baseQ)}`,
  };
}

/**
 * Search Harvard Dataverse (University & international research datasets and papers)
 */
export async function searchHarvardDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', sortBy = 'relevance', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  // Harvard Dataverse blocks direct browser CORS requests (403, no ACAO header).
  // Route exclusively through the backend proxy when available.
  if (!(await hasBackendProxy())) {
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: `https://dataverse.harvard.edu/dataverse/harvard?q=${encodeURIComponent(q)}`,
    };
  }
  const resp = await fetchWithTimeout(
    apiUrl('/api/proxy/harvard_dataverse'),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ queryText: q, sortBy, page, perPage }),
    },
    12_000,
  ).catch(() => null);
  if (!resp || isMissingBackendResponse(resp) || !resp.ok) {
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: `https://dataverse.harvard.edu/dataverse/harvard?q=${encodeURIComponent(q)}`,
    };
  }
  const data = (await resp.json()) as {
    data?: {
      total_count?: number;
      items?: Array<{
        name?: string;
        global_id?: string;
        url?: string;
        description?: string;
        authors?: string[];
        published_at?: string;
        name_of_dataverse?: string;
        subjects?: string[];
        keywords?: string[];
      }>;
    };
  };

  const rows = data.data?.items || [];
  const items: Article[] = rows.map((entry, idx) => {
    const cleanDoi = (entry.global_id || '')
      .replace(/^doi:/i, '')
      .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') || undefined;
    const parsedDate = entry.published_at ? new Date(entry.published_at) : new Date();
    const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const desc = stripHtml(entry.description || '');
    const idKey = cleanDoi || `hdv-${page}-${idx}`;
    return {
      id: `harvard:${idKey}`,
      uid: `harvard:${idKey}`,
      title: stripHtml(entry.name || idKey),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: entry.url || (cleanDoi ? `https://doi.org/${cleanDoi}` : 'https://dataverse.harvard.edu/'),
      authors: entry.authors || [],
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: Array.from(new Set([...(entry.keywords || []), ...(entry.subjects || [])])).slice(0, 6),
      doi: cleanDoi,
      journal: entry.name_of_dataverse || 'Harvard Dataverse',
      isExternal: true,
      sourceRepo: 'Harvard Dataverse',
    };
  });

  return {
    items,
    totalCount: data.data?.total_count || items.length,
    externalPortalUrl: `https://dataverse.harvard.edu/dataverse/harvard?q=${encodeURIComponent(q)}`,
  };
}

/**
 * Search GBIF Literature (Peer-reviewed biodiversity, ecology, conservation & natural sciences)
 */
export async function searchGbifLiterature(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const offset = Math.max(0, (page - 1) * perPage);

  const url = new URL('https://api.gbif.org/v1/literature/search');
  url.searchParams.set('q', q);
  url.searchParams.set('limit', String(perPage));
  url.searchParams.set('offset', String(offset));

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`GBIF Literature error (${res.status})`);
  const data = (await res.json()) as {
    count?: number;
    results?: Array<{
      id?: string;
      title?: string;
      abstract?: string;
      year?: number;
      source?: string;
      authors?: Array<{ firstName?: string; lastName?: string }>;
      identifiers?: { doi?: string };
      websites?: string[];
      topics?: string[];
    }>;
  };

  const rows = data.results || [];
  const items: Article[] = rows.map((r, idx) => {
    const doi = r.identifiers?.doi
      ? r.identifiers.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
      : undefined;
    const yr = r.year || new Date().getFullYear();
    const pubDate = new Date(`${yr}-01-01`);
    const desc = stripHtml(r.abstract || '');
    const authors = (r.authors || [])
      .map((a) => [a.firstName, a.lastName].filter(Boolean).join(' ').trim())
      .filter(Boolean);
    const idKey = r.id || doi || `gbif-${page}-${idx}`;
    const landingUrl =
      (doi ? `https://doi.org/${doi}` : r.websites?.[0]?.replace(/^http:\/\//i, 'https://')) ||
      `https://www.gbif.org/resource/search?contentType=literature&q=${encodeURIComponent(q)}`;

    return {
      id: `gbif:${idKey}`,
      uid: `gbif:${idKey}`,
      title: stripHtml(r.title || idKey),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: landingUrl,
      authors,
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: (r.topics || []).slice(0, 6),
      doi,
      journal: r.source || 'GBIF Biodiversity Literature',
      isExternal: true,
      sourceRepo: 'GBIF Literature',
    };
  });

  return {
    items,
    totalCount: data.count || items.length,
    externalPortalUrl: `https://www.gbif.org/resource/search?contentType=literature&q=${encodeURIComponent(q)}`,
  };
}

/**
 * Search ChEMBL / EMBL-EBI (Medicinal chemistry, pharmacology & biochemistry literature)
 */
export async function searchChemblDocuments(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const offset = Math.max(0, (page - 1) * perPage);

  const url = new URL('https://www.ebi.ac.uk/chembl/api/data/document/search.json');
  url.searchParams.set('q', q);
  url.searchParams.set('limit', String(perPage));
  url.searchParams.set('offset', String(offset));

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`ChEMBL API error (${res.status})`);
  const data = (await res.json()) as {
    page_meta?: { total_count?: number };
    documents?: Array<{
      document_chembl_id?: string;
      title?: string;
      abstract?: string;
      authors?: string;
      journal?: string;
      journal_full_title?: string;
      year?: number;
      volume?: string;
      issue?: string;
      first_page?: string;
      last_page?: string;
      doi?: string;
      pubmed_id?: number | string;
    }>;
  };

  const docs = data.documents || [];
  const items: Article[] = docs.map((d, idx) => {
    const idKey = d.document_chembl_id || `chembl-${page}-${idx}`;
    const cleanDoi = d.doi ? d.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : undefined;
    const yr = d.year || new Date().getFullYear();
    const pubDate = new Date(`${yr}-01-01`);
    const desc = stripHtml(d.abstract || '');
    const authors = (d.authors || '')
      .replace(/\.$/, '')
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);
    const pages =
      d.first_page && d.last_page
        ? `${d.first_page}-${d.last_page}`
        : d.first_page || undefined;

    return {
      id: `chembl:${idKey}`,
      uid: `chembl:${idKey}`,
      title: stripHtml(d.title || idKey).replace(/\.$/, ''),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: cleanDoi
        ? `https://doi.org/${cleanDoi}`
        : `https://www.ebi.ac.uk/chembl/document_report_card/${encodeURIComponent(idKey)}/`,
      authors,
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      doi: cleanDoi,
      pmid: d.pubmed_id ? String(d.pubmed_id) : undefined,
      journal: d.journal_full_title || d.journal || 'ChEMBL / EMBL-EBI',
      volume: d.volume || undefined,
      issue: d.issue || undefined,
      pages,
      isExternal: true,
      sourceRepo: 'ChEMBL / EMBL-EBI',
    };
  });

  return {
    items,
    totalCount: data.page_meta?.total_count || items.length,
    externalPortalUrl: `https://www.ebi.ac.uk/chembl/explore/documents/${encodeURIComponent(q)}`,
  };
}

/**
 * Search UN Digital Library (Official United Nations reports, resolutions & global policy) via proxy
 */
export async function searchUnDigitalLibrary(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  const resp = await postProxyJson('/api/repos/undl', { queryText: q, page, perPage }, 'UN Digital Library');
  if (!resp) {
    return { items: [], totalCount: 0, externalPortalUrl: `https://digitallibrary.un.org/search?p=${encodeURIComponent(q)}` };
  }

  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      title: string;
      summary: string;
      landingUrl: string;
      pdfUrl?: string;
      lang?: string;
      collection?: string;
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const langLow = (entry.lang || 'eng').toLowerCase();
    const language = langLow.startsWith('por')
      ? 'pt-BR'
      : langLow.startsWith('spa')
        ? 'es-ES'
        : 'en-US';
    return {
      id: `undl:${entry.id}`,
      uid: `undl:${entry.id}`,
      title: stripHtml(entry.title),
      description: stripHtml(entry.summary || ''),
      content: entry.summary ? `<p>${stripHtml(entry.summary)}</p>` : '',
      formattedContent: entry.summary ? `<p>${stripHtml(entry.summary)}</p>` : '',
      originalUrl: entry.landingUrl,
      oaPdfUrl: entry.pdfUrl,
      authors: ['United Nations'],
      students: [],
      type: 'cientifico',
      language,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: new Date(),
      lastModified: new Date(),
      timestamp: new Date(),
      sources: [],
      journal: `ONU (${entry.collection || 'Digital Library'})`,
      isExternal: true,
      sourceRepo: 'Biblioteca Digital ONU',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://digitallibrary.un.org/search?p=${encodeURIComponent(q)}`,
  };
}

/**
 * Search MIT DSpace (Massachusetts Institute of Technology papers & theses) via proxy
 */
export async function searchMitDspace(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  const resp = await postProxyJson('/api/repos/mitdspace', { queryText: q, page, perPage }, 'MIT DSpace');
  if (!resp) {
    return { items: [], totalCount: 0, externalPortalUrl: `https://dspace.mit.edu/discover?query=${encodeURIComponent(q)}` };
  }

  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      keywords?: string[];
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const parsedDate = entry.published ? new Date(entry.published) : new Date();
    const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const desc = stripHtml(entry.summary || '');
    return {
      id: `mitdspace:${entry.id}`,
      uid: `mitdspace:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: entry.landingUrl,
      authors: entry.authors || ['MIT'],
      students: [],
      type: 'tese',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: entry.keywords && entry.keywords.length > 0 ? entry.keywords : undefined,
      journal: 'MIT DSpace Repository',
      isExternal: true,
      sourceRepo: 'MIT DSpace',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://dspace.mit.edu/discover?query=${encodeURIComponent(q)}`,
  };
}

/**
 * Search OSTI.gov (U.S. Dept. of Energy scientific & technical reports) via proxy
 */
export async function searchOstiRecords(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  const resp = await postProxyJson('/api/repos/osti', { queryText: q, page, perPage }, 'OSTI.gov');
  if (!resp) {
    return { items: [], totalCount: 0, externalPortalUrl: `https://www.osti.gov/search/semantic:${encodeURIComponent(q)}` };
  }

  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      doi?: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      journal?: string;
      keywords?: string[];
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const parsedDate = entry.published ? new Date(entry.published) : new Date();
    const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const desc = stripHtml(entry.summary || '');
    return {
      id: `osti:${entry.id}`,
      uid: `osti:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: entry.landingUrl,
      authors: entry.authors || [],
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: entry.keywords && entry.keywords.length > 0 ? entry.keywords : undefined,
      doi: entry.doi || undefined,
      journal: entry.journal || 'OSTI.gov (DOE)',
      isExternal: true,
      sourceRepo: 'OSTI.gov (DOE)',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://www.osti.gov/search/semantic:${encodeURIComponent(q)}`,
  };
}

/**
 * Search USGS Publications Warehouse (Geology, hydrology, volcanology & Earth sciences) via proxy
 */
export async function searchUsgsPublications(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  const resp = await postProxyJson('/api/repos/usgs', { queryText: q, page, perPage }, 'USGS');
  if (!resp) {
    return { items: [], totalCount: 0, externalPortalUrl: `https://pubs.er.usgs.gov/search?q=${encodeURIComponent(q)}` };
  }

  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      doi?: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      pdfUrl?: string;
      journal?: string;
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const parsedDate = entry.published ? new Date(entry.published) : new Date();
    const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const desc = stripHtml(entry.summary || '');
    return {
      id: `usgs:${entry.id}`,
      uid: `usgs:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: entry.landingUrl,
      oaPdfUrl: entry.pdfUrl,
      authors: entry.authors || ['USGS'],
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      doi: entry.doi || undefined,
      journal: entry.journal || 'USGS Publications Warehouse',
      isExternal: true,
      sourceRepo: 'USGS Geociências',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://pubs.usgs.gov/search?q=${encodeURIComponent(q)}`,
  };
}

/**
 * Search EMBL-EBI BioStudies (Biological & genomic experimental studies)
 */
export async function searchBioStudies(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  const url = new URL('https://www.ebi.ac.uk/biostudies/api/v1/search');
  url.searchParams.set('query', q);
  url.searchParams.set('page', String(page));
  url.searchParams.set('pageSize', String(perPage));

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`BioStudies API error (${res.status})`);
  const data = (await res.json()) as {
    totalHits?: number;
    hits?: Array<{
      accession?: string;
      title?: string;
      author?: string;
      content?: string;
      release_date?: string;
      type?: string;
    }>;
  };

  const rows = data.hits || [];
  const items: Article[] = rows.map((h, idx) => {
    const acc = h.accession || `bs-${page}-${idx}`;
    const parsedDate = h.release_date ? new Date(h.release_date) : new Date();
    const pubDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const desc = stripHtml(h.content || '').slice(0, 600);
    const authors = h.author ? [h.author.trim()] : ['EMBL-EBI BioStudies'];
    return {
      id: `biostudies:${acc}`,
      uid: `biostudies:${acc}`,
      title: stripHtml(h.title || acc),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: `https://www.ebi.ac.uk/biostudies/studies/${encodeURIComponent(acc)}`,
      authors,
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      journal: 'EMBL-EBI BioStudies',
      isExternal: true,
      sourceRepo: 'BioStudies (EMBL-EBI)',
    };
  });

  return {
    items,
    totalCount: data.totalHits || items.length,
    externalPortalUrl: `https://www.ebi.ac.uk/biostudies/studies?query=${encodeURIComponent(q)}`,
  };
}

/**
 * Search MedlinePlus / NLM (Official U.S. National Library of Medicine health topics) via proxy
 */
export async function searchMedlinePlusTopics(
  params: RepoSearchParams,
): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);

  const resp = await postProxyJson('/api/repos/medlineplus', { queryText: q, page, perPage }, 'MedlinePlus');
  if (!resp) {
    return { items: [], totalCount: 0, externalPortalUrl: `https://medlineplus.gov/search/?query=${encodeURIComponent(q)}` };
  }

  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      title: string;
      summary: string;
      landingUrl: string;
      organization: string;
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const desc = stripHtml(entry.summary || '');
    return {
      id: `medlineplus:${entry.id}`,
      uid: `medlineplus:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: entry.landingUrl,
      authors: [entry.organization || 'National Library of Medicine'],
      students: [],
      type: 'revisao',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: new Date(),
      lastModified: new Date(),
      timestamp: new Date(),
      sources: [],
      journal: 'MedlinePlus / NLM',
      isExternal: true,
      sourceRepo: 'MedlinePlus (NLM)',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://medlineplus.gov/search/?query=${encodeURIComponent(q)}`,
  };
}

/**
 * Search Crossref Academic Books & Monographs (Peer-reviewed books with DOIs)
 */
export async function searchCrossrefBooks(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', sortBy = 'relevance', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const offset = Math.max(0, (page - 1) * perPage);

  const url = new URL('https://api.crossref.org/works');
  url.searchParams.set('query', q);
  url.searchParams.set('filter', 'type:monograph,type:book');
  url.searchParams.set('rows', String(perPage));
  url.searchParams.set('offset', String(offset));
  if (sortBy === 'recent') {
    url.searchParams.set('sort', 'published');
    url.searchParams.set('order', 'desc');
  } else if (sortBy === 'citations') {
    url.searchParams.set('sort', 'is-referenced-by-count');
    url.searchParams.set('order', 'desc');
  }

  const { data, ok } = await fetchCrossrefPayload<{
    message?: {
      'total-results'?: number;
      items?: Array<{
        DOI?: string;
        title?: string[];
        abstract?: string;
        publisher?: string;
        author?: Array<{ given?: string; family?: string }>;
        issued?: { 'date-parts'?: number[][] };
        'is-referenced-by-count'?: number;
        URL?: string;
      }>;
    };
  }>(url);
  if (!ok || !data) {
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: `https://search.crossref.org/search/works?q=${encodeURIComponent(q)}&from_ui=yes&type=Book`,
    };
  }

  const rows = data.message?.items || [];
  const items: Article[] = rows.map((entry, idx) => {
    const cleanDoi = entry.DOI ? entry.DOI.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : undefined;
    const yr = entry.issued?.['date-parts']?.[0]?.[0] || new Date().getFullYear();
    const pubDate = new Date(`${yr}-01-01`);
    const desc = stripHtml(entry.abstract || '') || `Livro/monografia acadêmica publicada por ${entry.publisher || 'Crossref'}.`;
    const authors = (entry.author || [])
      .map((a) => [a.given, a.family].filter(Boolean).join(' ').trim())
      .filter(Boolean);
    const idKey = cleanDoi || `crbook-${page}-${idx}`;
    return {
      id: `crossrefbooks:${idKey}`,
      uid: `crossrefbooks:${idKey}`,
      title: stripHtml(entry.title?.[0] || idKey),
      description: desc,
      content: `<p>${desc}</p>`,
      formattedContent: `<p>${desc}</p>`,
      originalUrl: entry.URL || (cleanDoi ? `https://doi.org/${cleanDoi}` : 'https://search.crossref.org/'),
      authors,
      students: [],
      type: 'monografia',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      doi: cleanDoi,
      journal: entry.publisher || 'Crossref Books',
      citedByCount: entry['is-referenced-by-count'] || undefined,
      isExternal: true,
      sourceRepo: 'Crossref Livros',
    };
  });

  return {
    items,
    totalCount: data.message?.['total-results'] || items.length,
    externalPortalUrl: `https://search.crossref.org/search/works?q=${encodeURIComponent(q)}&from_ui=yes&type=Book`,
  };
}

/**
 * Search INSPIRE-HEP (High-Energy Physics: CERN, DESY, Fermilab, SLAC)
 */
export async function searchInspireHep(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', sortBy = 'relevance', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const url = new URL('https://inspirehep.net/api/literature');
  url.searchParams.set('q', q);
  url.searchParams.set('size', String(perPage));
  url.searchParams.set('page', String(page));
  if (sortBy === 'recent') {
    url.searchParams.set('sort', 'mostrecent');
  } else if (sortBy === 'citations') {
    url.searchParams.set('sort', 'mostcited');
  }

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`INSPIRE-HEP error (${res.status})`);
  const data = (await res.json()) as {
    hits?: {
      total?: number;
      hits?: Array<{
        id?: string | number;
        created?: string;
        metadata?: {
          titles?: Array<{ title?: string }>;
          abstracts?: Array<{ value?: string }>;
          authors?: Array<{ full_name?: string }>;
          dois?: Array<{ value?: string }>;
          arxiv_eprints?: Array<{ value?: string }>;
          preprint_date?: string;
          publication_info?: Array<{ year?: number; journal_title?: string; journal_volume?: string }>;
          keywords?: Array<{ value?: string }>;
          citation_count?: number;
        };
      }>;
    };
  };

  const rows = data.hits?.hits || [];
  const items: Article[] = rows.map((hit, idx) => {
    const md = hit.metadata || {};
    const idStr = String(hit.id || `${page}-${idx}`);
    const rawTitle = md.titles?.[0]?.title || `INSPIRE-HEP #${idStr}`;
    const rawAbs = md.abstracts?.[0]?.value || '';
    const desc = stripHtml(rawAbs) || 'Registro de física de altas energias indexado no INSPIRE-HEP.';
    const cleanDoi = md.dois?.[0]?.value?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim();
    const arxivId = md.arxiv_eprints?.[0]?.value?.trim();
    const pubInfo = md.publication_info?.[0];
    const dateStr = md.preprint_date || (pubInfo?.year ? `${pubInfo.year}-01-01` : hit.created || '');
    const parsedDate = dateStr ? new Date(dateStr) : null;
    const pubDate = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;
    const authors = (md.authors || [])
      .map((a) => a.full_name?.trim() || '')
      .filter(Boolean)
      .slice(0, 10);
    const keywords = (md.keywords || [])
      .map((k) => k.value?.trim() || '')
      .filter(Boolean)
      .slice(0, 6);
    const originalUrl = `https://inspirehep.net/literature/${encodeURIComponent(idStr)}`;
    const oaPdfUrl = arxivId ? `https://arxiv.org/pdf/${encodeURIComponent(arxivId)}` : undefined;

    return {
      id: `inspirehep:${idStr}`,
      uid: `inspirehep:${idStr}`,
      title: stripHtml(rawTitle),
      description: desc,
      content: `<p>${desc}</p>`,
      formattedContent: `<p>${desc}</p>`,
      originalUrl,
      oaPdfUrl,
      authors,
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords,
      doi: cleanDoi,
      journal: pubInfo?.journal_title || 'INSPIRE-HEP',
      volume: pubInfo?.journal_volume,
      citedByCount: md.citation_count || undefined,
      isExternal: true,
      sourceRepo: 'INSPIRE-HEP',
    };
  });

  return {
    items,
    totalCount: data.hits?.total || items.length,
    externalPortalUrl: `https://inspirehep.net/literature?q=${encodeURIComponent(q)}`,
  };
}

/**
 * Search CiNii Research (National Institute of Informatics, Japan)
 */
export async function searchCiniiWorks(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', sortBy = 'relevance', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const start = Math.max(1, (page - 1) * perPage + 1);

  const url = new URL('https://cir.nii.ac.jp/opensearch/all');
  url.searchParams.set('q', q);
  url.searchParams.set('format', 'json');
  url.searchParams.set('count', String(perPage));
  url.searchParams.set('start', String(start));
  if (sortBy === 'recent') {
    url.searchParams.set('sortorder', '0');
  }

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`CiNii error (${res.status})`);
  const data = (await res.json()) as {
    'opensearch:totalResults'?: number | string;
    items?: Array<{
      '@id'?: string;
      title?: string;
      link?: { '@id'?: string };
      'dc:creator'?: string[] | string;
      'dc:publisher'?: string[] | string;
      'dc:date'?: string;
      'prism:publicationName'?: string;
      'prism:volume'?: string;
      'prism:number'?: string;
      'prism:startingPage'?: string;
      'prism:endingPage'?: string;
      'prism:doi'?: string;
      description?: string;
    }>;
  };

  const rows = data.items || [];
  const items: Article[] = rows.map((entry, idx) => {
    const rawLink = entry.link?.['@id'] || entry['@id'] || '';
    const idStr = rawLink.split('/').filter(Boolean).pop() || `cinii-${page}-${idx}`;
    const creators = Array.isArray(entry['dc:creator'])
      ? entry['dc:creator']
      : entry['dc:creator']
        ? [entry['dc:creator']]
        : [];
    const pubName =
      entry['prism:publicationName'] ||
      (Array.isArray(entry['dc:publisher']) ? entry['dc:publisher'][0] : entry['dc:publisher']) ||
      'CiNii Research';
    const dateVal = entry['dc:date'] || '';
    const parsedDate = dateVal ? new Date(dateVal) : null;
    const pubDate = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;
    const desc =
      stripHtml(entry.description || '') || `Publicação acadêmica indexada no CiNii Research (${pubName}).`;
    const pages = entry['prism:startingPage']
      ? entry['prism:endingPage']
        ? `${entry['prism:startingPage']}-${entry['prism:endingPage']}`
        : entry['prism:startingPage']
      : undefined;
    const doi = entry['prism:doi']?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim();

    return {
      id: `cinii:${idStr}`,
      uid: `cinii:${idStr}`,
      title: stripHtml(entry.title || `CiNii #${idStr}`),
      description: desc,
      content: `<p>${desc}</p>`,
      formattedContent: `<p>${desc}</p>`,
      originalUrl: rawLink || 'https://cir.nii.ac.jp/',
      authors: creators.map((a) => stripHtml(a)).filter(Boolean),
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      doi,
      journal: pubName,
      volume: entry['prism:volume'],
      issue: entry['prism:number'],
      pages,
      isExternal: true,
      sourceRepo: 'CiNii Research',
    };
  });

  return {
    items,
    totalCount: Number(data['opensearch:totalResults'] || items.length),
    externalPortalUrl: `https://cir.nii.ac.jp/all?q=${encodeURIComponent(q)}`,
  };
}

/**
 * Search J-STAGE (Japan Science and Technology Agency) via Express XML proxy
 */
export async function searchJstageArticles(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const resp = await postProxyJson('/api/repos/jstage', { queryText: q, page, perPage }, 'J-STAGE');
  if (!resp) {
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: `https://www.jstage.jst.go.jp/result/global/-char/en?globalSearchKey=${encodeURIComponent(q)}`,
    };
  }
  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      doi?: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      journal: string;
      volume?: string;
      issue?: string;
      pages?: string;
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const desc = stripHtml(entry.summary || '');
    const parsed = entry.published ? new Date(entry.published) : null;
    const pubDate = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
    return {
      id: `jstage:${entry.id}`,
      uid: `jstage:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: desc ? `<p>${desc}</p>` : '',
      formattedContent: desc ? `<p>${desc}</p>` : '',
      originalUrl: entry.landingUrl,
      authors: entry.authors || [],
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      doi: entry.doi,
      journal: entry.journal || 'J-STAGE',
      volume: entry.volume,
      issue: entry.issue,
      pages: entry.pages,
      isExternal: true,
      sourceRepo: 'J-STAGE',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://www.jstage.jst.go.jp/result/global/-char/en?globalSearchKey=${encodeURIComponent(q)}`,
  };
}

/**
 * Search CEPAL / ECLAC Digital Repository (UN Latin America & Caribbean) via Express proxy
 */
export async function searchCepalWorks(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const resp = await postProxyJson('/api/repos/cepal', { queryText: q, page, perPage }, 'CEPAL');
  if (!resp) {
    return { items: [], totalCount: 0, externalPortalUrl: `https://repositorio.cepal.org/search?query=${encodeURIComponent(q)}` };
  }
  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      doi?: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      keywords?: string[];
      journal?: string;
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const desc = stripHtml(entry.summary || '') || 'Publicação oficial da CEPAL / ONU.';
    const parsed = entry.published ? new Date(entry.published) : null;
    const pubDate = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
    return {
      id: `cepal:${entry.id}`,
      uid: `cepal:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: `<p>${desc}</p>`,
      formattedContent: `<p>${desc}</p>`,
      originalUrl: entry.landingUrl,
      authors: entry.authors || [],
      students: [],
      type: 'cientifico',
      language: 'es-ES',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: entry.keywords,
      doi: entry.doi,
      journal: entry.journal || 'CEPAL / ONU',
      isExternal: true,
      sourceRepo: 'CEPAL / ONU',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://repositorio.cepal.org/search?query=${encodeURIComponent(q)}`,
  };
}

/**
 * Search UNESP Institutional Repository (Brazil) via Express proxy
 */
export async function searchUnespRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const resp = await postProxyJson('/api/repos/unesp', { queryText: q, page, perPage }, 'UNESP');
  if (!resp) {
    return { items: [], totalCount: 0, externalPortalUrl: `https://repositorio.unesp.br/search?query=${encodeURIComponent(q)}` };
  }
  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      doi?: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      keywords?: string[];
      journal?: string;
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const desc = stripHtml(entry.summary || '') || 'Trabalho acadêmico do Repositório Institucional UNESP.';
    const parsed = entry.published ? new Date(entry.published) : null;
    const pubDate = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
    return {
      id: `unesp:${entry.id}`,
      uid: `unesp:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: `<p>${desc}</p>`,
      formattedContent: `<p>${desc}</p>`,
      originalUrl: entry.landingUrl,
      authors: entry.authors || [],
      students: [],
      type: 'tese',
      language: 'pt-BR',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: entry.keywords,
      doi: entry.doi,
      journal: entry.journal || 'UNESP Repositório',
      isExternal: true,
      sourceRepo: 'UNESP Repositório',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://repositorio.unesp.br/search?query=${encodeURIComponent(q)}`,
  };
}

/**
 * Search NBER Working Papers (National Bureau of Economic Research) via Express proxy
 */
export async function searchNberPapers(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const resp = await postProxyJson('/api/repos/nber', { queryText: q, page, perPage }, 'NBER');
  if (!resp) {
    return { items: [], totalCount: 0, externalPortalUrl: `https://www.nber.org/papers?q=${encodeURIComponent(q)}` };
  }
  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      doi?: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      journal?: string;
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const desc = stripHtml(entry.summary || '') || 'Working paper de economia do National Bureau of Economic Research.';
    const parsed = entry.published ? new Date(entry.published) : null;
    const pubDate = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
    return {
      id: `nber:${entry.id}`,
      uid: `nber:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: `<p>${desc}</p>`,
      formattedContent: `<p>${desc}</p>`,
      originalUrl: entry.landingUrl,
      authors: entry.authors || [],
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      doi: entry.doi,
      journal: entry.journal || 'NBER Working Papers',
      isExternal: true,
      sourceRepo: 'NBER',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://www.nber.org/papers?q=${encodeURIComponent(q)}`,
  };
}

/**
 * Search CaltechDATA (California Institute of Technology) via Express proxy
 */
export async function searchCaltechData(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const resp = await postProxyJson('/api/repos/caltechdata', { queryText: q, page, perPage }, 'CaltechDATA');
  if (!resp) {
    return { items: [], totalCount: 0, externalPortalUrl: `https://data.caltech.edu/search?q=${encodeURIComponent(q)}` };
  }
  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      doi?: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      keywords?: string[];
      journal?: string;
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const desc = stripHtml(entry.summary || '') || 'Registro científico e conjunto de dados do CaltechDATA.';
    const parsed = entry.published ? new Date(entry.published) : null;
    const pubDate = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
    return {
      id: `caltechdata:${entry.id}`,
      uid: `caltechdata:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: `<p>${desc}</p>`,
      formattedContent: `<p>${desc}</p>`,
      originalUrl: entry.landingUrl,
      authors: entry.authors || [],
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: entry.keywords,
      doi: entry.doi,
      journal: entry.journal || 'CaltechDATA',
      isExternal: true,
      sourceRepo: 'CaltechDATA',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://data.caltech.edu/search?q=${encodeURIComponent(q)}`,
  };
}

/**
 * Search EUDAT B2SHARE (European Open Research Data) via Express proxy
 */
export async function searchB2ShareRecords(params: RepoSearchParams): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', page = 1, perPage = 10 } = params;
  const q = buildEffectiveQuery(queryText, scope);
  const resp = await postProxyJson('/api/repos/b2share', { queryText: q, page, perPage }, 'B2SHARE');
  if (!resp) {
    return { items: [], totalCount: 0, externalPortalUrl: `https://b2share.eudat.eu/search?q=${encodeURIComponent(q)}` };
  }
  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      doi?: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      keywords?: string[];
      journal?: string;
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const desc = stripHtml(entry.summary || '') || 'Conjunto de dados científicos compartilhado no EUDAT B2SHARE.';
    const parsed = entry.published ? new Date(entry.published) : null;
    const pubDate = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
    return {
      id: `b2share:${entry.id}`,
      uid: `b2share:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: `<p>${desc}</p>`,
      formattedContent: `<p>${desc}</p>`,
      originalUrl: entry.landingUrl,
      authors: entry.authors || [],
      students: [],
      type: 'cientifico',
      language: 'en-US',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: entry.keywords,
      doi: entry.doi,
      journal: entry.journal || 'EUDAT B2SHARE',
      isExternal: true,
      sourceRepo: 'EUDAT B2SHARE',
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: `https://b2share.eudat.eu/search?q=${encodeURIComponent(q)}`,
  };
}

async function searchGenericProxyRepo(
  params: RepoSearchParams,
  config: {
    endpoint: string;
    idPrefix: string;
    sourceRepo: string;
    defaultJournal: string;
    defaultDesc: string;
    defaultLanguage: Article['language'];
    defaultType: Article['type'];
    portalUrlBuilder: (q: string) => string;
  },
): Promise<RepoSearchResult> {
  const { queryText, scope = 'all', exactAuthor = false, page = 1, perPage = 10 } = params;
  const parsed = parseScholarQuery(queryText);
  const effectiveScope: SearchField =
    scope !== 'all'
      ? scope
      : parsed.authorTerms.length > 0 && !parsed.cleanFreeText && parsed.titleTerms.length === 0
        ? 'author'
        : scope;
  const hasQuotedAuthor = /author:\s*"[^"]+"/i.test(queryText);
  const effectiveExactAuthor = Boolean(exactAuthor || hasQuotedAuthor);
  const q =
    effectiveScope === 'author' && parsed.authorTerms.length > 0
      ? parsed.authorTerms.join(' ').trim()
      : queryText.trim()
        ? buildEffectiveQuery(queryText, effectiveScope)
        : '';
  const backendAvailable = await hasBackendProxy();
  if (!backendAvailable) {
    if (hasStaticDirectFallback(config.endpoint)) {
      const fb = await runStaticDirectFallback(config.endpoint, q, page, perPage);
      if (fb) {
        return {
          items: mapFallbackItemsToArticles(fb, config),
          totalCount: fb.totalCount,
          externalPortalUrl: config.portalUrlBuilder(q),
        };
      }
    }
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: config.portalUrlBuilder(q),
    };
  }
  const resp = await fetchWithTimeout(
    apiUrl(config.endpoint),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        queryText: q,
        scope: effectiveScope,
        exactAuthor: effectiveExactAuthor,
        page,
        perPage,
      }),
    },
    25_000,
  );
  if (isMissingBackendResponse(resp)) {
    return {
      items: [],
      totalCount: 0,
      externalPortalUrl: config.portalUrlBuilder(q),
    };
  }
  if (!resp.ok) throw new Error(`${config.sourceRepo} proxy error (${resp.status})`);
  const data = (await resp.json()) as {
    totalCount?: number;
    items?: Array<{
      id: string;
      doi?: string;
      title: string;
      summary: string;
      authors: string[];
      published: string;
      landingUrl: string;
      keywords?: string[];
      journal?: string;
    }>;
  };

  const items: Article[] = (data.items || []).map((entry) => {
    const desc = stripHtml(entry.summary || '') || config.defaultDesc;
    const parsed = entry.published ? new Date(entry.published) : null;
    const pubDate = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
    return {
      id: `${config.idPrefix}:${entry.id}`,
      uid: `${config.idPrefix}:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: `<p>${desc}</p>`,
      formattedContent: `<p>${desc}</p>`,
      originalUrl: entry.landingUrl,
      authors: entry.authors || [],
      students: [],
      type: config.defaultType,
      language: config.defaultLanguage,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: entry.keywords,
      doi: entry.doi,
      journal: entry.journal || config.defaultJournal,
      isExternal: true,
      sourceRepo: config.sourceRepo,
    };
  });

  return {
    items,
    totalCount: data.totalCount || items.length,
    externalPortalUrl: config.portalUrlBuilder(q),
  };
}

export async function searchUfmgRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufmg',
    idPrefix: 'ufmg',
    sourceRepo: 'UFMG Repositório',
    defaultJournal: 'UFMG Repositório',
    defaultDesc: 'Trabalho acadêmico do Repositório Institucional da UFMG.',
    defaultLanguage: 'pt-BR',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://repositorio.ufmg.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfbaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufba',
    idPrefix: 'ufba',
    sourceRepo: 'UFBA Repositório',
    defaultJournal: 'UFBA Repositório',
    defaultDesc: 'Produção acadêmica do Repositório Institucional da UFBA.',
    defaultLanguage: 'pt-BR',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://repositorio.ufba.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIpeaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ipea',
    idPrefix: 'ipea',
    sourceRepo: 'IPEA',
    defaultJournal: 'IPEA Repositório',
    defaultDesc: 'Estudo técnico e econômico do Instituto de Pesquisa Econômica Aplicada.',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ipea.gov.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchConicetDigital(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/conicet',
    idPrefix: 'conicet',
    sourceRepo: 'CONICET Digital',
    defaultJournal: 'CONICET Digital',
    defaultDesc: 'Publicação científica do Repositório Institucional CONICET (Argentina).',
    defaultLanguage: 'es-ES',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ri.conicet.gov.ar/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchBorealisDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/borealis',
    idPrefix: 'borealis',
    sourceRepo: 'Borealis (Canadá)',
    defaultJournal: 'Borealis Dataverse',
    defaultDesc: 'Conjunto de dados acadêmicos do repositório canadense Borealis.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://borealisdata.ca/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDataverseNl(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dataversenl',
    idPrefix: 'dataversenl',
    sourceRepo: 'DataverseNL',
    defaultJournal: 'DataverseNL',
    defaultDesc: 'Dados científicos de universidades dos Países Baixos via DataverseNL.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dataverse.nl/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchHeiData(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/heidata',
    idPrefix: 'heidata',
    sourceRepo: 'heiDATA',
    defaultJournal: 'heiDATA / Heidelberg',
    defaultDesc: 'Registro de pesquisa e dados abertos da Universidade de Heidelberg.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://heidata.uni-heidelberg.de/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchTuWienData(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/tuwien',
    idPrefix: 'tuwien',
    sourceRepo: 'TU Wien Data',
    defaultJournal: 'TU Wien Research Data',
    defaultDesc: 'Publicação e conjunto de dados da Technische Universität Wien.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://researchdata.tuwien.ac.at/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUportoRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uporto',
    idPrefix: 'uporto',
    sourceRepo: 'UPorto',
    defaultJournal: 'UPorto Repositório Aberto',
    defaultDesc: 'Artigo ou tese do Repositório Aberto da Universidade do Porto.',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio-aberto.up.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCernOpenData(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cernopendata',
    idPrefix: 'cernopendata',
    sourceRepo: 'CERN Open Data',
    defaultJournal: 'CERN Open Data Portal',
    defaultDesc: 'Registro científico aberto dos experimentos do CERN.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://opendata.cern.ch/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUfrjPantheon(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufrj',
    idPrefix: 'ufrj',
    sourceRepo: 'UFRJ Pantheon',
    defaultJournal: 'UFRJ Pantheon',
    defaultDesc: 'Trabalho acadêmico do Repositório Institucional Pantheon (UFRJ).',
    defaultLanguage: 'pt-BR',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://pantheon.ufrj.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfuRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufu',
    idPrefix: 'ufu',
    sourceRepo: 'UFU Repositório',
    defaultJournal: 'UFU Repositório',
    defaultDesc: 'Trabalho acadêmico do Repositório Institucional da UFU.',
    defaultLanguage: 'pt-BR',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://repositorio.ufu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUflaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufla',
    idPrefix: 'ufla',
    sourceRepo: 'UFLA Repositório',
    defaultJournal: 'UFLA Repositório',
    defaultDesc: 'Trabalho acadêmico do Repositório Institucional da UFLA.',
    defaultLanguage: 'pt-BR',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://repositorio.ufla.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfesRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufes',
    idPrefix: 'ufes',
    sourceRepo: 'UFES Repositório',
    defaultJournal: 'UFES Repositório',
    defaultDesc: 'Trabalho acadêmico do Repositório Institucional da UFES.',
    defaultLanguage: 'pt-BR',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://repositorio.ufes.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUniandesRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniandes',
    idPrefix: 'uniandes',
    sourceRepo: 'Uniandes Séneca',
    defaultJournal: 'Universidad de los Andes',
    defaultDesc: 'Publicação acadêmica do Repositório Séneca (Uniandes).',
    defaultLanguage: 'es-ES',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.uniandes.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchPucpRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/pucp',
    idPrefix: 'pucp',
    sourceRepo: 'PUCP Repositório',
    defaultJournal: 'PUCP Repositório',
    defaultDesc: 'Publicação acadêmica da Pontificia Universidad Católica del Perú.',
    defaultLanguage: 'es-ES',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.pucp.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchNorthwesternPrism(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/northwestern',
    idPrefix: 'northwestern',
    sourceRepo: 'Northwestern Prism',
    defaultJournal: 'Northwestern University Prism',
    defaultDesc: 'Registro científico aberto da Northwestern University.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://prism.northwestern.edu/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchNyuUltraViolet(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nyu',
    idPrefix: 'nyu',
    sourceRepo: 'NYU UltraViolet',
    defaultJournal: 'NYU UltraViolet',
    defaultDesc: 'Registro acadêmico aberto da New York University.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ultraviolet.library.nyu.edu/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUlisboaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ulisboa',
    idPrefix: 'ulisboa',
    sourceRepo: 'ULisboa',
    defaultJournal: 'ULisboa Repositório',
    defaultDesc: 'Artigo ou tese do Repositório da Universidade de Lisboa.',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ulisboa.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpvRiuNet(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/upv',
    idPrefix: 'upv',
    sourceRepo: 'UPV RiuNet',
    defaultJournal: 'UPV RiuNet',
    defaultDesc: 'Publicação acadêmica da Universitat Politècnica de València.',
    defaultLanguage: 'es-ES',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://riunet.upv.es/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIscteRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/iscte',
    idPrefix: 'iscte',
    sourceRepo: 'ISCTE-IUL',
    defaultJournal: 'ISCTE-IUL Repositório',
    defaultDesc: 'Publicação científica do Instituto Universitário de Lisboa.',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.iscte-iul.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfscarRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufscar',
    idPrefix: 'ufscar',
    sourceRepo: 'UFSCar Repositório',
    defaultJournal: 'UFSCar Repositório',
    defaultDesc: 'Trabalho acadêmico do Repositório Institucional da UFSCar.',
    defaultLanguage: 'pt-BR',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://repositorio.ufscar.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfjfRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufjf',
    idPrefix: 'ufjf',
    sourceRepo: 'UFJF Repositório',
    defaultJournal: 'UFJF Repositório',
    defaultDesc: 'Trabalho acadêmico do Repositório Institucional da UFJF.',
    defaultLanguage: 'pt-BR',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://repositorio.ufjf.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUdelarColibri(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udelar',
    idPrefix: 'udelar',
    sourceRepo: 'UdelaR Colibrí',
    defaultJournal: 'Universidad de la República',
    defaultDesc: 'Publicação acadêmica do Repositório Colibrí (UdelaR, Uruguai).',
    defaultLanguage: 'es-ES',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://www.colibri.udelar.edu.uy/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCsucDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/csuc',
    idPrefix: 'csuc',
    sourceRepo: 'CORA / CSUC',
    defaultJournal: 'CORA / CSUC Catalunya',
    defaultDesc: 'Conjunto de dados científicos das universidades da Catalunha.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dataverse.csuc.cat/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchQdrSyracuse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/qdr',
    idPrefix: 'qdr',
    sourceRepo: 'QDR Syracuse',
    defaultJournal: 'Qualitative Data Repository',
    defaultDesc: 'Dados qualitativos de pesquisa da Syracuse University.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://data.qdr.syr.edu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchTuGrazRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/tugraz',
    idPrefix: 'tugraz',
    sourceRepo: 'TU Graz',
    defaultJournal: 'TU Graz Repository',
    defaultDesc: 'Publicação e conjunto de dados da Graz University of Technology.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.tugraz.at/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchFauOpenRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fau',
    idPrefix: 'fau',
    sourceRepo: 'FAU OPEN',
    defaultJournal: 'FAU OPEN (Erlangen-Nürnberg)',
    defaultDesc: 'Artigo ou tese do repositório aberto da Friedrich-Alexander-Universität.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://open.fau.de/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfamRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufam',
    idPrefix: 'ufam',
    sourceRepo: 'UFAM TEDE',
    defaultJournal: 'UFAM TEDE',
    defaultDesc: 'Dissertação ou tese da Universidade Federal do Amazonas (UFAM).',
    defaultLanguage: 'pt-BR',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://tede.ufam.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfmsRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufms',
    idPrefix: 'ufms',
    sourceRepo: 'UFMS Repositório',
    defaultJournal: 'UFMS Repositório',
    defaultDesc: 'Trabalho acadêmico do Repositório Institucional da UFMS.',
    defaultLanguage: 'pt-BR',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://repositorio.ufms.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfpaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufpa',
    idPrefix: 'ufpa',
    sourceRepo: 'UFPA Repositório',
    defaultJournal: 'UFPA Repositório',
    defaultDesc: 'Trabalho acadêmico do Repositório Institucional da UFPA.',
    defaultLanguage: 'pt-BR',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://repositorio.ufpa.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchFurgRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/furg',
    idPrefix: 'furg',
    sourceRepo: 'FURG Repositório',
    defaultJournal: 'FURG Repositório',
    defaultDesc: 'Produção acadêmica da Universidade Federal do Rio Grande (FURG).',
    defaultLanguage: 'pt-BR',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://repositorio.furg.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchDarusStuttgart(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/darus',
    idPrefix: 'darus',
    sourceRepo: 'DaRUS',
    defaultJournal: 'DaRUS / Univ. Stuttgart',
    defaultDesc: 'Dados científicos abertos da Universidade de Stuttgart (Alemanha).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://darus.uni-stuttgart.de/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDataverseNo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dataverseno',
    idPrefix: 'dataverseno',
    sourceRepo: 'DataverseNO',
    defaultJournal: 'DataverseNO',
    defaultDesc: 'Conjunto de dados científicos abertos da infraestrutura DataverseNO (Noruega).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dataverse.no/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUnimiDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unimi',
    idPrefix: 'unimi',
    sourceRepo: 'UniMi Dataverse',
    defaultJournal: 'UniMi / Milão',
    defaultDesc: 'Dados de pesquisa científica da Università degli Studi di Milano (Itália).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dataverse.unimi.it/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUfvLocus(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufv',
    idPrefix: 'ufv',
    sourceRepo: 'UFV Locus',
    defaultJournal: 'Locus / Univ. Federal de Viçosa',
    defaultDesc: 'Produção científica, teses e dissertações da Universidade Federal de Viçosa (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://locus.ufv.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchRcaapComum(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/rcaap',
    idPrefix: 'rcaap',
    sourceRepo: 'RCAAP Comum',
    defaultJournal: 'RCAAP / Repositório Comum',
    defaultDesc: 'Produção científica em acesso aberto das instituições integradas ao RCAAP (Portugal).',
    defaultLanguage: 'pt-PT',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://comum.rcaap.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUacRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uac',
    idPrefix: 'uac',
    sourceRepo: 'UAc Repositório',
    defaultJournal: 'Repositório Univ. dos Açores',
    defaultDesc: 'Publicações científicas e teses da Universidade dos Açores (Portugal).',
    defaultLanguage: 'pt-PT',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.uac.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUtadRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/utad',
    idPrefix: 'utad',
    sourceRepo: 'UTAD Repositório',
    defaultJournal: 'Repositório UTAD',
    defaultDesc: 'Produção acadêmica e científica da Univ. de Trás-os-Montes e Alto Douro (Portugal).',
    defaultLanguage: 'pt-PT',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.utad.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchOsuKnowledgeBank(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/osu',
    idPrefix: 'osu',
    sourceRepo: 'Ohio State Knowledge Bank',
    defaultJournal: 'The Ohio State University',
    defaultDesc: 'Artigos, periódicos e coleções digitais abertas da Ohio State University (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://kb.osu.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUvaLibraData(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uva',
    idPrefix: 'uva',
    sourceRepo: 'UVA LibraData',
    defaultJournal: 'LibraData / Univ. of Virginia',
    defaultDesc: 'Conjuntos de dados científicos da University of Virginia (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dataverse.lib.virginia.edu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchAussdaArchive(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/aussda',
    idPrefix: 'aussda',
    sourceRepo: 'AUSSDA',
    defaultJournal: 'AUSSDA / Áustria',
    defaultDesc: 'Dados abertos de pesquisa em ciências sociais do arquivo austríaco AUSSDA.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://data.aussda.at/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchFzJuelichData(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fzjuelich',
    idPrefix: 'fzjuelich',
    sourceRepo: 'Jülich DATA',
    defaultJournal: 'Forschungszentrum Jülich',
    defaultDesc: 'Dados científicos de energia, física e computação do Forschungszentrum Jülich (Alemanha).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://data.fz-juelich.de/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchCrossdaArchive(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/crossda',
    idPrefix: 'crossda',
    sourceRepo: 'CROSSDA',
    defaultJournal: 'CROSSDA / Croácia',
    defaultDesc: 'Arquivo nacional croata de dados em ciências sociais em acesso aberto.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://data.crossda.hr/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchPkuOpenData(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/pku',
    idPrefix: 'pku',
    sourceRepo: 'PKU Open Data',
    defaultJournal: 'Peking University Open Data',
    defaultDesc: 'Dados científicos abertos da Universidade de Pequim (China).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://opendata.pku.edu.cn/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchIfmgRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifmg',
    idPrefix: 'ifmg',
    sourceRepo: 'IFMG Repositório',
    defaultJournal: 'Repositório IFMG',
    defaultDesc: 'Produção acadêmica e científica do Instituto Federal de Minas Gerais (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ifmg.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIplRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ipl',
    idPrefix: 'ipl',
    sourceRepo: 'IPL Repositório',
    defaultJournal: 'Repositório Politécnico de Lisboa',
    defaultDesc: 'Publicações científicas do Instituto Politécnico de Lisboa (Portugal).',
    defaultLanguage: 'pt-PT',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ipl.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIpbRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ipb',
    idPrefix: 'ipb',
    sourceRepo: 'IPB Biblioteca Digital',
    defaultJournal: 'Biblioteca Digital IPB',
    defaultDesc: 'Acervo científico do Instituto Politécnico de Bragança (Portugal).',
    defaultLanguage: 'pt-PT',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://bibliotecadigital.ipb.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchOkrRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/okr',
    idPrefix: 'okr',
    sourceRepo: 'Open Knowledge Repository',
    defaultJournal: 'World Bank Open Knowledge',
    defaultDesc: 'Livros, artigos e relatórios científicos em acesso aberto do Open Knowledge Repository (Banco Mundial).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://openknowledge.worldbank.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUottawaResearch(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uottawa',
    idPrefix: 'uottawa',
    sourceRepo: 'uO Research',
    defaultJournal: 'University of Ottawa',
    defaultDesc: 'Pesquisas científicas, teses e artigos da University of Ottawa (Canadá).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ruor.uottawa.ca/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAucklandResearch(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/auckland',
    idPrefix: 'auckland',
    sourceRepo: 'ResearchSpace Auckland',
    defaultJournal: 'University of Auckland',
    defaultDesc: 'Acervo aberto de pesquisas e teses da University of Auckland (Nova Zelândia).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://researchspace.auckland.ac.nz/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUbDiposit(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ub',
    idPrefix: 'ub',
    sourceRepo: 'Dipòsit UB',
    defaultJournal: 'Universitat de Barcelona',
    defaultDesc: 'Artigos e teses em acesso aberto da Universitat de Barcelona (Espanha).',
    defaultLanguage: 'es-ES',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://diposit.ub.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUsIdus(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/us',
    idPrefix: 'us',
    sourceRepo: 'idUS Sevilla',
    defaultJournal: 'Universidad de Sevilla',
    defaultDesc: 'Depósito de investigação científica da Universidad de Sevilla (Espanha).',
    defaultLanguage: 'es-ES',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://idus.us.es/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAsuDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/asu',
    idPrefix: 'asu',
    sourceRepo: 'ASU Dataverse',
    defaultJournal: 'Arizona State University',
    defaultDesc: 'Conjuntos de dados científicos da Arizona State University (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dataverse.asu.edu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchFiuDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fiu',
    idPrefix: 'fiu',
    sourceRepo: 'FIU Dataverse',
    defaultJournal: 'Florida International University',
    defaultDesc: 'Dados científicos abertos da Florida International University (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dataverse.fiu.edu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchPennCommons(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/penn',
    idPrefix: 'penn',
    sourceRepo: 'Penn ScholarlyCommons',
    defaultJournal: 'University of Pennsylvania',
    defaultDesc: 'Artigos, working papers e teses em acesso aberto da University of Pennsylvania (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.upenn.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchVTechWorks(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/vt',
    idPrefix: 'vt',
    sourceRepo: 'VTechWorks',
    defaultJournal: 'Virginia Tech',
    defaultDesc: 'Pesquisas em engenharia, computação e ciências da Virginia Tech (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://vtechworks.lib.vt.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUdelDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udel',
    idPrefix: 'udel',
    sourceRepo: 'UD Dataverse',
    defaultJournal: 'University of Delaware',
    defaultDesc: 'Conjuntos de dados científicos da University of Delaware (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dataverse.udel.edu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchNusScholarBank(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nus',
    idPrefix: 'nus',
    sourceRepo: 'ScholarBank@NUS',
    defaultJournal: 'National University of Singapore',
    defaultDesc: 'Artigos e teses abertas da National University of Singapore (Singapura).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://scholarbank.nus.edu.sg/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpPretoria(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/upza',
    idPrefix: 'upza',
    sourceRepo: 'UPSpace Pretoria',
    defaultJournal: 'University of Pretoria',
    defaultDesc: 'Publicações científicas da University of Pretoria (África do Sul).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.up.ac.za/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchDutOpenScholar(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dut',
    idPrefix: 'dut',
    sourceRepo: 'OpenScholar DUT',
    defaultJournal: 'Durban University of Technology',
    defaultDesc: 'Artigos e teses abertas da Durban University of Technology (África do Sul).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://openscholar.dut.ac.za/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUiIbadan(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uibadan',
    idPrefix: 'uibadan',
    sourceRepo: 'UI Repository',
    defaultJournal: 'University of Ibadan',
    defaultDesc: 'Produção acadêmica e científica da University of Ibadan (Nigéria).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.ui.edu.ng/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIfbaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifba',
    idPrefix: 'ifba',
    sourceRepo: 'IFBA Repositório',
    defaultJournal: 'Repositório IFBA',
    defaultDesc: 'Produção acadêmica e científica do Instituto Federal da Bahia (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ifba.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfcaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufca',
    idPrefix: 'ufca',
    sourceRepo: 'UFCA Repositório',
    defaultJournal: 'Repositório UFCA',
    defaultDesc: 'Produção acadêmica e científica da Universidade Federal do Cariri (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ufca.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIsmtRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ismt',
    idPrefix: 'ismt',
    sourceRepo: 'ISMT Repositório',
    defaultJournal: 'Instituto Superior Miguel Torga',
    defaultDesc: 'Dissertações e artigos do Instituto Superior Miguel Torga (Coimbra, Portugal).',
    defaultLanguage: 'pt-PT',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ismt.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchYaleDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/yale',
    idPrefix: 'yale',
    sourceRepo: 'Yale Dataverse',
    defaultJournal: 'Yale University',
    defaultDesc: 'Conjuntos de dados científicos abertos da Yale University (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dataverse.yale.edu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDartmouthDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dartmouth',
    idPrefix: 'dartmouth',
    sourceRepo: 'Dartmouth Dataverse',
    defaultJournal: 'Dartmouth College',
    defaultDesc: 'Dados científicos de pesquisa do Dartmouth College (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dataverse.dartmouth.edu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUoregonBank(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uoregon',
    idPrefix: 'uoregon',
    sourceRepo: 'Scholars\' Bank Oregon',
    defaultJournal: 'University of Oregon',
    defaultDesc: 'Publicações e teses em acesso aberto da University of Oregon (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://scholarsbank.uoregon.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnbCaDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unbca',
    idPrefix: 'unbca',
    sourceRepo: 'UNB Dataverse',
    defaultJournal: 'University of New Brunswick',
    defaultDesc: 'Dados científicos abertos da University of New Brunswick (Canadá).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dataverse.lib.unb.ca/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchGupeaGothenburg(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gupea',
    idPrefix: 'gupea',
    sourceRepo: 'GUPEA Gothenburg',
    defaultJournal: 'University of Gothenburg',
    defaultDesc: 'Publicações e teses abertas da University of Gothenburg (Suécia).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://gupea.ub.gu.se/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcpRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucp',
    idPrefix: 'ucp',
    sourceRepo: 'UCP Repositório',
    defaultJournal: 'Universidade Católica Portuguesa',
    defaultDesc: 'Artigos, livros e dissertações da Universidade Católica Portuguesa (Portugal).',
    defaultLanguage: 'pt-PT',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ucp.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUalgSapientia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ualg',
    idPrefix: 'ualg',
    sourceRepo: 'Sapientia UAlg',
    defaultJournal: 'Universidade do Algarve',
    defaultDesc: 'Produção científica e teses da Universidade do Algarve (Portugal).',
    defaultLanguage: 'pt-PT',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://sapientia.ualg.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUtpPanama(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/utppa',
    idPrefix: 'utppa',
    sourceRepo: 'RIDDA2 UTP',
    defaultJournal: 'Universidad Tecnológica de Panamá',
    defaultDesc: 'Acervo científico e técnico da Universidad Tecnológica de Panamá (Panamá).',
    defaultLanguage: 'es-ES',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ridda2.utp.ac.pa/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnipampaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unipampa',
    idPrefix: 'unipampa',
    sourceRepo: 'UNIPAMPA Repositório',
    defaultJournal: 'UNIPAMPA',
    defaultDesc: 'Artigos, teses e dissertações da Universidade Federal do Pampa (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.unipampa.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnilaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unila',
    idPrefix: 'unila',
    sourceRepo: 'UNILA DSpace',
    defaultJournal: 'UNILA',
    defaultDesc: 'Publicações e pesquisas da Univ. Federal da Integração Latino-Americana (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dspace.unila.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAdelaideLibrary(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/adelaide',
    idPrefix: 'adelaide',
    sourceRepo: 'Adelaide Digital Library',
    defaultJournal: 'University of Adelaide',
    defaultDesc: 'Publicações científicas e teses da University of Adelaide (Austrália).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://digital.library.adelaide.edu.au/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUmassScholarWorks(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/umass',
    idPrefix: 'umass',
    sourceRepo: 'ScholarWorks@UMass',
    defaultJournal: 'UMass Amherst',
    defaultDesc: 'Artigos e teses abertas da University of Massachusetts Amherst (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://scholarworks.umass.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchWisconsinMinds(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/wisc',
    idPrefix: 'wisc',
    sourceRepo: 'MINDS@UW',
    defaultJournal: 'University of Wisconsin',
    defaultDesc: 'Acervo aberto de pesquisas da University of Wisconsin System (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://minds.wisconsin.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcdRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucd',
    idPrefix: 'ucd',
    sourceRepo: 'UCD Research Repository',
    defaultJournal: 'University College Dublin',
    defaultDesc: 'Publicações científicas abertas do University College Dublin (Irlanda).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://researchrepository.ucd.ie/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUccCora(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucc',
    idPrefix: 'ucc',
    sourceRepo: 'CORA Cork',
    defaultJournal: 'University College Cork',
    defaultDesc: 'Cork Open Research Archive do University College Cork (Irlanda).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://cora.ucc.ie/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchManitobaMspace(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/manitoba',
    idPrefix: 'manitoba',
    sourceRepo: 'MSpace Manitoba',
    defaultJournal: 'University of Manitoba',
    defaultDesc: 'Teses, dissertações e artigos abertos da University of Manitoba (Canadá).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://mspace.lib.umanitoba.ca/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUwcEtd(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uwc',
    idPrefix: 'uwc',
    sourceRepo: 'UWC ETD',
    defaultJournal: 'University of the Western Cape',
    defaultDesc: 'Teses e dissertações abertas da University of the Western Cape (África do Sul).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://etd.uwc.ac.za/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUmaDigituma(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uma',
    idPrefix: 'uma',
    sourceRepo: 'DigitUMa Madeira',
    defaultJournal: 'Universidade da Madeira',
    defaultDesc: 'Repositório científico digital da Universidade da Madeira (Portugal).',
    defaultLanguage: 'pt-PT',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://digituma.uma.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIpcbRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ipcb',
    idPrefix: 'ipcb',
    sourceRepo: 'IPCB Repositório',
    defaultJournal: 'Politécnico de Castelo Branco',
    defaultDesc: 'Publicações científicas do Instituto Politécnico de Castelo Branco (Portugal).',
    defaultLanguage: 'pt-PT',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ipcb.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIfbRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifb',
    idPrefix: 'ifb',
    sourceRepo: 'IFB Repositório',
    defaultJournal: 'Instituto Federal de Brasília',
    defaultDesc: 'Produção acadêmica e científica do Instituto Federal de Brasília (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ifb.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUmnConservancy(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/umn',
    idPrefix: 'umn',
    sourceRepo: 'Digital Conservancy Minnesota',
    defaultJournal: 'University of Minnesota',
    defaultDesc: 'Artigos, teses e coleções científicas abertas da University of Minnesota (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://conservancy.umn.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIuIndyScholarWorks(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/iuindy',
    idPrefix: 'iuindy',
    sourceRepo: 'IU Indianapolis ScholarWorks',
    defaultJournal: 'IU Indianapolis',
    defaultDesc: 'Pesquisas em saúde, medicina, ciência e tecnologia da Indiana University Indianapolis (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://scholarworks.indianapolis.iu.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchComillasRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/comillas',
    idPrefix: 'comillas',
    sourceRepo: 'Comillas Repositório',
    defaultJournal: 'Universidad Pontificia Comillas',
    defaultDesc: 'Artigos, dissertações e teses da Universidad Pontificia Comillas (Madri, Espanha).',
    defaultLanguage: 'es-ES',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.comillas.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUdSpaceRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udspace',
    idPrefix: 'udspace',
    sourceRepo: 'UDSpace Delaware',
    defaultJournal: 'University of Delaware',
    defaultDesc: 'Teses, dissertações e artigos em acesso aberto da University of Delaware (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://udspace.udel.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchTempleScholarShare(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/temple',
    idPrefix: 'temple',
    sourceRepo: 'Temple ScholarShare',
    defaultJournal: 'Temple University',
    defaultDesc: 'Publicações científicas e teses abertas da Temple University (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://scholarshare.temple.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchTuDortmundEldorado(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/tudortmund',
    idPrefix: 'tudortmund',
    sourceRepo: 'Eldorado TU Dortmund',
    defaultJournal: 'TU Dortmund',
    defaultDesc: 'Publicações científicas abertas da Technische Universität Dortmund (Alemanha).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://eldorado.tu-dortmund.de/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchGmuDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gmu',
    idPrefix: 'gmu',
    sourceRepo: 'Mason Dataverse',
    defaultJournal: 'George Mason University',
    defaultDesc: 'Dados científicos de pesquisa da George Mason University (EUA).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dataverse.orc.gmu.edu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchIpbejaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ipbeja',
    idPrefix: 'ipbeja',
    sourceRepo: 'IPBeja Repositório',
    defaultJournal: 'Politécnico de Beja',
    defaultDesc: 'Produção acadêmica e científica do Instituto Politécnico de Beja (Portugal).',
    defaultLanguage: 'pt-PT',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ipbeja.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfersaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufersa',
    idPrefix: 'ufersa',
    sourceRepo: 'UFERSA Repositório',
    defaultJournal: 'UFERSA',
    defaultDesc: 'Artigos e teses da Universidade Federal Rural do Semi-Árido (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ufersa.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUepgRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uepg',
    idPrefix: 'uepg',
    sourceRepo: 'RI UEPG',
    defaultJournal: 'Univ. Estadual de Ponta Grossa',
    defaultDesc: 'Produção científica e dissertações da Univ. Estadual de Ponta Grossa (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ri.uepg.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIfscRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsc',
    idPrefix: 'ifsc',
    sourceRepo: 'IFSC Repositório',
    defaultJournal: 'Instituto Federal de Santa Catarina',
    defaultDesc: 'Artigos, dissertações e projetos científicos do IFSC (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ifsc.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIfceRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifce',
    idPrefix: 'ifce',
    sourceRepo: 'IFCE Repositório',
    defaultJournal: 'Instituto Federal do Ceará',
    defaultDesc: 'Produção científica e tecnológica do Instituto Federal do Ceará (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ifce.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchDansArchaeology(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dansarch',
    idPrefix: 'dansarch',
    sourceRepo: 'DANS Archaeology',
    defaultJournal: 'DANS Data Station Archaeology',
    defaultDesc: 'Dados científicos de arqueologia e patrimônio da infraestrutura DANS (Holanda).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://archaeology.datastations.nl/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDansSsh(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dansssh',
    idPrefix: 'dansssh',
    sourceRepo: 'DANS Social Sciences',
    defaultJournal: 'DANS Data Station SSH',
    defaultDesc: 'Dados de pesquisa em ciências sociais e humanidades (DANS-KNAW, Holanda).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ssh.datastations.nl/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDansLifeSciences(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/danslife',
    idPrefix: 'danslife',
    sourceRepo: 'DANS Life Sciences',
    defaultJournal: 'DANS Data Station Life Sciences',
    defaultDesc: 'Dados científicos em ciências da vida, biologia e saúde (DANS-KNAW, Holanda).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://lifesciences.datastations.nl/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDansPhysicalTech(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dansphys',
    idPrefix: 'dansphys',
    sourceRepo: 'DANS Physical & Tech',
    defaultJournal: 'DANS Physical & Technical Sciences',
    defaultDesc: 'Dados abertos em física, química e engenharia (DANS-KNAW, Holanda).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://phys-techsciences.datastations.nl/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchMainzOpenScience(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/mainz',
    idPrefix: 'mainz',
    sourceRepo: 'Gutenberg Open Science',
    defaultJournal: 'Johannes Gutenberg-Universität Mainz',
    defaultDesc: 'Publicações e teses em acesso aberto da Universidade de Mainz (Alemanha).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://openscience.ub.uni-mainz.de/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchGiessenJlupub(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/giessen',
    idPrefix: 'giessen',
    sourceRepo: 'JLUpub Giessen',
    defaultJournal: 'Justus-Liebig-Universität Gießen',
    defaultDesc: 'Artigos e teses científicas da Universidade de Giessen (Alemanha).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://jlupub.ub.uni-giessen.de/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIpvRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ipv',
    idPrefix: 'ipv',
    sourceRepo: 'IPV Repositório',
    defaultJournal: 'Politécnico de Viseu',
    defaultDesc: 'Dissertações e artigos científicos do Instituto Politécnico de Viseu (Portugal).',
    defaultLanguage: 'pt-PT',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ipv.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchPucpDatos(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/pucpdatos',
    idPrefix: 'pucpdatos',
    sourceRepo: 'PUCP Datos',
    defaultJournal: 'PUCP Datos / Peru',
    defaultDesc: 'Dados científicos de pesquisa da Pontificia Universidad Católica del Perú.',
    defaultLanguage: 'es-ES',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://datos.pucp.edu.pe/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchIfapRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifap',
    idPrefix: 'ifap',
    sourceRepo: 'IFAP Repositório',
    defaultJournal: 'Instituto Federal do Amapá',
    defaultDesc: 'Produção acadêmica e científica do Instituto Federal do Amapá (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ifap.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIfmsRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifms',
    idPrefix: 'ifms',
    sourceRepo: 'IFMS Repositório',
    defaultJournal: 'IFMS',
    defaultDesc: 'Produção científica do Instituto Federal de Mato Grosso do Sul (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ifms.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnibasEdoc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unibas',
    idPrefix: 'unibas',
    sourceRepo: 'edoc.unibas.ch (Basel)',
    defaultJournal: 'Universität Basel',
    defaultDesc: 'Repositório institucional em acesso aberto da Universidade de Basel (Suíça).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://edoc.unibas.ch/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpcCommons(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/upc',
    idPrefix: 'upc',
    sourceRepo: 'UPCommons UPC',
    defaultJournal: 'Universitat Politècnica de Catalunya',
    defaultDesc: 'Repositório científico da Universitat Politècnica de Catalunya (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://upcommons.upc.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcalgaryPrism(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucalgary',
    idPrefix: 'ucalgary',
    sourceRepo: 'PRISM UCalgary',
    defaultJournal: 'University of Calgary',
    defaultDesc: 'Repositório institucional PRISM da University of Calgary (Canadá).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://prism.ucalgary.ca/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchWitsWiredspace(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/wits',
    idPrefix: 'wits',
    sourceRepo: 'WIReDSpace Wits',
    defaultJournal: 'University of the Witwatersrand',
    defaultDesc: 'Repositório institucional WIReDSpace da University of the Witwatersrand (África do Sul).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://wiredspace.wits.ac.za/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchDalhousieDalspace(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dalhousie',
    idPrefix: 'dalhousie',
    sourceRepo: 'DalSpace Dalhousie',
    defaultJournal: 'Dalhousie University',
    defaultDesc: 'Repositório institucional DalSpace da Dalhousie University (Canadá).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dalspace.library.dal.ca/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchJaverianaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/javeriana',
    idPrefix: 'javeriana',
    sourceRepo: 'Javeriana Repositório',
    defaultJournal: 'Pontificia Universidad Javeriana',
    defaultDesc: 'Produção acadêmica da Pontificia Universidad Javeriana (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.javeriana.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpfRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/upf',
    idPrefix: 'upf',
    sourceRepo: 'e-Repositori UPF',
    defaultJournal: 'Universitat Pompeu Fabra',
    defaultDesc: 'Repositório digital em acesso aberto da Universitat Pompeu Fabra (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositori.upf.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUvRoderic(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uv',
    idPrefix: 'uv',
    sourceRepo: 'RODERIC Valencia',
    defaultJournal: 'Universitat de València',
    defaultDesc: 'Repositório RODERIC da Universitat de València (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://roderic.uv.es/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAutTuwhera(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/aut',
    idPrefix: 'aut',
    sourceRepo: 'Tuwhera AUT',
    defaultJournal: 'Auckland University of Technology',
    defaultDesc: 'Repositório aberto Tuwhera da Auckland University of Technology (Nova Zelândia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://openrepository.aut.ac.nz/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchMakIr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/mak',
    idPrefix: 'mak',
    sourceRepo: 'MakIR Makerere',
    defaultJournal: 'Makerere University',
    defaultDesc: 'Repositório institucional da Makerere University (Uganda).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://makir.mak.ac.ug/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchRepodIcm(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/repod',
    idPrefix: 'repod',
    sourceRepo: 'RepOD ICM',
    defaultJournal: 'RepOD — ICM University of Warsaw',
    defaultDesc: 'Repositório polonês de dados abertos de pesquisa mantido pelo ICM (Polônia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repod.icm.edu.pl/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchFiocruzArcaDados(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fiocruz',
    idPrefix: 'fiocruz',
    sourceRepo: 'Arca Dados Fiocruz',
    defaultJournal: 'Fundação Oswaldo Cruz (Fiocruz)',
    defaultDesc: 'Repositório oficial de dados de pesquisa em saúde da Fundação Oswaldo Cruz (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dadosdepesquisa.fiocruz.br/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUdeaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udea',
    idPrefix: 'udea',
    sourceRepo: 'Biblioteca Digital UdeA',
    defaultJournal: 'Universidad de Antioquia',
    defaultDesc: 'Repositório institucional em acesso aberto da Universidad de Antioquia (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://bibliotecadigital.udea.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUsilRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usil',
    idPrefix: 'usil',
    sourceRepo: 'Repositorio USIL',
    defaultJournal: 'Universidad San Ignacio de Loyola',
    defaultDesc: 'Produção acadêmica e teses da Universidad San Ignacio de Loyola (Peru).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.usil.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUdlRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udl',
    idPrefix: 'udl',
    sourceRepo: 'Repositori UdL',
    defaultJournal: 'Universitat de Lleida',
    defaultDesc: 'Repositório aberto da Universitat de Lleida (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositori.udl.cat/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpnaAcademica(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/upna',
    idPrefix: 'upna',
    sourceRepo: 'Academica-e UPNA',
    defaultJournal: 'Universidad Pública de Navarra',
    defaultDesc: 'Repositório institucional Academica-e da Universidad Pública de Navarra (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://academica-e.unavarra.es/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUalRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ual',
    idPrefix: 'ual',
    sourceRepo: 'Repositorio UAL',
    defaultJournal: 'Universidad de Almería',
    defaultDesc: 'Repositório institucional da Universidad de Almería (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ual.es/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUjaenRuja(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ujaen',
    idPrefix: 'ujaen',
    sourceRepo: 'RUJA Jaén',
    defaultJournal: 'Universidad de Jaén',
    defaultDesc: 'Repositório institucional RUJA da Universidad de Jaén (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ruja.ujaen.es/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIfroRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifro',
    idPrefix: 'ifro',
    sourceRepo: 'IFRO Repositório',
    defaultJournal: 'Instituto Federal de Rondônia',
    defaultDesc: 'Repositório institucional do Instituto Federal de Rondônia (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ifro.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUbuRiubu(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ubu',
    idPrefix: 'ubu',
    sourceRepo: 'RIUBU Burgos',
    defaultJournal: 'Universidad de Burgos',
    defaultDesc: 'Repositório institucional RIUBU da Universidad de Burgos (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://riubu.ubu.es/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIfpeRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifpe',
    idPrefix: 'ifpe',
    sourceRepo: 'IFPE Repositório',
    defaultJournal: 'Instituto Federal de Pernambuco',
    defaultDesc: 'Produção acadêmica e científica do Instituto Federal de Pernambuco (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ifpe.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUclaDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucla',
    idPrefix: 'ucla',
    sourceRepo: 'UCLA Dataverse',
    defaultJournal: 'University of California, Los Angeles',
    defaultDesc: 'Repositório de dados científicos da UCLA (Estados Unidos).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dataverse.ucla.edu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchReduUnicamp(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/redu',
    idPrefix: 'redu',
    sourceRepo: 'REDU Unicamp',
    defaultJournal: 'Universidade Estadual de Campinas (Unicamp)',
    defaultDesc: 'Repositório de Dados de Pesquisa da Unicamp (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://redu.unicamp.br/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchCgiarMelData(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/icarda',
    idPrefix: 'icarda',
    sourceRepo: 'CGIAR MEL Data',
    defaultJournal: 'CGIAR Research Data',
    defaultDesc: 'Dados abertos de pesquisa agrícola e sustentabilidade do consórcio CGIAR (Global).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://data.mel.cgiar.org/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchJagiellonianRuj(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/jagiellonian',
    idPrefix: 'jagiellonian',
    sourceRepo: 'RUJ Jagiellonian',
    defaultJournal: 'Jagiellonian University in Kraków',
    defaultDesc: 'Repositório institucional da Universidade Jaguelônica (Cracóvia / Polônia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ruj.uj.edu.pl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUceEcuador(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uce',
    idPrefix: 'uce',
    sourceRepo: 'UCE DSpace',
    defaultJournal: 'Universidad Central del Ecuador',
    defaultDesc: 'Repositório institucional da Universidad Central del Ecuador (Quito / Equador).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://www.dspace.uce.edu.ec/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchBostonOpenBu(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bu',
    idPrefix: 'bu',
    sourceRepo: 'OpenBU Boston Univ.',
    defaultJournal: 'Boston University',
    defaultDesc: 'Repositório institucional aberto da Boston University (Estados Unidos).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://open.bu.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcuencaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucuenca',
    idPrefix: 'ucuenca',
    sourceRepo: 'UCuenca DSpace',
    defaultJournal: 'Universidad de Cuenca',
    defaultDesc: 'Repositório institucional da Universidad de Cuenca (Equador).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dspace.ucuenca.edu.ec/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEspolRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/espol',
    idPrefix: 'espol',
    sourceRepo: 'ESPOL DSpace',
    defaultJournal: 'ESPOL',
    defaultDesc: 'Repositório da Escuela Superior Politécnica del Litoral (Guayaquil / Equador).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://www.dspace.espol.edu.ec/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchBilkentRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bilkent',
    idPrefix: 'bilkent',
    sourceRepo: 'Bilkent Repository',
    defaultJournal: 'Bilkent University',
    defaultDesc: 'Repositório institucional da Bilkent University (Ancara / Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.bilkent.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchKonstanzKops(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/konstanz',
    idPrefix: 'konstanz',
    sourceRepo: 'KOPS Konstanz',
    defaultJournal: 'Universität Konstanz',
    defaultDesc: 'Repositório institucional KOPS da Universität Konstanz (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://kops.uni-konstanz.de/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchQatarQspace(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/quqa',
    idPrefix: 'quqa',
    sourceRepo: 'QSpace Qatar Univ.',
    defaultJournal: 'Qatar University',
    defaultDesc: 'Repositório institucional QSpace da Qatar University (Catar).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://qspace.qu.edu.qa/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchHuBerlinEdoc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/huberlin',
    idPrefix: 'huberlin',
    sourceRepo: 'edoc HU-Berlin',
    defaultJournal: 'Humboldt-Universität zu Berlin',
    defaultDesc: 'Servidor institucional de publicações da Humboldt-Universität zu Berlin (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://edoc.hu-berlin.de/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchElteEdit(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/elte',
    idPrefix: 'elte',
    sourceRepo: 'ELTE EDIT',
    defaultJournal: 'Eötvös Loránd University',
    defaultDesc: 'Repositório digital EDIT da Eötvös Loránd University (Budapeste / Hungria).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://edit.elte.hu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchHannoverRepo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hannover',
    idPrefix: 'hannover',
    sourceRepo: 'Hannover Repo',
    defaultJournal: 'Leibniz Universität Hannover',
    defaultDesc: 'Repositório institucional da Leibniz Universität Hannover (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repo.uni-hannover.de/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpatrasNemertes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/upatras',
    idPrefix: 'upatras',
    sourceRepo: 'Nemertes Patras',
    defaultJournal: 'University of Patras',
    defaultDesc: 'Repositório institucional Nemertes da University of Patras (Grécia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://nemertes.library.upatras.gr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchArizonaRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/arizona',
    idPrefix: 'arizona',
    sourceRepo: 'UA Repository',
    defaultJournal: 'University of Arizona',
    defaultDesc: 'Repositório institucional da University of Arizona (Estados Unidos).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.arizona.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpcPeruRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/upc_pe',
    idPrefix: 'upc_pe',
    sourceRepo: 'UPC Repositório',
    defaultJournal: 'Universidad Peruana de Ciencias Aplicadas',
    defaultDesc: 'Repositório acadêmico da Universidad Peruana de Ciencias Aplicadas (Peru).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorioacademico.upc.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchItuPolen(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/itu',
    idPrefix: 'itu',
    sourceRepo: 'POLEN ITU',
    defaultJournal: 'Istanbul Technical University',
    defaultDesc: 'Repositório institucional POLEN da Istanbul Technical University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://polen.itu.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUncCordobaRdu(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unc_ar',
    idPrefix: 'unc_ar',
    sourceRepo: 'RDU UNC',
    defaultJournal: 'Universidad Nacional de Córdoba',
    defaultDesc: 'Repositório digital RDU da Universidad Nacional de Córdoba (Argentina).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://rdu.unc.edu.ar/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchKuScholarWorks(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ku_us',
    idPrefix: 'ku_us',
    sourceRepo: 'KU ScholarWorks',
    defaultJournal: 'University of Kansas',
    defaultDesc: 'Repositório institucional KU ScholarWorks da University of Kansas (EUA).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://kuscholarworks.ku.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAubScholarWorks(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/aub',
    idPrefix: 'aub',
    sourceRepo: 'ScholarWorks AUB',
    defaultJournal: 'American University of Beirut',
    defaultDesc: 'Repositório institucional da American University of Beirut (Líbano).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://scholarworks.aub.edu.lb/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnrRephip(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unr_ar',
    idPrefix: 'unr_ar',
    sourceRepo: 'RepHip UNR',
    defaultJournal: 'Universidad Nacional de Rosario',
    defaultDesc: 'Repositório hipermedial da Universidad Nacional de Rosario (Argentina).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://rephip.unr.edu.ar/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUkznResearchSpace(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ukzn',
    idPrefix: 'ukzn',
    sourceRepo: 'ResearchSpace UKZN',
    defaultJournal: 'University of KwaZulu-Natal',
    defaultDesc: 'Repositório institucional da University of KwaZulu-Natal (África do Sul).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://researchspace.ukzn.ac.za/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchHacettepeOpenAccess(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hacettepe',
    idPrefix: 'hacettepe',
    sourceRepo: 'Hacettepe Open Access',
    defaultJournal: 'Hacettepe University',
    defaultDesc: 'Repositório em acesso aberto da Hacettepe University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://openaccess.hacettepe.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchKnustSpace(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/knust',
    idPrefix: 'knust',
    sourceRepo: 'KNUSTSpace',
    defaultJournal: 'KNUST',
    defaultDesc: 'Repositório institucional da Kwame Nkrumah University of Science and Technology (Gana).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ir.knust.edu.gh/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnsaacRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unsaac',
    idPrefix: 'unsaac',
    sourceRepo: 'UNSAAC Repositório',
    defaultJournal: 'UNSAAC',
    defaultDesc: 'Repositório da Universidad Nacional de San Antonio Abad del Cusco (Peru).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.unsaac.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpchRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/upch',
    idPrefix: 'upch',
    sourceRepo: 'UPCH Cayetano Heredia',
    defaultJournal: 'Universidad Peruana Cayetano Heredia',
    defaultDesc: 'Repositório da Universidad Peruana Cayetano Heredia (Peru).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.upch.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchStrathmoreKenya(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/strathke',
    idPrefix: 'strathke',
    sourceRepo: 'SU+ Strathmore',
    defaultJournal: 'Strathmore University',
    defaultDesc: 'Repositório aberto SU+ da Strathmore University (Quênia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://su-plus.strathmore.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIfrrRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifrr',
    idPrefix: 'ifrr',
    sourceRepo: 'IFRR Repositório',
    defaultJournal: 'Instituto Federal de Roraima',
    defaultDesc: 'Produção acadêmica e científica do Instituto Federal de Roraima (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ifrr.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchNtuDrRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ntu_dr',
    idPrefix: 'ntu_dr',
    sourceRepo: 'DR-NTU',
    defaultJournal: 'Nanyang Technological University',
    defaultDesc: 'Produção científica, teses e pesquisas da Nanyang Technological University (Singapura).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dr.ntu.edu.sg/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchKyotoKurenai(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/kyoto',
    idPrefix: 'kyoto',
    sourceRepo: 'Kyoto KURENAI',
    defaultJournal: 'Kyoto University Research Information Repository',
    defaultDesc: 'Publicações científicas e periódicos em acesso aberto da Universidade de Kyoto (Japão).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.kulib.kyoto-u.ac.jp/dspace/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAnkaraRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ankara',
    idPrefix: 'ankara',
    sourceRepo: 'Ankara Open Access',
    defaultJournal: 'Ankara University',
    defaultDesc: 'Repositório institucional da Universidade de Ankara com teses, livros e artigos (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dspace.ankara.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEspeRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/espe',
    idPrefix: 'espe',
    sourceRepo: 'ESPE Repositório',
    defaultJournal: 'Universidad de las Fuerzas Armadas ESPE',
    defaultDesc: 'Produção acadêmica e técnica da Universidad de las Fuerzas Armadas ESPE (Equador).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.espe.edu.ec/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchStellenboschSun(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/sun_za',
    idPrefix: 'sun_za',
    sourceRepo: 'SUNScholar',
    defaultJournal: 'Stellenbosch University',
    defaultDesc: 'Repositório aberto da Stellenbosch University com teses e pesquisas científicas (África do Sul).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://scholar.sun.ac.za/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnneRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unne',
    idPrefix: 'unne',
    sourceRepo: 'UNNE Repositório',
    defaultJournal: 'Universidad Nacional del Nordeste',
    defaultDesc: 'Acervo científico e acadêmico da Universidad Nacional del Nordeste (Argentina).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.unne.edu.ar/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUtrechtStudentTheses(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uu_nl',
    idPrefix: 'uu_nl',
    sourceRepo: 'Utrecht Theses',
    defaultJournal: 'Utrecht University',
    defaultDesc: 'Teses e dissertações em acesso aberto da Universidade de Utrecht (Países Baixos).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://studenttheses.uu.nl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAlicanteRua(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ua_es',
    idPrefix: 'ua_es',
    sourceRepo: 'RUA Alicante',
    defaultJournal: 'Universidad de Alicante',
    defaultDesc: 'Repositório institucional da Universidad de Alicante com artigos e teses (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://rua.ua.es/dspace/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUibRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uib_es',
    idPrefix: 'uib_es',
    sourceRepo: 'UIB Repositório',
    defaultJournal: 'Universitat de les Illes Balears',
    defaultDesc: 'Produção científica aberta da Universitat de les Illes Balears (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dspace.uib.es/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchValladolidUvadoc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uva_es',
    idPrefix: 'uva_es',
    sourceRepo: 'UVaDOC Valladolid',
    defaultJournal: 'Universidad de Valladolid',
    defaultDesc: 'Repositório documental UVaDOC da Universidad de Valladolid (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://uvadoc.uva.es/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAmuPoznanAmur(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/amu_pl',
    idPrefix: 'amu_pl',
    sourceRepo: 'AMUR Poznań',
    defaultJournal: 'Adam Mickiewicz University',
    defaultDesc: 'Repositório aberto AMUR da Adam Mickiewicz University em Poznań (Polônia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repozytorium.amu.edu.pl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUniPeruRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uni_pe',
    idPrefix: 'uni_pe',
    sourceRepo: 'UNI Repositório',
    defaultJournal: 'Universidad Nacional de Ingeniería (Peru)',
    defaultDesc: 'Produção acadêmica e científica da Universidad Nacional de Ingeniería (Peru).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.uni.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchNtuTaiwanScholars(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ntu_tw',
    idPrefix: 'ntu_tw',
    sourceRepo: 'NTU Scholars',
    defaultJournal: 'National Taiwan University',
    defaultDesc: 'Produção científica e teses da National Taiwan University (Taiwan).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://scholars.lib.ntu.edu.tw/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchMcMasterMacSphere(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/mcmaster',
    idPrefix: 'mcmaster',
    sourceRepo: 'MacSphere',
    defaultJournal: 'McMaster University',
    defaultDesc: 'Repositório institucional aberto MacSphere da McMaster University (Canadá).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://macsphere.mcmaster.ca/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUwResearchWorks(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uw_edu',
    idPrefix: 'uw_edu',
    sourceRepo: 'UW ResearchWorks',
    defaultJournal: 'University of Washington',
    defaultDesc: 'Acervo digital de pesquisas e teses da University of Washington (EUA).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://digital.lib.washington.edu/researchworks/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchLincolnResearchArchive(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/lincoln_nz',
    idPrefix: 'lincoln_nz',
    sourceRepo: 'Lincoln Archive',
    defaultJournal: 'Lincoln University (Nova Zelândia)',
    defaultDesc: 'Repositório aberto da Lincoln University com pesquisas ambientais e agrícolas (Nova Zelândia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://researcharchive.lincoln.ac.nz/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIstanbulOpenAccess(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/istanbul_tr',
    idPrefix: 'istanbul_tr',
    sourceRepo: 'Istanbul Open Access',
    defaultJournal: 'Istanbul University',
    defaultDesc: 'Repositório aberto da Istanbul University com teses, artigos e livros (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.istanbul.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchMarmaraOpenAccess(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/marmara_tr',
    idPrefix: 'marmara_tr',
    sourceRepo: 'Marmara Open Access',
    defaultJournal: 'Marmara University',
    defaultDesc: 'Produção acadêmica e científica da Marmara University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.marmara.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUlLimerickRepo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ul_ie',
    idPrefix: 'ul_ie',
    sourceRepo: 'UL Limerick',
    defaultJournal: 'University of Limerick',
    defaultDesc: 'Repositório de pesquisa em acesso aberto da University of Limerick (Irlanda).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://researchrepository.ul.ie/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchSelcukOpenAccess(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/selcuk_tr',
    idPrefix: 'selcuk_tr',
    sourceRepo: 'Selçuk Open Access',
    defaultJournal: 'Selçuk University',
    defaultDesc: 'Repositório institucional da Selçuk University com teses e artigos científicos (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.selcuk.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchGalwayRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nuig_ie',
    idPrefix: 'nuig_ie',
    sourceRepo: 'Galway Repository',
    defaultJournal: 'University of Galway',
    defaultDesc: 'Publicações científicas abertas da University of Galway (Irlanda).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://researchrepository.universityofgalway.ie/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUccGhanaSpace(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucc_gh',
    idPrefix: 'ucc_gh',
    sourceRepo: 'UCCSpace',
    defaultJournal: 'University of Cape Coast',
    defaultDesc: 'Repositório institucional UCCSpace da University of Cape Coast (Gana).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ir.ucc.edu.gh/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchTutVitalRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/tut_za',
    idPrefix: 'tut_za',
    sourceRepo: 'TUT Vital',
    defaultJournal: 'Tshwane University of Technology',
    defaultDesc: 'Repositório digital aberto da Tshwane University of Technology (África do Sul).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://tutvital.tut.ac.za/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCutRepository(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cut_za',
    idPrefix: 'cut_za',
    sourceRepo: 'CUT Repository',
    defaultJournal: 'Central University of Technology',
    defaultDesc: 'Repositório institucional da Central University of Technology (África do Sul).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ir.cut.ac.za/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUamAzcapotzalco(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uam_mx',
    idPrefix: 'uam_mx',
    sourceRepo: 'Zaloamati UAM',
    defaultJournal: 'Universidad Autónoma Metropolitana Azcapotzalco',
    defaultDesc: 'Repositório institucional aberto Zaloamati da UAM Azcapotzalco (México).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zaloamati.azc.uam.mx/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUvicSpace(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uvic_ca',
    idPrefix: 'uvic_ca',
    sourceRepo: 'UVicSpace',
    defaultJournal: 'University of Victoria',
    defaultDesc: 'Produção acadêmica e científica aberta da University of Victoria (Canadá).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dspace.library.uvic.ca/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUisNoesis(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uis_co',
    idPrefix: 'uis_co',
    sourceRepo: 'Noesis UIS',
    defaultJournal: 'Universidad Industrial de Santander',
    defaultDesc: 'Repositório institucional Noesis da Universidad Industrial de Santander (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://noesis.uis.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUdistritalRiud(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udistrital',
    idPrefix: 'udistrital',
    sourceRepo: 'RIUD Distrital',
    defaultJournal: 'Universidad Distrital Francisco José de Caldas',
    defaultDesc: 'Repositório institucional RIUD da Universidad Distrital (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.udistrital.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUtnRiaArgentina(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/utn_ar',
    idPrefix: 'utn_ar',
    sourceRepo: 'RIA UTN',
    defaultJournal: 'Universidad Tecnológica Nacional',
    defaultDesc: 'Repositório aberto RIA da Universidad Tecnológica Nacional (Argentina).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ria.utn.edu.ar/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchPucpTesis(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/pucp_tesis',
    idPrefix: 'pucp_tesis',
    sourceRepo: 'PUCP Tesis',
    defaultJournal: 'Pontificia Universidad Católica del Perú',
    defaultDesc: 'Teses e dissertações em acesso aberto da PUCP (Peru).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://tesis.pucp.edu.pe/repositorio/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUsmChile(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usm_cl',
    idPrefix: 'usm_cl',
    sourceRepo: 'USM Repositório',
    defaultJournal: 'Universidad Técnica Federico Santa María',
    defaultDesc: 'Produção acadêmica e tecnológica da USM (Chile).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.usm.cl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchBuapMexico(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/buap_mx',
    idPrefix: 'buap_mx',
    sourceRepo: 'BUAP Repositório',
    defaultJournal: 'Benemérita Universidad Autónoma de Puebla',
    defaultDesc: 'Repositório institucional da BUAP com artigos e teses científicas (México).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorioinstitucional.buap.mx/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnirReunir(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/reunir',
    idPrefix: 'reunir',
    sourceRepo: 'Re-UNIR',
    defaultJournal: 'Universidad Internacional de La Rioja',
    defaultDesc: 'Repositório digital aberto Re-UNIR da Universidad Internacional de La Rioja (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://reunir.unir.net/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchTecCostaRica(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/tec_cr',
    idPrefix: 'tec_cr',
    sourceRepo: 'TEC Repositório',
    defaultJournal: 'Tecnológico de Costa Rica',
    defaultDesc: 'Produção científica e tecnológica do Tecnológico de Costa Rica.',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositoriotec.tec.ac.cr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchPuceEcuador(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/puce_ec',
    idPrefix: 'puce_ec',
    sourceRepo: 'PUCE Repositório',
    defaultJournal: 'Pontificia Universidad Católica del Ecuador',
    defaultDesc: 'Repositório aberto da PUCE com pesquisas e teses (Equador).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.puce.edu.ec/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUtpColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/utp_co',
    idPrefix: 'utp_co',
    sourceRepo: 'UTP Pereira',
    defaultJournal: 'Universidad Tecnológica de Pereira',
    defaultDesc: 'Repositório institucional da Universidad Tecnológica de Pereira (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.utp.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchTorontoTSpace(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/tspace_ca',
    idPrefix: 'tspace_ca',
    sourceRepo: 'TSpace Toronto',
    defaultJournal: 'University of Toronto',
    defaultDesc: 'Repositório institucional aberto TSpace da University of Toronto (Canadá).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://tspace.library.utoronto.ca/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchQueensQSpace(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/qspace_ca',
    idPrefix: 'qspace_ca',
    sourceRepo: 'QSpace Queen’s',
    defaultJournal: 'Queen’s University',
    defaultDesc: 'Repositório institucional aberto QSpace da Queen’s University (Canadá).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://qspace.library.queensu.ca/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUefErepo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/erepo_uef',
    idPrefix: 'erepo_uef',
    sourceRepo: 'eRepo UEF',
    defaultJournal: 'University of Eastern Finland',
    defaultDesc: 'Produção científica e teses da University of Eastern Finland (Finlândia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://erepo.uef.fi/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchYorkSpaceCa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/york_ca',
    idPrefix: 'york_ca',
    sourceRepo: 'YorkSpace',
    defaultJournal: 'York University',
    defaultDesc: 'Repositório aberto YorkSpace da York University (Canadá).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://yorkspace.library.yorku.ca/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCputEtd(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cput_za',
    idPrefix: 'cput_za',
    sourceRepo: 'CPUT ETD',
    defaultJournal: 'Cape Peninsula University of Technology',
    defaultDesc: 'Teses e dissertações em acesso aberto da CPUT (África do Sul).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://etd.cput.ac.za/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnzaZambia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unza_zm',
    idPrefix: 'unza_zm',
    sourceRepo: 'UNZA Repository',
    defaultJournal: 'University of Zambia',
    defaultDesc: 'Repositório institucional aberto da University of Zambia (Zâmbia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dspace.unza.zm/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUdpChile(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udp_cl',
    idPrefix: 'udp_cl',
    sourceRepo: 'UDP Repositório',
    defaultJournal: 'Universidad Diego Portales',
    defaultDesc: 'Repositório institucional aberto da Universidad Diego Portales (Chile).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.udp.cl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnilibreColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unilibre',
    idPrefix: 'unilibre',
    sourceRepo: 'Unilibre Repositório',
    defaultJournal: 'Universidad Libre',
    defaultDesc: 'Produção acadêmica e científica da Universidad Libre (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.unilibre.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUniminutoColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniminuto',
    idPrefix: 'uniminuto',
    sourceRepo: 'UNIMINUTO',
    defaultJournal: 'Corporación Universitaria Minuto de Dios',
    defaultDesc: 'Repositório institucional aberto da UNIMINUTO (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.uniminuto.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnalmPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unalm_pe',
    idPrefix: 'unalm_pe',
    sourceRepo: 'UNALM La Molina',
    defaultJournal: 'Universidad Nacional Agraria La Molina',
    defaultDesc: 'Repositório institucional da UNALM com foco em agronomia e ciências ambientais (Peru).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.lamolina.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcsmPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucsm_pe',
    idPrefix: 'ucsm_pe',
    sourceRepo: 'UCSM Santa María',
    defaultJournal: 'Universidad Católica de Santa María',
    defaultDesc: 'Teses e pesquisas científicas da Universidad Católica de Santa María (Peru).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ucsm.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUocOpenAccess(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uoc',
    idPrefix: 'uoc',
    sourceRepo: 'O2 UOC',
    defaultJournal: 'Universitat Oberta de Catalunya',
    defaultDesc: 'Repositório aberto O2 da Universitat Oberta de Catalunya (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://openaccess.uoc.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchStuttgartElib(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uni_stuttgart',
    idPrefix: 'uni_stuttgart',
    sourceRepo: 'ELIB Stuttgart',
    defaultJournal: 'University of Stuttgart',
    defaultDesc: 'Repositório institucional aberto ELIB da Universidade de Stuttgart (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://elib.uni-stuttgart.de/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnipiDione(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unipi_gr',
    idPrefix: 'unipi_gr',
    sourceRepo: 'Dione Piraeus',
    defaultJournal: 'University of Piraeus',
    defaultDesc: 'Repositório digital aberto Dione da University of Piraeus (Grécia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dione.lib.unipi.gr/xmlui/discover?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnedCostaRica(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uned_cr',
    idPrefix: 'uned_cr',
    sourceRepo: 'UNED Costa Rica',
    defaultJournal: 'Universidad Estatal a Distancia',
    defaultDesc: 'Repositório institucional da Universidad Estatal a Distancia (Costa Rica).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.uned.ac.cr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchGoettingenGroData(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/goettingen_dv',
    idPrefix: 'goettingen_dv',
    sourceRepo: 'GRO.data Göttingen',
    defaultJournal: 'University of Göttingen (Dataverse)',
    defaultDesc: 'Conjuntos de dados científicos em acesso aberto da Universidade de Göttingen (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://data.goettingen-research-online.de/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUnabColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unab_co',
    idPrefix: 'unab_co',
    sourceRepo: 'UNAB Bucaramanga',
    defaultJournal: 'Universidad Autónoma de Bucaramanga',
    defaultDesc: 'Produção acadêmica e científica da UNAB Bucaramanga (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.unab.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnadColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unad_co',
    idPrefix: 'unad_co',
    sourceRepo: 'UNAD Colômbia',
    defaultJournal: 'Universidad Nacional Abierta y a Distancia',
    defaultDesc: 'Repositório institucional aberto da UNAD (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.unad.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAuebPyxida(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/aueb_gr',
    idPrefix: 'aueb_gr',
    sourceRepo: 'PYXIDA AUEB',
    defaultJournal: 'Athens University of Economics and Business',
    defaultDesc: 'Repositório aberto PYXIDA da AUEB em Atenas (Grécia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://www.pyxida.aueb.gr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUncpPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uncp_pe',
    idPrefix: 'uncp_pe',
    sourceRepo: 'UNCP Huancayo',
    defaultJournal: 'Universidad Nacional del Centro del Perú',
    defaultDesc: 'Teses e pesquisas científicas da Universidad Nacional del Centro del Perú.',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.uncp.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchBonnData(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bonn_dv',
    idPrefix: 'bonn_dv',
    sourceRepo: 'bonndata Bonn',
    defaultJournal: 'University of Bonn (Dataverse)',
    defaultDesc: 'Conjuntos de dados científicos em acesso aberto da Universidade de Bonn (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://bonndata.uni-bonn.de/dataverse/bonndata?q=${encodeURIComponent(q)}`,
  });
}

export async function searchLasalleColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/lasalle_co',
    idPrefix: 'lasalle_co',
    sourceRepo: 'Ciencia Unisalle',
    defaultJournal: 'Universidad de La Salle (Colômbia)',
    defaultDesc: 'Repositório institucional aberto Ciência Unisalle (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ciencia.lasalle.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUncomahueRdi(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unco_ar',
    idPrefix: 'unco_ar',
    sourceRepo: 'RDI UNComa',
    defaultJournal: 'Universidad Nacional del Comahue',
    defaultDesc: 'Repositório digital institucional da Universidad Nacional del Comahue (Argentina).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://rdi.uncoma.edu.ar/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIcesiColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/icesi',
    idPrefix: 'icesi',
    sourceRepo: 'Icesi Repositório',
    defaultJournal: 'Universidad Icesi',
    defaultDesc: 'Repositório institucional aberto da Universidad Icesi (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.icesi.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchVutBrno(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/vut_cz',
    idPrefix: 'vut_cz',
    sourceRepo: 'VUT Brno',
    defaultJournal: 'Brno University of Technology',
    defaultDesc: 'Repositório digital DSpace da Universidade de Tecnologia de Brno (República Tcheca).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dspace.vut.cz/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCefetMg(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cefetmg',
    idPrefix: 'cefetmg',
    sourceRepo: 'CEFET-MG',
    defaultJournal: 'Centro Federal de Educação Tecnológica de Minas Gerais',
    defaultDesc: 'Repositório institucional aberto do CEFET-MG (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.cefetmg.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchNottinghamRepo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nottingham',
    idPrefix: 'nottingham',
    sourceRepo: 'Nottingham Repository',
    defaultJournal: 'University of Nottingham',
    defaultDesc: 'Repositório institucional aberto da Universidade de Nottingham (Reino Unido).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://eprints.nottingham.ac.uk/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUandesChile(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uandes_cl',
    idPrefix: 'uandes_cl',
    sourceRepo: 'UAndes Repositório',
    defaultJournal: 'Universidad de los Andes (Chile)',
    defaultDesc: 'Repositório institucional aberto da Universidad de los Andes (Chile).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.uandes.cl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchPucrsTede(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/pucrs',
    idPrefix: 'pucrs',
    sourceRepo: 'TEDE PUCRS',
    defaultJournal: 'Pontifícia Universidade Católica do Rio Grande do Sul',
    defaultDesc: 'Biblioteca digital de teses e dissertações da PUCRS (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://tede2.pucrs.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcrKerwa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucr_cr',
    idPrefix: 'ucr_cr',
    sourceRepo: 'Kérwá UCR',
    defaultJournal: 'Universidad de Costa Rica',
    defaultDesc: 'Repositório institucional Kérwá da Universidad de Costa Rica.',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ucr.ac.cr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchRodbukPoland(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/rodbuk',
    idPrefix: 'rodbuk',
    sourceRepo: 'RODBUK Cracóvia',
    defaultJournal: 'RODBUK Cracow Open Research Data',
    defaultDesc: 'Repositório Dataverse de dados abertos de pesquisa de Cracóvia (Polônia).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://rodbuk.pl/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUbaFilo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uba_ar',
    idPrefix: 'uba_ar',
    sourceRepo: 'UBA FFyL',
    defaultJournal: 'Universidad de Buenos Aires',
    defaultDesc: 'Repositório digital da Facultad de Filosofía y Letras da Universidad de Buenos Aires (Argentina).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.filo.uba.ar/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchECienciaDatos(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/eciencia_dv',
    idPrefix: 'eciencia_dv',
    sourceRepo: 'e-CienciaDatos',
    defaultJournal: 'Consorcio Madroño',
    defaultDesc: 'Repositório Dataverse multidisciplinar e-CienciaDatos do Consorcio Madroño (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://edatos.consorciomadrono.es/dataverse/edatos?q=${encodeURIComponent(q)}`,
  });
}

export async function searchEsanPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/esan',
    idPrefix: 'esan',
    sourceRepo: 'ESAN Repositório',
    defaultJournal: 'Universidad ESAN',
    defaultDesc: 'Repositório institucional aberto da Universidad ESAN (Peru).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.esan.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchSciencesPoData(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/sciencespo',
    idPrefix: 'sciencespo',
    sourceRepo: 'Sciences Po Data',
    defaultJournal: 'Sciences Po',
    defaultDesc: 'Repositório Dataverse aberto de dados de pesquisa da Sciences Po (França).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://data.sciencespo.fr/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchCuhkResearchData(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cuhk_dv',
    idPrefix: 'cuhk_dv',
    sourceRepo: 'CUHK Research Data',
    defaultJournal: 'The Chinese University of Hong Kong',
    defaultDesc: 'Repositório Dataverse de dados abertos de pesquisa da CUHK (Hong Kong).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://researchdata.cuhk.edu.hk/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchCipDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cip_dv',
    idPrefix: 'cip_dv',
    sourceRepo: 'CIP Dataverse',
    defaultJournal: 'Centro Internacional de la Papa (CGIAR)',
    defaultDesc: 'Repositório Dataverse do CIP (Peru / CGIAR) com dados científicos agrícolas e ambientais.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://data.cipotato.org/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchIfalBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifal_br',
    idPrefix: 'ifal_br',
    sourceRepo: 'IFAL Repositório',
    defaultJournal: 'Instituto Federal de Alagoas',
    defaultDesc: 'Repositório institucional aberto do Instituto Federal de Alagoas (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ifal.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfcspaBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufcspa_br',
    idPrefix: 'ufcspa_br',
    sourceRepo: 'UFCSPA Repositório',
    defaultJournal: 'UFCSPA',
    defaultDesc: 'Repositório institucional da Universidade Federal de Ciências da Saúde de Porto Alegre (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ufcspa.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCiforData(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cifor_dv',
    idPrefix: 'cifor_dv',
    sourceRepo: 'CIFOR Data',
    defaultJournal: 'CIFOR-ICRAF',
    defaultDesc: 'Repositório Dataverse de dados abertos em florestas, clima e sustentabilidade (Indonésia / Global).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://data.cifor.org/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUmkPoland(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/umk_pl',
    idPrefix: 'umk_pl',
    sourceRepo: 'UMK Repozytorium',
    defaultJournal: 'Nicolaus Copernicus University',
    defaultDesc: 'Repositório institucional aberto da Universidade Nicolau Copérnico (Toruń / Polônia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repozytorium.umk.pl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchBrinDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/brin_dv',
    idPrefix: 'brin_dv',
    sourceRepo: 'BRIN Dataverse',
    defaultJournal: 'National Research and Innovation Agency (BRIN)',
    defaultDesc: 'Repositório nacional Dataverse de dados científicos da Indonésia (BRIN).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://data.brin.go.id/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchEnapBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/enap_br',
    idPrefix: 'enap_br',
    sourceRepo: 'ENAP Repositório',
    defaultJournal: 'Escola Nacional de Administração Pública',
    defaultDesc: 'Repositório institucional da ENAP com estudos em gestão pública, economia e energia (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.enap.gov.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchNycuDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nycu_dv',
    idPrefix: 'nycu_dv',
    sourceRepo: 'NYCU Dataverse',
    defaultJournal: 'National Yang Ming Chiao Tung University',
    defaultDesc: 'Repositório Dataverse da National Yang Ming Chiao Tung University (Taiwan).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.lib.nycu.edu.tw/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchLidaLithuania(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/lida_dv',
    idPrefix: 'lida_dv',
    sourceRepo: 'LiDA Dataverse',
    defaultJournal: 'Lithuanian Data Archive (LiDA)',
    defaultDesc: 'Arquivo nacional de dados em ciências sociais e humanidades da Lituânia (LiDA).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://lida.dataverse.lt/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUlpgcAcceda(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ulpgc_es',
    idPrefix: 'ulpgc_es',
    sourceRepo: 'AccedaCRIS ULPGC',
    defaultJournal: 'Universidad de Las Palmas de Gran Canaria',
    defaultDesc: 'Repositório institucional aberto da ULPGC com artigos, teses e pesquisas (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://accedacris.ulpgc.es/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUwWarsawPoland(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uw_warsaw',
    idPrefix: 'uw_warsaw',
    sourceRepo: 'UW Repozytorium',
    defaultJournal: 'University of Warsaw',
    defaultDesc: 'Repositório institucional aberto da Universidade de Varsóvia (Polônia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repozytorium.uw.edu.pl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchOdisseiNetherlands(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/odissei_dv',
    idPrefix: 'odissei_dv',
    sourceRepo: 'ODISSEI Portal',
    defaultJournal: 'ODISSEI Netherlands',
    defaultDesc: 'Portal Dataverse neerlandês de dados abertos para ciências sociais e econômicas (Holanda).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://portal.odissei.nl/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchVsbOstrava(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/vsb_cz',
    idPrefix: 'vsb_cz',
    sourceRepo: 'VSB-TUO Ostrava',
    defaultJournal: 'VSB - Technical University of Ostrava',
    defaultDesc: 'Repositório institucional da VSB-TUO (República Tcheca) em engenharia, energia e tecnologia.',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dspace.vsb.cz/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpcePardubice(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/up_cz',
    idPrefix: 'up_cz',
    sourceRepo: 'UPCE Pardubice',
    defaultJournal: 'University of Pardubice',
    defaultDesc: 'Biblioteca digital aberta da Universidade de Pardubice (República Tcheca).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dk.upce.cz/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchTulLiberec(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/tul_cz',
    idPrefix: 'tul_cz',
    sourceRepo: 'TUL Liberec',
    defaultJournal: 'Technical University of Liberec',
    defaultDesc: 'Repositório institucional da Technical University of Liberec (República Tcheca).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dspace.tul.cz/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIyteIzmir(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/iyte_tr',
    idPrefix: 'iyte_tr',
    sourceRepo: 'IYTE Izmir Tech',
    defaultJournal: 'İzmir Institute of Technology',
    defaultDesc: 'Repositório de acesso aberto do İzmir Institute of Technology (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://openaccess.iyte.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUludagBursa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uludag_tr',
    idPrefix: 'uludag_tr',
    sourceRepo: 'Bursa Uludağ',
    defaultJournal: 'Bursa Uludağ University',
    defaultDesc: 'Repositório institucional aberto da Bursa Uludağ University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.uludag.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchMackenzieBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/mackenzie_br',
    idPrefix: 'mackenzie_br',
    sourceRepo: 'Mackenzie Adelpha',
    defaultJournal: 'Universidade Presbiteriana Mackenzie',
    defaultDesc: 'Repositório digital Adelpha da Universidade Presbiteriana Mackenzie (Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dspace.mackenzie.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchBauIstanbul(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bau_tr',
    idPrefix: 'bau_tr',
    sourceRepo: 'Bahçeşehir Univ.',
    defaultJournal: 'Bahçeşehir University',
    defaultDesc: 'Repositório institucional aberto da Bahçeşehir University (Istambul / Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.bahcesehir.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchBalikesirTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/balikesir_tr',
    idPrefix: 'balikesir_tr',
    sourceRepo: 'Balıkesir Univ.',
    defaultJournal: 'Balıkesir University',
    defaultDesc: 'Repositório institucional aberto da Balıkesir University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.balikesir.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUrRzeszowPoland(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ur_pl',
    idPrefix: 'ur_pl',
    sourceRepo: 'UR Rzeszów',
    defaultJournal: 'University of Rzeszów',
    defaultDesc: 'Repositório institucional aberto da Universidade de Rzeszów (Polônia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repozytorium.ur.edu.pl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchKulLublinPoland(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/kul_pl',
    idPrefix: 'kul_pl',
    sourceRepo: 'KUL Lublin',
    defaultJournal: 'John Paul II Catholic University of Lublin',
    defaultDesc: 'Repositório institucional da Universidade Católica de Lublin (Polônia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repozytorium.kul.pl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchLodzTechPoland(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/p_lodz',
    idPrefix: 'p_lodz',
    sourceRepo: 'Łódź Univ. of Tech.',
    defaultJournal: 'Lodz University of Technology',
    defaultDesc: 'Repositório institucional da Universidade Tecnológica de Łódź (Polônia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repozytorium.p.lodz.pl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchNieSingapore(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nie_dv',
    idPrefix: 'nie_dv',
    sourceRepo: 'NIE Data Repository',
    defaultJournal: 'National Institute of Education (NTU Singapore)',
    defaultDesc: 'Repositório Dataverse de dados abertos em educação e ciência do NIE (Singapura).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://researchdata.nie.edu.sg/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUnescBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesc_br',
    idPrefix: 'unesc_br',
    sourceRepo: 'UNESC Repositório',
    defaultJournal: 'Universidade do Extremo Sul Catarinense (UNESC)',
    defaultDesc: 'Repositório institucional da UNESC com teses, dissertações e artigos científicos (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.unesc.net/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIppPorto(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ipp_pt',
    idPrefix: 'ipp_pt',
    sourceRepo: 'RECIPP Porto',
    defaultJournal: 'Instituto Politécnico do Porto (RECIPP)',
    defaultDesc: 'Repositório Científico do Instituto Politécnico do Porto (Portugal).',
    defaultLanguage: 'pt',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://recipp.ipp.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchBeykozTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/beykoz_tr',
    idPrefix: 'beykoz_tr',
    sourceRepo: 'Beykoz Univ.',
    defaultJournal: 'Beykoz University',
    defaultDesc: 'Repositório institucional de acesso aberto da Beykoz University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.beykoz.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchKuLeuvenBelgium(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/kuleuven_be',
    idPrefix: 'kuleuven_be',
    sourceRepo: 'Lirias KU Leuven',
    defaultJournal: 'KU Leuven (Lirias)',
    defaultDesc: 'Repositório institucional da KU Leuven com produção científica multidisciplinar (Bélgica).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://lirias.kuleuven.be/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUtrechtRepoNetherlands(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uu_repo_nl',
    idPrefix: 'uu_repo_nl',
    sourceRepo: 'Utrecht Univ. Repo',
    defaultJournal: 'Utrecht University Repository',
    defaultDesc: 'Repositório institucional de acesso aberto da Universidade de Utrecht (Países Baixos).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dspace.library.uu.nl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchGtuGebzeTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gtu_tr',
    idPrefix: 'gtu_tr',
    sourceRepo: 'GTU Gebze Tech',
    defaultJournal: 'Gebze Technical University',
    defaultDesc: 'Repositório institucional da Gebze Technical University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.gtu.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchDicleTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dicle_tr',
    idPrefix: 'dicle_tr',
    sourceRepo: 'Dicle Univ.',
    defaultJournal: 'Dicle University',
    defaultDesc: 'Repositório de acesso aberto da Universidade Dicle (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.dicle.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchOmuSamsunTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/omu_tr',
    idPrefix: 'omu_tr',
    sourceRepo: 'OMU Samsun',
    defaultJournal: 'Ondokuz Mayıs University',
    defaultDesc: 'Repositório institucional da Ondokuz Mayıs University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.omu.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchComuCanakkaleTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/comu_tr',
    idPrefix: 'comu_tr',
    sourceRepo: 'COMU Çanakkale',
    defaultJournal: 'Çanakkale Onsekiz Mart University',
    defaultDesc: 'Repositório institucional da Çanakkale Onsekiz Mart University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.comu.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchPauPamukkaleTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/pau_tr',
    idPrefix: 'pau_tr',
    sourceRepo: 'PAU Pamukkale',
    defaultJournal: 'Pamukkale University (GCRIS)',
    defaultDesc: 'Repositório GCRIS da Pamukkale University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://gcris.pau.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIzuIstanbulTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/izu_tr',
    idPrefix: 'izu_tr',
    sourceRepo: 'IZU Istanbul',
    defaultJournal: 'Istanbul Sabahattin Zaim University',
    defaultDesc: 'Repositório aberto da Istanbul Sabahattin Zaim University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://openaccess.izu.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIhuIbnHaldunTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ihu_tr',
    idPrefix: 'ihu_tr',
    sourceRepo: 'IHU Ibn Haldun',
    defaultJournal: 'Ibn Haldun University',
    defaultDesc: 'Repositório de acesso aberto da Ibn Haldun University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://openaccess.ihu.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIpSantaremPortugal(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ipsantarem_pt',
    idPrefix: 'ipsantarem_pt',
    sourceRepo: 'IPSantarém Repositório',
    defaultJournal: 'Instituto Politécnico de Santarém',
    defaultDesc: 'Repositório Científico do Instituto Politécnico de Santarém (Portugal).',
    defaultLanguage: 'pt',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ipsantarem.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchKtisisCutCyprus(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cut_cy',
    idPrefix: 'cut_cy',
    sourceRepo: 'Ktisis CUT',
    defaultJournal: 'Cyprus University of Technology (Ktisis)',
    defaultDesc: 'Repositório institucional da Cyprus University of Technology (Chipre).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ktisis.cut.ac.cy/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnluLujanArgentina(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unlu_ar',
    idPrefix: 'unlu_ar',
    sourceRepo: 'RI UNLu Luján',
    defaultJournal: 'Universidad Nacional de Luján (RI UNLu)',
    defaultDesc: 'Repositório institucional da Universidad Nacional de Luján (Argentina).',
    defaultLanguage: 'es',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ri.unlu.edu.ar/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchBtuBursaTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/btu_tr',
    idPrefix: 'btu_tr',
    sourceRepo: 'Bursa Tech Univ.',
    defaultJournal: 'Bursa Technical University',
    defaultDesc: 'Repositório institucional da Bursa Technical University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.btu.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchBartinTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bartin_tr',
    idPrefix: 'bartin_tr',
    sourceRepo: 'Bartın Univ.',
    defaultJournal: 'Bartın University',
    defaultDesc: 'Repositório institucional da Bartın University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.bartin.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUskudarTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uskudar_tr',
    idPrefix: 'uskudar_tr',
    sourceRepo: 'Üsküdar Univ.',
    defaultJournal: 'Üsküdar University',
    defaultDesc: 'Repositório aberto da Üsküdar University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://openaccess.uskudar.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUsakTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usak_tr',
    idPrefix: 'usak_tr',
    sourceRepo: 'Uşak Univ.',
    defaultJournal: 'Uşak University',
    defaultDesc: 'Repositório institucional da Uşak University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.usak.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchSinopTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/sinop_tr',
    idPrefix: 'sinop_tr',
    sourceRepo: 'Sinop Univ.',
    defaultJournal: 'Sinop University',
    defaultDesc: 'Repositório institucional da Sinop University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.sinop.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchErzurumTechTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/erzurum_tr',
    idPrefix: 'erzurum_tr',
    sourceRepo: 'Erzurum Tech Univ.',
    defaultJournal: 'Erzurum Technical University',
    defaultDesc: 'Repositório institucional da Erzurum Technical University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.erzurum.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchOhuNigdeTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ohu_tr',
    idPrefix: 'ohu_tr',
    sourceRepo: 'Ömer Halisdemir Univ.',
    defaultJournal: 'Niğde Ömer Halisdemir University',
    defaultDesc: 'Repositório aberto da Niğde Ömer Halisdemir University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.ohu.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAdnanMenderesTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/adnan_tr',
    idPrefix: 'adnan_tr',
    sourceRepo: 'Aydın Adnan Menderes',
    defaultJournal: 'Aydın Adnan Menderes University',
    defaultDesc: 'Repositório institucional da Aydın Adnan Menderes University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://adudspace.adu.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCankiriKaratekinTurkey(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cankiri_tr',
    idPrefix: 'cankiri_tr',
    sourceRepo: 'Çankırı Karatekin',
    defaultJournal: 'Çankırı Karatekin University',
    defaultDesc: 'Repositório aberto da Çankırı Karatekin University (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://acikerisim.karatekin.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUtkTraceUsa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/utk_us',
    idPrefix: 'utk_us',
    sourceRepo: 'TRACE Tennessee',
    defaultJournal: 'University of Tennessee (TRACE)',
    defaultDesc: 'Repositório digital TRACE da University of Tennessee (EUA).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://trace.tennessee.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnimelbMinervaAustralia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unimelb_au',
    idPrefix: 'unimelb_au',
    sourceRepo: 'Minerva Access Melbourne',
    defaultJournal: 'University of Melbourne (Minerva Access)',
    defaultDesc: 'Repositório institucional da University of Melbourne (Austrália).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://minerva-access.unimelb.edu.au/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcsBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucs_br',
    idPrefix: 'ucs_br',
    sourceRepo: 'UCS Repositório',
    defaultJournal: 'Universidade de Caxias do Sul (UCS)',
    defaultDesc: 'Repositório institucional da Universidade de Caxias do Sul (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ucs.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIbictRidiBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ibict_br',
    idPrefix: 'ibict_br',
    sourceRepo: 'RIDI IBICT',
    defaultJournal: 'IBICT (RIDI)',
    defaultDesc: 'Repositório Institucional do Instituto Brasileiro de Informação em Ciência e Tecnologia.',
    defaultLanguage: 'pt',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://ridi.ibict.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIfrjBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifrj_br',
    idPrefix: 'ifrj_br',
    sourceRepo: 'IFRJ Repositório',
    defaultJournal: 'Instituto Federal do Rio de Janeiro (IFRJ)',
    defaultDesc: 'Repositório institucional do Instituto Federal do Rio de Janeiro (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.ifrj.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUniubeBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniube_br',
    idPrefix: 'uniube_br',
    sourceRepo: 'Uniube Repositório',
    defaultJournal: 'Universidade de Uberaba (Uniube)',
    defaultDesc: 'Repositório institucional da Universidade de Uberaba (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.uniube.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAdattarDebrecenHungary(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/adattar_hu',
    idPrefix: 'adattar_hu',
    sourceRepo: 'Adattár Debrecen',
    defaultJournal: 'University of Debrecen (Adattár)',
    defaultDesc: 'Repositório Dataverse de dados científicos abertos da Universidade de Debrecen (Hungria).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://adattar.unideb.hu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchEmuEstonia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/emu_ee',
    idPrefix: 'emu_ee',
    sourceRepo: 'EMU DSpace',
    defaultJournal: 'Estonian University of Life Sciences',
    defaultDesc: 'Repositório institucional da Estonian University of Life Sciences (Estônia).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dspace.emu.ee/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAnNajahPalestine(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/najah_ps',
    idPrefix: 'najah_ps',
    sourceRepo: 'An-Najah Repo',
    defaultJournal: 'An-Najah National University',
    defaultDesc: 'Repositório institucional da An-Najah National University (Palestina).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.najah.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchBracUnivBangladesh(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bracu_bd',
    idPrefix: 'bracu_bd',
    sourceRepo: 'BRAC Univ. Repo',
    defaultJournal: 'BRAC University',
    defaultDesc: 'Repositório institucional da BRAC University (Bangladesh).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://dspace.bracu.ac.bd/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchNorthSouthBangladesh(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nsu_bd',
    idPrefix: 'nsu_bd',
    sourceRepo: 'North South Univ.',
    defaultJournal: 'North South University',
    defaultDesc: 'Repositório aberto da North South University (Bangladesh).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repository.northsouth.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnivenSouthAfrica(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/univen_za',
    idPrefix: 'univen_za',
    sourceRepo: 'UniVen DSpace',
    defaultJournal: 'University of Venda',
    defaultDesc: 'Repositório institucional da University of Venda (África do Sul).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://univendspace.univen.ac.za/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchNasaJplDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/jpl_dv',
    idPrefix: 'jpl_dv',
    sourceRepo: 'NASA JPL Open Repository',
    defaultJournal: 'NASA Jet Propulsion Laboratory',
    defaultDesc: 'Repositório Dataverse do Jet Propulsion Laboratory (NASA, EUA).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.jpl.nasa.gov/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchMblwhoiDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/whoi_dv',
    idPrefix: 'whoi_dv',
    sourceRepo: 'MBLWHOI Library Dataverse',
    defaultJournal: 'Woods Hole Oceanographic Institution',
    defaultDesc: 'Repositório Dataverse oceanográfico e biológico (EUA).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.whoi.edu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchCsdaCzechDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/csda_dv',
    idPrefix: 'csda_dv',
    sourceRepo: 'CSDA Dataverse',
    defaultJournal: 'Czech Social Science Data Archive',
    defaultDesc: 'Arquivo de dados em ciências sociais da República Tcheca.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://archivdv.soc.cas.cz/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchAdpSloveniaDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/adp_dv',
    idPrefix: 'adp_dv',
    sourceRepo: 'ADP Dataverse',
    defaultJournal: 'Slovenian Social Science Data Archives',
    defaultDesc: 'Arquivo Esloveno de Dados em Ciências Sociais (Univ. de Ljubljana).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.adp.fdv.uni-lj.si/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDataverseLatvia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/lv_dv',
    idPrefix: 'lv_dv',
    sourceRepo: 'DataverseLV',
    defaultJournal: 'DataverseLV (Latvia)',
    defaultDesc: 'Repositório nacional Dataverse da Letônia.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dv.dataverse.lv/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchCidacsBrazilDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cidacs_dv',
    idPrefix: 'cidacs_dv',
    sourceRepo: 'CIDACS Dataverse',
    defaultJournal: 'CIDACS / Fiocruz Bahia',
    defaultDesc: 'Repositório de dados de saúde, epidemiologia e clima do CIDACS (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.cidacs.org/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenForestDataPoland(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ofd_dv',
    idPrefix: 'ofd_dv',
    sourceRepo: 'Open Forest Data',
    defaultJournal: 'Open Forest Data (Poland)',
    defaultDesc: 'Repositório Dataverse de dados florestais, ecológicos e climáticos (Polônia).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.openforestdata.pl/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchIssdaIrelandDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/issda_dv',
    idPrefix: 'issda_dv',
    sourceRepo: 'ISSDA Dataverse',
    defaultJournal: 'Irish Social Science Data Archive (UCD)',
    defaultDesc: 'Arquivo irlandês de dados em ciências sociais e saúde (UCD).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://issda.ucd.ie/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDataDoiEstonia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/datadoi_dv',
    idPrefix: 'datadoi_dv',
    sourceRepo: 'DATADOI',
    defaultJournal: 'University of Tartu (DATADOI)',
    defaultDesc: 'Repositório nacional de dados científicos da Estônia.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://datadoi.ee/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDataverseUkraine(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ua_dv',
    idPrefix: 'ua_dv',
    sourceRepo: 'DataverseUA',
    defaultJournal: 'National Academy of Sciences of Ukraine',
    defaultDesc: 'Repositório Dataverse da Academia Nacional de Ciências da Ucrânia.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://opendata.nas.gov.ua/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchHkustDataSpace(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hkust_dv',
    idPrefix: 'hkust_dv',
    sourceRepo: 'DataSpace@HKUST',
    defaultJournal: 'HKUST (DataSpace)',
    defaultDesc: 'Repositório Dataverse da Hong Kong University of Science and Technology.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataspace.ust.hk/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchIitItalyDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/iit_dv',
    idPrefix: 'iit_dv',
    sourceRepo: 'IIT Dataverse',
    defaultJournal: 'Istituto Italiano di Tecnologia',
    defaultDesc: 'Repositório de dados científicos do Istituto Italiano di Tecnologia (Itália).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.iit.it/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchVttiUsaDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/vtti_dv',
    idPrefix: 'vtti_dv',
    sourceRepo: 'VTTI Dataverse',
    defaultJournal: 'Virginia Tech Transportation Institute',
    defaultDesc: 'Repositório Dataverse de dados de transporte e segurança viária (EUA).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.vtti.vt.edu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchRsuLatviaDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/rsu_dv',
    idPrefix: 'rsu_dv',
    sourceRepo: 'RSU Dataverse',
    defaultJournal: 'Rīga Stradiņš University',
    defaultDesc: 'Repositório Dataverse biomédico e social da RSU (Letônia).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.rsu.lv/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchWyomingDataRepo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uwyo_dv',
    idPrefix: 'uwyo_dv',
    sourceRepo: 'Wyoming Data Repository',
    defaultJournal: 'University of Wyoming (ARCC)',
    defaultDesc: 'Repositório Dataverse de dados científicos da Univ. of Wyoming (EUA).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.arcc.uwyo.edu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchIpgpFranceDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ipgp_dv',
    idPrefix: 'ipgp_dv',
    sourceRepo: 'IPGP Research Collection',
    defaultJournal: 'Institut de Physique du Globe de Paris',
    defaultDesc: 'Coleção Dataverse de dados geofísicos e planetários do IPGP (França).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.ipgp.fr/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchBscSpainDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bsc_dv',
    idPrefix: 'bsc_dv',
    sourceRepo: 'BSC Dataverse',
    defaultJournal: 'Barcelona Supercomputing Center',
    defaultDesc: 'Repositório Dataverse do Barcelona Supercomputing Center (Espanha).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.bsc.es/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchRdaUnrArgentinaDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/rda_unr_dv',
    idPrefix: 'rda_unr_dv',
    sourceRepo: 'RDA-UNR Dataverse',
    defaultJournal: 'Universidad Nacional de Rosario (RDA-UNR)',
    defaultDesc: 'Repositório de dados acadêmicos da UNR (Argentina).',
    defaultLanguage: 'es',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.unr.edu.ar/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDareOldenburgGermany(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dare_uol_dv',
    idPrefix: 'dare_uol_dv',
    sourceRepo: 'DARE Oldenburg',
    defaultJournal: 'University of Oldenburg (DARE)',
    defaultDesc: 'Repositório Dataverse da Universidade de Oldenburg (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dare.uol.de/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchSoilDataMapBiomasBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/soildata_dv',
    idPrefix: 'soildata_dv',
    sourceRepo: 'SoilData MapBiomas',
    defaultJournal: 'MapBiomas SoilData',
    defaultDesc: 'Repositório aberto brasileiro de dados de solos e sustentabilidade.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://repositorio.soildata.mapbiomas.org/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDaticeIcelandDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/datice_dv',
    idPrefix: 'datice_dv',
    sourceRepo: 'DATICE',
    defaultJournal: 'University of Iceland (DATICE)',
    defaultDesc: 'Repositório nacional Dataverse da Islândia.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.rhi.hi.is/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDataPbUfpbBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/datapb_dv',
    idPrefix: 'datapb_dv',
    sourceRepo: 'DataPB UFPB',
    defaultJournal: 'Universidade Federal da Paraíba (DataPB)',
    defaultDesc: 'Repositório Dataverse de dados abertos da UFPB (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.ideal.ufpb.br/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchPolenDataHubPortugal(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/polen_fccn_dv',
    idPrefix: 'polen_fccn_dv',
    sourceRepo: 'POLEN DataHub FCCN',
    defaultJournal: 'FCCN POLEN DataHub',
    defaultDesc: 'Hub nacional de dados de investigação científica de Portugal.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://datahub.polen.fccn.pt/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchResilienciaChileDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/resiliencia_cl_dv',
    idPrefix: 'resiliencia_cl_dv',
    sourceRepo: 'Datos para Resiliencia',
    defaultJournal: 'Datos para Resiliencia (Chile)',
    defaultDesc: 'Repositório Dataverse chileno de dados sísmicos e de resiliência.',
    defaultLanguage: 'es',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://datospararesiliencia.cl/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchLoreListLuxembourg(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/lore_list_dv',
    idPrefix: 'lore_list_dv',
    sourceRepo: 'LORE LIST',
    defaultJournal: 'LORE LIST (Luxemburgo)',
    defaultDesc: 'Repositório aberto do Luxembourg Institute of Science and Technology.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://lore.list.lu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDaneBadawczeUwPoland(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uw_dane_dv',
    idPrefix: 'uw_dane_dv',
    sourceRepo: 'Dane Badawcze UW',
    defaultJournal: 'Dane Badawcze UW (Polônia)',
    defaultDesc: 'Repositório institucional de dados de pesquisa da Universidade de Varsóvia.',
    defaultLanguage: 'pl',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://danebadawcze.uw.edu.pl/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDatasetsUpPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/datasets_up_dv',
    idPrefix: 'datasets_up_dv',
    sourceRepo: 'DatasetsUP',
    defaultJournal: 'DatasetsUP (Peru)',
    defaultDesc: 'Repositório de dados de pesquisa da Universidad del Pacífico.',
    defaultLanguage: 'es',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://datasets.up.edu.pe/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchPolyuHongKongDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/polyu_dv',
    idPrefix: 'polyu_dv',
    sourceRepo: 'PolyU Data',
    defaultJournal: 'PolyU Data (Hong Kong)',
    defaultDesc: 'Repositório de dados de pesquisa da Hong Kong Polytechnic University.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://researchdata.lib.polyu.edu.hk/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDadosIpbPortugal(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dados_ipb_dv',
    idPrefix: 'dados_ipb_dv',
    sourceRepo: 'DADOS IPB',
    defaultJournal: 'DADOS IPB (Portugal)',
    defaultDesc: 'Repositório de dados de pesquisa do Instituto Politécnico de Bragança.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dados.ipb.pt/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchFgvBrazilDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fgv_dv',
    idPrefix: 'fgv_dv',
    sourceRepo: 'FGV Dataverse',
    defaultJournal: 'FGV Dataverse (Brasil)',
    defaultDesc: 'Repositório de dados de pesquisa da Fundação Getulio Vargas.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.fgv.br/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDeicDenmarkDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/deic_dv',
    idPrefix: 'deic_dv',
    sourceRepo: 'DeiC Dataverse',
    defaultJournal: 'DeiC Dataverse (Dinamarca)',
    defaultDesc: 'Repositório nacional dinamarquês de dados científicos.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.deic.dk/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchIfdcUsaDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifdc_dv',
    idPrefix: 'ifdc_dv',
    sourceRepo: 'IFDC Dataverse',
    defaultJournal: 'IFDC Dataverse (EUA)',
    defaultDesc: 'Repositório de dados agrícolas e fertilidade do solo do IFDC.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.ifdc.org/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchMinCulturaColombiaDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/mincultura_dv',
    idPrefix: 'mincultura_dv',
    sourceRepo: 'MinCultura Artes',
    defaultJournal: 'MinCultura Artes (Colômbia)',
    defaultDesc: 'Repositório Dataverse do Ministerio de las Culturas, las Artes y los Saberes.',
    defaultLanguage: 'es',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://investigacionartes.mincultura.gov.co/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUsachChileDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usach_dv',
    idPrefix: 'usach_dv',
    sourceRepo: 'USACH Datos',
    defaultJournal: 'USACH Datos (Chile)',
    defaultDesc: 'Repositório de dados de pesquisa da Universidad de Santiago de Chile.',
    defaultLanguage: 'es',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://datos.usach.cl/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUffBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uff_br',
    idPrefix: 'uff_br',
    sourceRepo: 'RI UFF',
    defaultJournal: 'RI UFF (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Federal Fluminense.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://app.uff.br/riuff/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnebBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uneb_br',
    idPrefix: 'uneb_br',
    sourceRepo: 'Saber Aberto UNEB',
    defaultJournal: 'Saber Aberto UNEB (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade do Estado da Bahia.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://saberaberto.uneb.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchStjBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/stj_br',
    idPrefix: 'stj_br',
    sourceRepo: 'BDJur STJ',
    defaultJournal: 'BDJur STJ (Brasil)',
    defaultDesc: 'Biblioteca Digital Jurídica do Superior Tribunal de Justiça.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://bdjur.stj.jus.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUniceubBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniceub_br',
    idPrefix: 'uniceub_br',
    sourceRepo: 'RI UniCEUB',
    defaultJournal: 'RI UniCEUB (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do Centro Universitário de Brasília.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uniceub.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnifranBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifran_br',
    idPrefix: 'unifran_br',
    sourceRepo: 'RI UNIFRAN',
    defaultJournal: 'RI UNIFRAN (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade de Franca.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unifran.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnitBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unit_br',
    idPrefix: 'unit_br',
    sourceRepo: 'OpenRIT UNIT',
    defaultJournal: 'OpenRIT UNIT (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do Grupo Tiradentes (UNIT).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://openrit.grupotiradentes.com/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIdpBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/idp_br',
    idPrefix: 'idp_br',
    sourceRepo: 'RI IDP',
    defaultJournal: 'RI IDP (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do IDP (Brasília).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.idp.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchMuseuGoeldiBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/mpeg_br',
    idPrefix: 'mpeg_br',
    sourceRepo: 'RI Museu Goeldi',
    defaultJournal: 'RI Museu Goeldi MPEG (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do Museu Paraense Emílio Goeldi.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.museu-goeldi.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnicapBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unicap_br',
    idPrefix: 'unicap_br',
    sourceRepo: 'TEDE UNICAP',
    defaultJournal: 'TEDE UNICAP (Brasil)',
    defaultDesc: 'Biblioteca digital de teses e dissertações da Universidade Católica de Pernambuco.',
    defaultLanguage: 'pt',
    defaultType: 'thesis',
    portalUrlBuilder: (q) => `https://tede2.unicap.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchStfBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/stf_br',
    idPrefix: 'stf_br',
    sourceRepo: 'Biblioteca Digital STF',
    defaultJournal: 'Biblioteca Digital STF (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do Supremo Tribunal Federal.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://bibliotecadigital.stf.jus.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUvvBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uvv_br',
    idPrefix: 'uvv_br',
    sourceRepo: 'RI UVV',
    defaultJournal: 'RI UVV (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Vila Velha.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uvv.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUernBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uern_br',
    idPrefix: 'uern_br',
    sourceRepo: 'RI UERN',
    defaultJournal: 'RI UERN (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade do Estado do Rio Grande do Norte.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uern.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEmbrapaRedapeBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/embrapa_redape_dv',
    idPrefix: 'embrapa_redape_dv',
    sourceRepo: 'Redape Embrapa',
    defaultJournal: 'Redape Embrapa (Brasil)',
    defaultDesc: 'Repositório Dataverse de dados de pesquisa agropecuária da Embrapa.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.redape.dados.embrapa.br/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchIfprBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifpr_br',
    idPrefix: 'ifpr_br',
    sourceRepo: 'RI IFPR',
    defaultJournal: 'RI IFPR (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do Instituto Federal do Paraná.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.ifpr.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchMpfBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/mpf_br',
    idPrefix: 'mpf_br',
    sourceRepo: 'BD MPF',
    defaultJournal: 'BD MPF (Brasil)',
    defaultDesc: 'Biblioteca Digital do Ministério Público Federal.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://bibliotecadigital.mpf.mp.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchSgbCprmBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/sgb_br',
    idPrefix: 'sgb_br',
    sourceRepo: 'RIGeo SGB/CPRM',
    defaultJournal: 'RIGeo SGB/CPRM (Brasil)',
    defaultDesc: 'Repositório Institucional de Geociências do Serviço Geológico do Brasil.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://rigeo.sgb.gov.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUepbBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uepb_br',
    idPrefix: 'uepb_br',
    sourceRepo: 'RI UEPB',
    defaultJournal: 'RI UEPB (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Estadual da Paraíba.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uepb.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnifoaBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifoa_br',
    idPrefix: 'unifoa_br',
    sourceRepo: 'RI UniFOA',
    defaultJournal: 'RI UniFOA (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do Centro Universitário de Volta Redonda.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unifoa.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUergsBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uergs_br',
    idPrefix: 'uergs_br',
    sourceRepo: 'RI UERGS',
    defaultJournal: 'RI UERGS (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Estadual do Rio Grande do Sul.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uergs.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCetemMineralisBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cetem_br',
    idPrefix: 'cetem_br',
    sourceRepo: 'Mineralis CETEM',
    defaultJournal: 'Mineralis CETEM (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do Centro de Tecnologia Mineral.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://mineralis.cetem.gov.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIbictRepoBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ibict_repo_br',
    idPrefix: 'ibict_repo_br',
    sourceRepo: 'RI IBICT',
    defaultJournal: 'RI IBICT (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do IBICT.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.ibict.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchTjmgBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/tjmg_br',
    idPrefix: 'tjmg_br',
    sourceRepo: 'BD TJMG',
    defaultJournal: 'BD TJMG (Brasil)',
    defaultDesc: 'Biblioteca Digital do Tribunal de Justiça de Minas Gerais.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://bd.tjmg.jus.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCefetRjBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cefetrj_br',
    idPrefix: 'cefetrj_br',
    sourceRepo: 'RI CEFET-RJ',
    defaultJournal: 'RI CEFET-RJ (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do CEFET-RJ.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.cefet-rj.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnesparBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unespar_br',
    idPrefix: 'unespar_br',
    sourceRepo: 'RI UNESPAR',
    defaultJournal: 'RI UNESPAR (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Estadual do Paraná.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unespar.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUenpBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uenp_br',
    idPrefix: 'uenp_br',
    sourceRepo: 'RI UENP',
    defaultJournal: 'RI UENP (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Estadual do Norte do Paraná.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uenp.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnimontesBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unimontes_br',
    idPrefix: 'unimontes_br',
    sourceRepo: 'RI Unimontes',
    defaultJournal: 'RI Unimontes (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Estadual de Montes Claros.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unimontes.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcsalBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucsal_br',
    idPrefix: 'ucsal_br',
    sourceRepo: 'RI UCSAL',
    defaultJournal: 'RI UCSAL (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Católica do Salvador.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://ri.ucsal.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfopaBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufopa_br',
    idPrefix: 'ufopa_br',
    sourceRepo: 'RI UFOPA',
    defaultJournal: 'RI UFOPA (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Federal do Oeste do Pará.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.ufopa.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnialfaBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unialfa_br',
    idPrefix: 'unialfa_br',
    sourceRepo: 'RI UNIALFA',
    defaultJournal: 'RI UNIALFA (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do Centro Universitário Alves Faria.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unialfa.com.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCesupaBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cesupa_br',
    idPrefix: 'cesupa_br',
    sourceRepo: 'RI CESUPA',
    defaultJournal: 'RI CESUPA (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do Centro Universitário do Estado do Pará.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.cesupa.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCetesbBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cetesb_br',
    idPrefix: 'cetesb_br',
    sourceRepo: 'RI CETESB',
    defaultJournal: 'RI CETESB (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da CETESB (São Paulo).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.cetesb.sp.gov.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnifevBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifev_br',
    idPrefix: 'unifev_br',
    sourceRepo: 'RI UNIFEV',
    defaultJournal: 'RI UNIFEV (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do Centro Universitário de Votuporanga.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unifev.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchMetodistaBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/metodista_br',
    idPrefix: 'metodista_br',
    sourceRepo: 'RI Metodista',
    defaultJournal: 'RI Metodista (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Metodista de São Paulo.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.metodista.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnivasfBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/univasf_br',
    idPrefix: 'univasf_br',
    sourceRepo: 'RI UNIVASF',
    defaultJournal: 'RI UNIVASF (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Federal do Vale do São Francisco.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.univasf.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnimarBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unimar_br',
    idPrefix: 'unimar_br',
    sourceRepo: 'RI UNIMAR',
    defaultJournal: 'RI UNIMAR (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade de Marília.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unimar.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIzSpBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/iz_sp_br',
    idPrefix: 'iz_sp_br',
    sourceRepo: 'RI IZ-SP',
    defaultJournal: 'RI IZ-SP (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do Instituto de Zootecnia de São Paulo.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.iz.sp.gov.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIacSpBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/iac_br',
    idPrefix: 'iac_br',
    sourceRepo: 'RI IAC',
    defaultJournal: 'RI IAC (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do Instituto Agronômico de Campinas.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.iac.sp.gov.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUemgBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uemg_br',
    idPrefix: 'uemg_br',
    sourceRepo: 'RI UEMG',
    defaultJournal: 'RI UEMG (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade do Estado de Minas Gerais.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uemg.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchTrt12Brazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/trt12_br',
    idPrefix: 'trt12_br',
    sourceRepo: 'BD TRT-12',
    defaultJournal: 'BD TRT-12 (Brasil)',
    defaultDesc: 'Biblioteca digital DSpace 7 do Tribunal Regional do Trabalho da 12ª Região (SC).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://dspace.trt12.jus.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIfesBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifes_br',
    idPrefix: 'ifes_br',
    sourceRepo: 'RI IFES',
    defaultJournal: 'RI IFES (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do Instituto Federal do Espírito Santo.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.ifes.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUscsBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uscs_br',
    idPrefix: 'uscs_br',
    sourceRepo: 'RI USCS',
    defaultJournal: 'RI USCS (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Municipal de São Caetano do Sul.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uscs.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchPucCampinasBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/puccamp_br',
    idPrefix: 'puccamp_br',
    sourceRepo: 'RI PUC-Campinas',
    defaultJournal: 'RI PUC-Campinas (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Pontifícia Universidade Católica de Campinas.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.sis.puc-campinas.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchDomHelderBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/domhelder_br',
    idPrefix: 'domhelder_br',
    sourceRepo: 'RI Dom Helder',
    defaultJournal: 'RI Dom Helder (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Escola Superior Dom Helder Câmara.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.domhelder.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchTjpaBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/tjpa_br',
    idPrefix: 'tjpa_br',
    sourceRepo: 'BD TJPA',
    defaultJournal: 'BD TJPA (Brasil)',
    defaultDesc: 'Biblioteca digital DSpace 7 do Tribunal de Justiça do Estado do Pará.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://bibliotecadigital.tjpa.jus.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchDepositaDadosBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/depositadados_dv',
    idPrefix: 'depositadados_dv',
    sourceRepo: 'Deposita Dados IBICT',
    defaultJournal: 'Deposita Dados IBICT (Brasil)',
    defaultDesc: 'Repositório Dataverse de dados de pesquisa científica mantido pelo IBICT.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://depositadados.ibict.br/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUnematBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unemat_br',
    idPrefix: 'unemat_br',
    sourceRepo: 'RI UNEMAT',
    defaultJournal: 'RI UNEMAT (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade do Estado de Mato Grosso.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unemat.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfgRdpBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufg_rdp_dv',
    idPrefix: 'ufg_rdp_dv',
    sourceRepo: 'RDP UFG',
    defaultJournal: 'RDP UFG (Brasil)',
    defaultDesc: 'Repositório Dataverse de dados de pesquisa da Universidade Federal de Goiás.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dadosdepesquisa.ufg.br/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchLattesDataBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/lattesdata_dv',
    idPrefix: 'lattesdata_dv',
    sourceRepo: 'LattesData CNPq',
    defaultJournal: 'LattesData CNPq (Brasil)',
    defaultDesc: 'Repositório Dataverse oficial de dados científicos do CNPq (LattesData).',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://lattesdata.cnpq.br/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchIftoBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifto_br',
    idPrefix: 'ifto_br',
    sourceRepo: 'RI IFTO',
    defaultJournal: 'RI IFTO (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 do Instituto Federal do Tocantins.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.ifto.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIrisPaho(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/iris_paho',
    idPrefix: 'iris_paho',
    sourceRepo: 'IRIS OPAS/OMS',
    defaultJournal: 'IRIS OPAS/OMS (Brasil/Américas)',
    defaultDesc: 'Repositório institucional DSpace 7 da Organização Pan-Americana da Saúde (OPAS/OMS).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://iris.paho.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUdescBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udesc_br',
    idPrefix: 'udesc_br',
    sourceRepo: 'RI UDESC',
    defaultJournal: 'RI UDESC (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade do Estado de Santa Catarina.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.udesc.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchInepRiepBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/inep_riep_br',
    idPrefix: 'inep_riep_br',
    sourceRepo: 'RIEP INEP',
    defaultJournal: 'RIEP INEP (Brasil)',
    defaultDesc: 'Repositório Institucional de Estudos e Pesquisas Educacionais (DSpace 8) do INEP.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://riep.inep.gov.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUsbColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usb_co',
    idPrefix: 'usb_co',
    sourceRepo: 'BD USB',
    defaultJournal: 'BD USB (Colômbia)',
    defaultDesc: 'Biblioteca digital DSpace 7 da Universidad de San Buenaventura (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://bibliotecadigital.usb.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUniatlanticoColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniatlantico_co',
    idPrefix: 'uniatlantico_co',
    sourceRepo: 'RI Uniatlántico',
    defaultJournal: 'RI Uniatlántico (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad del Atlántico (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uniatlantico.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUbiPortugal(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ubi_pt',
    idPrefix: 'ubi_pt',
    sourceRepo: 'uBibliorum UBI',
    defaultJournal: 'uBibliorum UBI (Portugal)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade da Beira Interior (Portugal).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://ubibliorum.ubi.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIpleiriaPortugal(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ipleiria_pt',
    idPrefix: 'ipleiria_pt',
    sourceRepo: 'IC-Online IPLeiria',
    defaultJournal: 'IC-Online IPLeiria (Portugal)',
    defaultDesc: 'Repositório institucional DSpace 7 do Politécnico de Leiria (Portugal).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://iconline.ipleiria.pt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpMaputoMozambique(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/up_mz',
    idPrefix: 'up_mz',
    sourceRepo: 'RI UP Maputo',
    defaultJournal: 'RI UP Maputo (Moçambique)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Pedagógica de Maputo (CPLP).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.up.ac.mz/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnBosqueColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unbosque_co',
    idPrefix: 'unbosque_co',
    sourceRepo: 'RI Univ. El Bosque',
    defaultJournal: 'RI Univ. El Bosque (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad El Bosque.',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unbosque.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUniCordobaColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unicordoba_co',
    idPrefix: 'unicordoba_co',
    sourceRepo: 'RI Univ. de Córdoba',
    defaultJournal: 'RI Univ. de Córdoba (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad de Córdoba (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unicordoba.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUtTolimaColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ut_co',
    idPrefix: 'ut_co',
    sourceRepo: 'RI Univ. del Tolima',
    defaultJournal: 'RI Univ. del Tolima (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad del Tolima (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repository.ut.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcnColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucn_co',
    idPrefix: 'ucn_co',
    sourceRepo: 'RI UCN',
    defaultJournal: 'RI UCN (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Fundación Universitaria Católica del Norte.',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.ucn.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUCaldasColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucaldas_co',
    idPrefix: 'ucaldas_co',
    sourceRepo: 'RI Univ. de Caldas',
    defaultJournal: 'RI Univ. de Caldas (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad de Caldas (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.ucaldas.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCguBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cgu_br',
    idPrefix: 'cgu_br',
    sourceRepo: 'Base de Conhecimento CGU',
    defaultJournal: 'Base de Conhecimento CGU (Brasil)',
    defaultDesc: 'Base de conhecimento institucional DSpace 7 da Controladoria-Geral da União (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://basedeconhecimento.cgu.gov.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEspMgBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/esp_mg_br',
    idPrefix: 'esp_mg_br',
    sourceRepo: 'RI ESP-MG',
    defaultJournal: 'RI ESP-MG (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Escola de Saúde Pública de Minas Gerais (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.institucional.esp.mg.gov.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnfvPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unfv_pe',
    idPrefix: 'unfv_pe',
    sourceRepo: 'RI UNFV',
    defaultJournal: 'RI UNFV (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional Federico Villarreal (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unfv.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpeuPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/upeu_pe',
    idPrefix: 'upeu_pe',
    sourceRepo: 'RI UPeU',
    defaultJournal: 'RI UPeU (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Peruana Unión (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.upeu.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnapPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unap_pe',
    idPrefix: 'unap_pe',
    sourceRepo: 'RI UNAP Puno',
    defaultJournal: 'RI UNAP Puno (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional del Altiplano (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unap.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnjbgPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unjbg_pe',
    idPrefix: 'unjbg_pe',
    sourceRepo: 'RI UNJBG Tacna',
    defaultJournal: 'RI UNJBG Tacna (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional Jorge Basadre Grohmann (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unjbg.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUncPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unc_pe',
    idPrefix: 'unc_pe',
    sourceRepo: 'RI UNC Cajamarca',
    defaultJournal: 'RI UNC Cajamarca (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional de Cajamarca (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unc.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUssChile(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uss_cl',
    idPrefix: 'uss_cl',
    sourceRepo: 'RI USS',
    defaultJournal: 'RI USS (Chile)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad San Sebastián (Chile).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uss.cl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnschPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unsch_pe',
    idPrefix: 'unsch_pe',
    sourceRepo: 'RI UNSCH Ayacucho',
    defaultJournal: 'RI UNSCH Ayacucho (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional de San Cristóbal de Huamanga (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unsch.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchRpsicoArgentina(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/rpsico_ar',
    idPrefix: 'rpsico_ar',
    sourceRepo: 'RPSico UNMdP',
    defaultJournal: 'RPSico UNMdP (Argentina)',
    defaultDesc: 'Repositório temático DSpace 7 da Facultad de Psicología da Universidad Nacional de Mar del Plata (Argentina).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://rpsico.mdp.edu.ar/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnamadPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unamad_pe',
    idPrefix: 'unamad_pe',
    sourceRepo: 'RI UNAMAD',
    defaultJournal: 'RI UNAMAD (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional Amazónica de Madre de Dios (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unamad.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnjPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unj_pe',
    idPrefix: 'unj_pe',
    sourceRepo: 'RI UNJ Jaén',
    defaultJournal: 'RI UNJ Jaén (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional de Jaén (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unj.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchTrt3Brazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/trt3_br',
    idPrefix: 'trt3_br',
    sourceRepo: 'BD TRT-3',
    defaultJournal: 'BD TRT-3 (Brasil)',
    defaultDesc: 'Biblioteca digital DSpace 7 do Tribunal Regional do Trabalho da 3ª Região — Minas Gerais (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://as1.trt3.jus.br/bd-trt3/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCamaraDeputadosBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/camara_br',
    idPrefix: 'camara_br',
    sourceRepo: 'BD Câmara dos Deputados',
    defaultJournal: 'BD Câmara dos Deputados (Brasil)',
    defaultDesc: 'Biblioteca digital DSpace 7 da Câmara dos Deputados (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://bd.camara.leg.br/bd/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUmngColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/umng_co',
    idPrefix: 'umng_co',
    sourceRepo: 'RI UMNG',
    defaultJournal: 'RI UMNG (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Militar Nueva Granada (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repository.unimilitar.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchItesoMexico(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/iteso_mx',
    idPrefix: 'iteso_mx',
    sourceRepo: 'REI ITESO',
    defaultJournal: 'REI ITESO (México)',
    defaultDesc: 'Repositório institucional DSpace 7 do Instituto Tecnológico y de Estudios Superiores de Occidente (México).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://rei.iteso.mx/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUtemChile(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/utem_cl',
    idPrefix: 'utem_cl',
    sourceRepo: 'RI UTEM',
    defaultJournal: 'RI UTEM (Chile)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Tecnológica Metropolitana (Chile).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.utem.cl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnicaPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unica_pe',
    idPrefix: 'unica_pe',
    sourceRepo: 'RI UNICA Ica',
    defaultJournal: 'RI UNICA Ica (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional San Luis Gonzaga (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unica.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchElPoliColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/elpoli_co',
    idPrefix: 'elpoli_co',
    sourceRepo: 'RI El Poli',
    defaultJournal: 'RI El Poli (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 do Politécnico Colombiano Jaime Isaza Cadavid (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.elpoli.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUdcaColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udca_co',
    idPrefix: 'udca_co',
    sourceRepo: 'RI U.D.C.A',
    defaultJournal: 'RI U.D.C.A (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad de Ciencias Aplicadas y Ambientales (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repository.udca.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUscoColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usco_co',
    idPrefix: 'usco_co',
    sourceRepo: 'RI USCO',
    defaultJournal: 'RI USCO (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Surcolombiana (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositoriousco.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnambaPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unamba_pe',
    idPrefix: 'unamba_pe',
    sourceRepo: 'RI UNAMBA Apurímac',
    defaultJournal: 'RI UNAMBA Apurímac (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional Micaela Bastidas de Apurímac (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unamba.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUdhPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udh_pe',
    idPrefix: 'udh_pe',
    sourceRepo: 'RI UDH Huánuco',
    defaultJournal: 'RI UDH Huánuco (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad de Huánuco (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.udh.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnjuArgentina(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unju_ar',
    idPrefix: 'unju_ar',
    sourceRepo: 'RI UNJu Jujuy',
    defaultJournal: 'RI UNJu Jujuy (Argentina)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional de Jujuy (Argentina).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://ri.unju.edu.ar/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfamBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufam_br',
    idPrefix: 'ufam_br',
    sourceRepo: 'RIU UFAM',
    defaultJournal: 'RIU UFAM (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Federal do Amazonas (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://riu.ufam.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUeaBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uea_br',
    idPrefix: 'uea_br',
    sourceRepo: 'RI UEA',
    defaultJournal: 'RI UEA (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade do Estado do Amazonas (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://ri.uea.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUemasulBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uemasul_br',
    idPrefix: 'uemasul_br',
    sourceRepo: 'RI UEMASUL',
    defaultJournal: 'RI UEMASUL (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Estadual da Região Tocantina do Maranhão (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uemasul.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcpColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucp_co',
    idPrefix: 'ucp_co',
    sourceRepo: 'RI UCP Pereira',
    defaultJournal: 'RI UCP Pereira (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Católica de Pereira (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.ucp.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCesColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ces_co',
    idPrefix: 'ces_co',
    sourceRepo: 'RI CES Medellín',
    defaultJournal: 'RI CES Medellín (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad CES (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repository.ces.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUMarianaColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/umariana_co',
    idPrefix: 'umariana_co',
    sourceRepo: 'RI Univ. Mariana',
    defaultJournal: 'RI Univ. Mariana (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Mariana (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.umariana.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEanColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ean_co',
    idPrefix: 'ean_co',
    sourceRepo: 'RI Univ. EAN',
    defaultJournal: 'RI Univ. EAN (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad EAN (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repository.universidadean.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUniquindioColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniquindio_co',
    idPrefix: 'uniquindio_co',
    sourceRepo: 'BD Uniquindío',
    defaultJournal: 'BD Uniquindío (Colômbia)',
    defaultDesc: 'Biblioteca digital DSpace 7 da Universidad del Quindío (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://bdigital.uniquindio.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnibagueColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unibague_co',
    idPrefix: 'unibague_co',
    sourceRepo: 'RI Unibagué',
    defaultJournal: 'RI Unibagué (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad de Ibagué (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unibague.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUntumbesPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/untumbes_pe',
    idPrefix: 'untumbes_pe',
    sourceRepo: 'RI UNTumbes',
    defaultJournal: 'RI UNTumbes (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional de Tumbes (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.untumbes.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcundinamarcaColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucundinamarca_co',
    idPrefix: 'ucundinamarca_co',
    sourceRepo: 'RI UCundinamarca',
    defaultJournal: 'RI UCundinamarca (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad de Cundinamarca (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.ucundinamarca.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUwienerPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uwiener_pe',
    idPrefix: 'uwiener_pe',
    sourceRepo: 'RI Univ. Wiener',
    defaultJournal: 'RI Univ. Wiener (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Privada Norbert Wiener (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uwiener.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchPmgoBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/pmgo_br',
    idPrefix: 'pmgo_br',
    sourceRepo: 'DSpace PMGO',
    defaultJournal: 'DSpace PMGO (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Polícia Militar do Estado de Goiás (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://dspace.pm.go.gov.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCmmgBrazil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cmmg_br',
    idPrefix: 'cmmg_br',
    sourceRepo: 'RI CMMG',
    defaultJournal: 'RI CMMG (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Faculdade Ciências Médicas de Minas Gerais (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.cmmg.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcacueEcuador(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucacue_ec',
    idPrefix: 'ucacue_ec',
    sourceRepo: 'RI UCACUE',
    defaultJournal: 'RI UCACUE (Equador)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Católica de Cuenca (Equador).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://dspace.ucacue.edu.ec/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUahChile(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uah_cl',
    idPrefix: 'uah_cl',
    sourceRepo: 'RI UAH',
    defaultJournal: 'RI UAH (Chile)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Alberto Hurtado (Chile).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uahurtado.cl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUabcMexico(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uabc_mx',
    idPrefix: 'uabc_mx',
    sourceRepo: 'RI UABC',
    defaultJournal: 'RI UABC (México)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Autónoma de Baja California (México).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorioinstitucional.uabc.mx/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpMexico(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/up_mx',
    idPrefix: 'up_mx',
    sourceRepo: 'Scripta UP',
    defaultJournal: 'Scripta UP (México)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Panamericana (México).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://scripta.up.edu.mx/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUarmPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uarm_pe',
    idPrefix: 'uarm_pe',
    sourceRepo: 'RI UARM',
    defaultJournal: 'RI UARM (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Antonio Ruiz de Montoya (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uarm.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUvMexico(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uv_mx',
    idPrefix: 'uv_mx',
    sourceRepo: 'CDigital UV',
    defaultJournal: 'CDigital UV (México)',
    defaultDesc: 'Coleção digital DSpace 7 da Universidad Veracruzana (México).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://cdigital.uv.mx/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUdemMexico(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udem_mx',
    idPrefix: 'udem_mx',
    sourceRepo: 'RI UDEM',
    defaultJournal: 'RI UDEM (México)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad de Monterrey (México).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.udem.edu.mx/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIberoMexico(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ibero_mx',
    idPrefix: 'ibero_mx',
    sourceRepo: 'RI IBERO',
    defaultJournal: 'RI IBERO (México)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Iberoamericana Ciudad de México.',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://ri.ibero.mx/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUtnCostaRica(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/utn_cr',
    idPrefix: 'utn_cr',
    sourceRepo: 'RI UTN Costa Rica',
    defaultJournal: 'RI UTN (Costa Rica)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Técnica Nacional (Costa Rica).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.utn.ac.cr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUniclaretianaColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniclaretiana_co',
    idPrefix: 'uniclaretiana_co',
    sourceRepo: 'RI Uniclaretiana',
    defaultJournal: 'RI Uniclaretiana (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Fundación Universitaria Claretiana (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uniclaretiana.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfsjBrasil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufsj_br',
    idPrefix: 'ufsj_br',
    sourceRepo: 'RI UFSJ',
    defaultJournal: 'RI UFSJ (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Federal de São João del-Rei (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.ufsj.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnifalBrasil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifal_br',
    idPrefix: 'unifal_br',
    sourceRepo: 'RI UNIFAL-MG',
    defaultJournal: 'RI UNIFAL-MG (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Federal de Alfenas (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unifal-mg.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUrosarioColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/urosario_co',
    idPrefix: 'urosario_co',
    sourceRepo: 'RI Univ. del Rosario',
    defaultJournal: 'RI Univ. del Rosario (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad del Rosario (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repository.urosario.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUdecChile(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udec_cl',
    idPrefix: 'udec_cl',
    sourceRepo: 'RI UdeC',
    defaultJournal: 'RI UdeC (Chile)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad de Concepción (Chile).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.udec.cl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnasPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unas_pe',
    idPrefix: 'unas_pe',
    sourceRepo: 'RI UNAS',
    defaultJournal: 'RI UNAS (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional Agraria de la Selva (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unas.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUjatMexico(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ujat_mx',
    idPrefix: 'ujat_mx',
    sourceRepo: 'RI UJAT',
    defaultJournal: 'RI UJAT (México)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Juárez Autónoma de Tabasco (México).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://ri.ujat.mx/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUftChile(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uft_cl',
    idPrefix: 'uft_cl',
    sourceRepo: 'RI UFT',
    defaultJournal: 'RI UFT (Chile)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Finis Terrae (Chile).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uft.cl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUvmChile(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uvm_cl',
    idPrefix: 'uvm_cl',
    sourceRepo: 'RI UVM',
    defaultJournal: 'RI UVM (Chile)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Viña del Mar (Chile).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uvm.cl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnlzArgentina(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unlz_ar',
    idPrefix: 'unlz_ar',
    sourceRepo: 'RI UNLZ',
    defaultJournal: 'RI UNLZ (Argentina)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional de Lomas de Zamora (Argentina).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unlz.edu.ar/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnahPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unah_pe',
    idPrefix: 'unah_pe',
    sourceRepo: 'RI UNAH',
    defaultJournal: 'RI UNAH (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional Autónoma de Huanta (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unah.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnseArgentina(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unse_ar',
    idPrefix: 'unse_ar',
    sourceRepo: 'RI UNSE',
    defaultJournal: 'RI UNSE (Argentina)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional de Santiago del Estero (Argentina).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unse.edu.ar/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcentralChile(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucentral_cl',
    idPrefix: 'ucentral_cl',
    sourceRepo: 'RI UCentral',
    defaultJournal: 'RI UCentral (Chile)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Central de Chile.',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.ucentral.cl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUjiEspanha(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uji_es',
    idPrefix: 'uji_es',
    sourceRepo: 'Repositori UJI',
    defaultJournal: 'Repositori UJI (Espanha)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universitat Jaume I (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositori.uji.es/xmlui/discover?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpctEspanha(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/upct_es',
    idPrefix: 'upct_es',
    sourceRepo: 'RI UPCT',
    defaultJournal: 'RI UPCT (Espanha)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Politécnica de Cartagena (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.upct.es/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnileonEspanha(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unileon_es',
    idPrefix: 'unileon_es',
    sourceRepo: 'BULERIA ULE',
    defaultJournal: 'BULERIA ULE (Espanha)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad de León (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://buleria.unileon.es/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUctPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uct_pe',
    idPrefix: 'uct_pe',
    sourceRepo: 'RI UCT',
    defaultJournal: 'RI UCT (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Católica de Trujillo (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uct.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUmhEspanha(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/umh_es',
    idPrefix: 'umh_es',
    sourceRepo: 'RI UMH',
    defaultJournal: 'RI UMH (Espanha)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Miguel Hernández de Elche (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://dspace.umh.es/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchZamoranoHonduras(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zamorano_hn',
    idPrefix: 'zamorano_hn',
    sourceRepo: 'BD Zamorano',
    defaultJournal: 'BD Zamorano (Honduras)',
    defaultDesc: 'Biblioteca digital DSpace 7 da Universidad Zamorano (Honduras).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://bdigital.zamorano.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnaeEquador(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unae_ec',
    idPrefix: 'unae_ec',
    sourceRepo: 'RI UNAE',
    defaultJournal: 'RI UNAE (Equador)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional de Educación (Equador).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unae.edu.ec/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUeesEquador(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uees_ec',
    idPrefix: 'uees_ec',
    sourceRepo: 'RI UEES',
    defaultJournal: 'RI UEES (Equador)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Espíritu Santo (Equador).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uees.edu.ec/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchOrtUruguai(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ort_uy',
    idPrefix: 'ort_uy',
    sourceRepo: 'RAD ORT Uruguay',
    defaultJournal: 'RAD ORT (Uruguai)',
    defaultDesc: 'Repositório acadêmico DSpace 7 da Universidad ORT Uruguay (Uruguai).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://rad.ort.edu.uy/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcjcEspanha(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucjc_es',
    idPrefix: 'ucjc_es',
    sourceRepo: 'RI UCJC',
    defaultJournal: 'RI UCJC (Espanha)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Camilo José Cela (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.ucjc.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpecEquador(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/upec_ec',
    idPrefix: 'upec_ec',
    sourceRepo: 'RI UPEC',
    defaultJournal: 'RI UPEC (Equador)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Politécnica Estatal del Carchi (Equador).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.upec.edu.ec/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnajPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unaj_pe',
    idPrefix: 'unaj_pe',
    sourceRepo: 'RI UNAJ',
    defaultJournal: 'RI UNAJ (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional de Juliaca (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unaj.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAliciaPeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/alicia_pe',
    idPrefix: 'alicia_pe',
    sourceRepo: 'ALICIA CONCYTEC Peru',
    defaultJournal: 'ALICIA CONCYTEC (Peru)',
    defaultDesc: 'Agregador nacional VuFind de ciência aberta do Peru (CONCYTEC).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://alicia.concytec.gob.pe/vufind/Search/Results?lookfor=${encodeURIComponent(q)}`,
  });
}

export async function searchRraaeEquador(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/rraae_ec',
    idPrefix: 'rraae_ec',
    sourceRepo: 'RRAAE CEDIA Equador',
    defaultJournal: 'RRAAE CEDIA (Equador)',
    defaultDesc: 'Rede nacional VuFind de repositórios de acesso aberto do Equador (CEDIA).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://rraae.cedia.edu.ec/vufind/Search/Results?lookfor=${encodeURIComponent(q)}`,
  });
}

export async function searchDuzceTurquia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/duzce_tr',
    idPrefix: 'duzce_tr',
    sourceRepo: 'Düzce Open Access',
    defaultJournal: 'Düzce Open Access (Turquia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Düzce University (Turquia).',
    defaultLanguage: 'tr',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://acikerisim.duzce.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchHelsinkiFinlandia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/helsinki_fi',
    idPrefix: 'helsinki_fi',
    sourceRepo: 'HELDA Helsinki',
    defaultJournal: 'HELDA Helsinki (Finlândia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade de Helsinque (Finlândia).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://helda.helsinki.fi/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchGeorgiaTechUsa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gatech_us',
    idPrefix: 'gatech_us',
    sourceRepo: 'SMARTech Georgia Tech',
    defaultJournal: 'SMARTech Georgia Tech (EUA)',
    defaultDesc: 'Repositório institucional DSpace 7 do Georgia Institute of Technology (EUA).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repository.gatech.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchSunyUsa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/suny_us',
    idPrefix: 'suny_us',
    sourceRepo: 'SOAR SUNY',
    defaultJournal: 'SOAR SUNY (EUA)',
    defaultDesc: 'Repositório institucional DSpace 7 da State University of New York (EUA).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://dspace.sunyconnect.suny.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUsherbrookeCanada(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usherbrooke_ca',
    idPrefix: 'usherbrooke_ca',
    sourceRepo: 'Savoirs UdeS',
    defaultJournal: 'Savoirs UdeS (Canadá)',
    defaultDesc: 'Repositório institucional DSpace 7 da Université de Sherbrooke (Canadá).',
    defaultLanguage: 'fr',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://savoirs.usherbrooke.ca/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchKastamonuTurquia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/kastamonu_tr',
    idPrefix: 'kastamonu_tr',
    sourceRepo: 'Kastamonu Open Access',
    defaultJournal: 'Kastamonu Open Access (Turquia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Kastamonu University (Turquia).',
    defaultLanguage: 'tr',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://acikerisim.kastamonu.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchSuaTanzania(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/sua_tz',
    idPrefix: 'sua_tz',
    sourceRepo: 'SUAIRE Tanzania',
    defaultJournal: 'SUAIRE (Tanzânia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Sokoine University of Agriculture (Tanzânia).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://www.suaire.sua.ac.tz/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEgeTurquia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ege_tr',
    idPrefix: 'ege_tr',
    sourceRepo: 'Ege Open Access',
    defaultJournal: 'Ege Open Access (Turquia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Ege University (Turquia).',
    defaultLanguage: 'tr',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://acikerisim.ege.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchBaskentTurquia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/baskent_tr',
    idPrefix: 'baskent_tr',
    sourceRepo: 'Başkent Open Access',
    defaultJournal: 'Başkent Open Access (Turquia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Başkent University (Turquia).',
    defaultLanguage: 'tr',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://acikerisim.baskent.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchKarabukTurquia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/karabuk_tr',
    idPrefix: 'karabuk_tr',
    sourceRepo: 'Karabük Open Access',
    defaultJournal: 'Karabük Open Access (Turquia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Karabük University (Turquia).',
    defaultLanguage: 'tr',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://acikerisim.karabuk.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpPositivoBrasil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/up_br',
    idPrefix: 'up_br',
    sourceRepo: 'RI Universidade Positivo',
    defaultJournal: 'RI Universidade Positivo (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Positivo (Curitiba, PR, Brasil).',
    defaultLanguage: 'pt-BR',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.up.edu.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCgspaceCgiar(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cgspace_global',
    idPrefix: 'cgspace_global',
    sourceRepo: 'CGSpace CGIAR',
    defaultJournal: 'CGSpace CGIAR (Internacional)',
    defaultDesc: 'Repositório científico global DSpace 7 do CGIAR para pesquisa agrícola e sustentabilidade.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://cgspace.cgiar.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchNecmettinTurquia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/necmettin_tr',
    idPrefix: 'necmettin_tr',
    sourceRepo: 'Necmettin Erbakan Open Access',
    defaultJournal: 'Necmettin Erbakan Open Access (Turquia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Necmettin Erbakan University (Turquia).',
    defaultLanguage: 'tr',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://acikerisim.erbakan.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnePeru(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/une_pe',
    idPrefix: 'une_pe',
    sourceRepo: 'RI UNE La Cantuta',
    defaultJournal: 'RI UNE La Cantuta (Peru)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Nacional de Educación Enrique Guzmán y Valle (Peru).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.une.edu.pe/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfsAfricaDoSul(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufs_za',
    idPrefix: 'ufs_za',
    sourceRepo: 'KovsieScholar UFS',
    defaultJournal: 'KovsieScholar UFS (África do Sul)',
    defaultDesc: 'Repositório institucional DSpace 7 da University of the Free State (África do Sul).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://scholar.ufs.ac.za/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUtadeoColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/utadeo_co',
    idPrefix: 'utadeo_co',
    sourceRepo: 'Expeditio UTadeo',
    defaultJournal: 'Expeditio UTadeo (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Jorge Tadeo Lozano (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://expeditiorepositorio.utadeo.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUanColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uan_co',
    idPrefix: 'uan_co',
    sourceRepo: 'RI UAN',
    defaultJournal: 'RI UAN (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Antonio Nariño (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.uan.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUgcColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ugc_co',
    idPrefix: 'ugc_co',
    sourceRepo: 'RI UGC',
    defaultJournal: 'RI UGC (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad La Gran Colombia (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repository.ugc.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchPoligranColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/poligran_co',
    idPrefix: 'poligran_co',
    sourceRepo: 'Alejandría PoliGran',
    defaultJournal: 'Alejandría PoliGran (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 do Politécnico Grancolombiano (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://alejandria.poligran.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchKentTurquia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/kent_tr',
    idPrefix: 'kent_tr',
    sourceRepo: 'İstanbul Kent Open Access',
    defaultJournal: 'İstanbul Kent Open Access (Turquia)',
    defaultDesc: 'Repositório institucional DSpace 7 da İstanbul Kent University (Turquia).',
    defaultLanguage: 'tr',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://acikerisim.kent.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnimayorColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unimayor_co',
    idPrefix: 'unimayor_co',
    sourceRepo: 'RI Unimayor Cauca',
    defaultJournal: 'RI Unimayor Cauca (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Institución Universitaria Colegio Mayor del Cauca (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unimayor.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUcnChile(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ucn_cl',
    idPrefix: 'ucn_cl',
    sourceRepo: 'RI UCN Chile',
    defaultJournal: 'RI UCN (Chile)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Católica del Norte (Chile).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.ucn.cl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUfvLocusBrasil(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufv_locus_br',
    idPrefix: 'ufv_locus_br',
    sourceRepo: 'LOCUS UFV',
    defaultJournal: 'LOCUS UFV (Brasil)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidade Federal de Viçosa (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://www.locus.ufv.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchSibdiUcrCostaRica(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/sibdi_ucr_cr',
    idPrefix: 'sibdi_ucr_cr',
    sourceRepo: 'SIBDI UCR',
    defaultJournal: 'SIBDI UCR (Costa Rica)',
    defaultDesc: 'Repositório institucional DSpace 7 do Sistema de Bibliotecas da Universidad de Costa Rica (Costa Rica).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.sibdi.ucr.ac.cr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUjaEspanha(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uja_es',
    idPrefix: 'uja_es',
    sourceRepo: 'CREA UJA',
    defaultJournal: 'CREA UJA (Espanha)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad de Jaén (Espanha).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://crea.ujaen.es/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchNuCazaquistao(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nu_kz',
    idPrefix: 'nu_kz',
    sourceRepo: 'NUR Nazarbayev Univ.',
    defaultJournal: 'NUR Nazarbayev Univ. (Cazaquistão)',
    defaultDesc: 'Repositório institucional DSpace 7 da Nazarbayev University (Cazaquistão).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://nur.nu.edu.kz/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchGelisimTurquia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gelisim_tr',
    idPrefix: 'gelisim_tr',
    sourceRepo: 'İstanbul Gelişim Open Access',
    defaultJournal: 'İstanbul Gelişim Open Access (Turquia)',
    defaultDesc: 'Repositório institucional DSpace 7 da İstanbul Gelişim Üniversitesi (Turquia).',
    defaultLanguage: 'tr',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://acikerisim.gelisim.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUmecitPanama(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/umecit_pa',
    idPrefix: 'umecit_pa',
    sourceRepo: 'RI UMECIT',
    defaultJournal: 'RI UMECIT (Panamá)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Metropolitana de Educación, Ciencia y Tecnología (Panamá).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.umecit.edu.pa/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUlacitCostaRica(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ulacit_cr',
    idPrefix: 'ulacit_cr',
    sourceRepo: 'RI ULACIT',
    defaultJournal: 'RI ULACIT (Costa Rica)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Latinoamericana de Ciencia y Tecnología (Costa Rica).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.ulacit.ac.cr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchLasallistaColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/lasallista_co',
    idPrefix: 'lasallista_co',
    sourceRepo: 'RI Unilasallista',
    defaultJournal: 'RI Unilasallista (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Corporación Universitaria Lasallista (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repository.unilasallista.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUdbElSalvador(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udb_sv',
    idPrefix: 'udb_sv',
    sourceRepo: 'RD UDB',
    defaultJournal: 'RD UDB (El Salvador)',
    defaultDesc: 'Repositório digital DSpace 7 da Universidad Don Bosco (El Salvador).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://rd.udb.edu.sv/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchFenerbahceTurquia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fenerbahce_tr',
    idPrefix: 'fenerbahce_tr',
    sourceRepo: 'Fenerbahçe Univ. Open Access',
    defaultJournal: 'Fenerbahçe Univ. Open Access (Turquia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Fenerbahçe Üniversitesi (Turquia).',
    defaultLanguage: 'tr',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://acikerisim.fbu.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnacColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unac_co',
    idPrefix: 'unac_co',
    sourceRepo: 'RI UNAC',
    defaultJournal: 'RI UNAC (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Corporación Universitaria Adventista (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repository.unac.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUamericaColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uamerica_co',
    idPrefix: 'uamerica_co',
    sourceRepo: 'RI UAmérica',
    defaultJournal: 'RI UAmérica (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Fundación Universidad de América (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repository.uamerica.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchMissouriEua(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/missouri_us',
    idPrefix: 'missouri_us',
    sourceRepo: 'MOspace Univ. of Missouri',
    defaultJournal: 'MOspace Univ. of Missouri (EUA)',
    defaultDesc: 'Repositório institucional DSpace 7 da University of Missouri System (EUA).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://mospace.umsystem.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAcuAustralia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/acu_au',
    idPrefix: 'acu_au',
    sourceRepo: 'ACU Research Bank',
    defaultJournal: 'ACU Research Bank (Austrália)',
    defaultDesc: 'Repositório institucional DSpace 7 da Australian Catholic University (Austrália).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://acuresearchbank.acu.edu.au/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIicaAmericas(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/iica_org',
    idPrefix: 'iica_org',
    sourceRepo: 'RI IICA',
    defaultJournal: 'RI IICA (Américas)',
    defaultDesc: 'Repositório institucional DSpace 7 do Instituto Interamericano de Cooperação para a Agricultura (Américas).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.iica.int/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchTuDarmstadtAlemanha(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/tu_darmstadt_de',
    idPrefix: 'tu_darmstadt_de',
    sourceRepo: 'TUprints TU Darmstadt',
    defaultJournal: 'TUprints TU Darmstadt (Alemanha)',
    defaultDesc: 'Repositório institucional DSpace 7 da Technische Universität Darmstadt (Alemanha).',
    defaultLanguage: 'de',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://tuprints.ulb.tu-darmstadt.de/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchRadboudThesesHolanda(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/radboud_theses_nl',
    idPrefix: 'radboud_theses_nl',
    sourceRepo: 'Radboud Univ. Theses',
    defaultJournal: 'Radboud Univ. Theses (Países Baixos)',
    defaultDesc: 'Repositório de teses e dissertações DSpace 7 da Radboud University (Países Baixos).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://theses.ubn.ru.nl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchCimmytInternacional(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cimmyt_org',
    idPrefix: 'cimmyt_org',
    sourceRepo: 'CIMMYT Repository',
    defaultJournal: 'CIMMYT Repository (Internacional)',
    defaultDesc: 'Repositório institucional DSpace 7 do International Maize and Wheat Improvement Center (CGIAR).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repository.cimmyt.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchViuCanada(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/viu_ca',
    idPrefix: 'viu_ca',
    sourceRepo: 'VIURRSpace',
    defaultJournal: 'VIURRSpace (Canadá)',
    defaultDesc: 'Repositório institucional DSpace 7 da Vancouver Island University (Canadá).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://viurrspace.ca/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchOucChipre(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ouc_cy',
    idPrefix: 'ouc_cy',
    sourceRepo: 'Kypseli OUC',
    defaultJournal: 'Kypseli OUC (Chipre)',
    defaultDesc: 'Repositório institucional DSpace 7 da Open University of Cyprus (Chipre).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://kypseli.ouc.ac.cy/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchLakeheadCanada(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/lakehead_ca',
    idPrefix: 'lakehead_ca',
    sourceRepo: 'Knowledge Commons Lakehead',
    defaultJournal: 'Knowledge Commons Lakehead (Canadá)',
    defaultDesc: 'Repositório institucional DSpace 7 da Lakehead University (Canadá).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://knowledgecommons.lakeheadu.ca/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUopGrecia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uop_gr',
    idPrefix: 'uop_gr',
    sourceRepo: 'Amitos UoP',
    defaultJournal: 'Amitos UoP (Grécia)',
    defaultDesc: 'Repositório institucional DSpace 7 da University of Peloponnese (Grécia).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://amitos.library.uop.gr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnimetaColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unimeta_co',
    idPrefix: 'unimeta_co',
    sourceRepo: 'RI Unimeta',
    defaultJournal: 'RI Unimeta (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Corporación Universitaria del Meta (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unimeta.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchKapadokyaTurquia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/kapadokya_tr',
    idPrefix: 'kapadokya_tr',
    sourceRepo: 'Kapadokya Open Access',
    defaultJournal: 'Kapadokya Open Access (Turquia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Kapadokya Üniversitesi (Turquia).',
    defaultLanguage: 'tr',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://acikerisim.kapadokya.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchTicaretTurquia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ticaret_tr',
    idPrefix: 'ticaret_tr',
    sourceRepo: 'İstanbul Ticaret Open Access',
    defaultJournal: 'İstanbul Ticaret Open Access (Turquia)',
    defaultDesc: 'Repositório institucional DSpace 7 da İstanbul Ticaret Üniversitesi (Turquia).',
    defaultLanguage: 'tr',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://acikerisim.ticaret.edu.tr/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUminhoPortugalDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uminho_pt_dv',
    idPrefix: 'uminho_pt_dv',
    sourceRepo: 'DataRepositorium UMinho',
    defaultJournal: 'DataRepositorium UMinho (Portugal)',
    defaultDesc: 'Repositório Dataverse de dados de pesquisa da Universidade do Minho (Portugal, lusófono).',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://datarepositorium.uminho.pt/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchEpflSuica(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epfl_ch',
    idPrefix: 'epfl_ch',
    sourceRepo: 'Infoscience EPFL',
    defaultJournal: 'Infoscience EPFL (Suíça)',
    defaultDesc: 'Repositório institucional DSpace 7 da École Polytechnique Fédérale de Lausanne (Suíça).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://infoscience.epfl.ch/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchAaltoFinlandia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/aalto_fi',
    idPrefix: 'aalto_fi',
    sourceRepo: 'Aaltodoc Aalto',
    defaultJournal: 'Aaltodoc Aalto (Finlândia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Aalto University (Finlândia).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://aaltodoc.aalto.fi/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUtbEquador(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/utb_ec',
    idPrefix: 'utb_ec',
    sourceRepo: 'DSpace UTB',
    defaultJournal: 'DSpace UTB (Equador)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Técnica de Babahoyo (Equador).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://dspace.utb.edu.ec/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUtcEquador(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/utc_ec',
    idPrefix: 'utc_ec',
    sourceRepo: 'RI UTC',
    defaultJournal: 'RI UTC (Equador)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Técnica de Cotopaxi (Equador).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.utc.edu.ec/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUpseEquador(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/upse_ec',
    idPrefix: 'upse_ec',
    sourceRepo: 'RI UPSE',
    defaultJournal: 'RI UPSE (Equador)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Estatal Península de Santa Elena (Equador).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.upse.edu.ec/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUclvCuba(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uclv_cu',
    idPrefix: 'uclv_cu',
    sourceRepo: 'DSpace UCLV',
    defaultJournal: 'DSpace UCLV (Cuba)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Central Marta Abreu de Las Villas (Cuba).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://dspace.uclv.edu.cu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUebEquador(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ueb_ec',
    idPrefix: 'ueb_ec',
    sourceRepo: 'DSpace UEB',
    defaultJournal: 'DSpace UEB (Equador)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Estatal de Bolívar (Equador).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://dspace.ueb.edu.ec/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUnitecHonduras(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unitec_hn',
    idPrefix: 'unitec_hn',
    sourceRepo: 'RI UNITEC',
    defaultJournal: 'RI UNITEC (Honduras)',
    defaultDesc: 'Repositório institucional DSpace 7 da Universidad Tecnológica Centroamericana (Honduras).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.unitec.edu/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchFucColombia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fuc_co',
    idPrefix: 'fuc_co',
    sourceRepo: 'RI FUCS',
    defaultJournal: 'RI FUCS (Colômbia)',
    defaultDesc: 'Repositório institucional DSpace 7 da Fundación Universitaria de Ciencias de la Salud (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repositorio.fucsalud.edu.co/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchHsuAlemanha(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hsu_de',
    idPrefix: 'hsu_de',
    sourceRepo: 'OpenHSU',
    defaultJournal: 'OpenHSU (Alemanha)',
    defaultDesc: 'Repositório institucional DSpace 7 da Helmut-Schmidt-Universität (Hamburgo, Alemanha).',
    defaultLanguage: 'de',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://openhsu.ub.hsu-hh.de/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIbictPesquisasBrasilDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ibict_pesq_br_dv',
    idPrefix: 'ibict_pesq_br_dv',
    sourceRepo: 'IBICT Repositório de Pesquisas',
    defaultJournal: 'IBICT Repositório de Pesquisas (Brasil)',
    defaultDesc: 'Repositório Dataverse de dados de pesquisas científicas do IBICT (Brasil).',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://repositoriopesquisas.ibict.br/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchRedcolColombiaVufind(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/redcol_co_vf',
    idPrefix: 'redcol_co_vf',
    sourceRepo: 'RedCol Minciencias',
    defaultJournal: 'RedCol Minciencias (Colômbia)',
    defaultDesc: 'Agregador nacional VuFind da Red Colombiana de Información Científica (Minciencias, Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://redcol.minciencias.gov.co/vufind/Search/Results?lookfor=${encodeURIComponent(q)}`,
  });
}

export async function searchArpHungriaDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/arp_hu_dv',
    idPrefix: 'arp_hu_dv',
    sourceRepo: 'ARP Research Data',
    defaultJournal: 'ARP Research Data (Hungria)',
    defaultDesc: 'Repositório Dataverse nacional ARP (HUN-REN / Hungria) com dezenas de milhares de conjuntos de dados.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://repo.researchdata.hu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchCaltechAuthorsInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/caltech_authors_us_inv',
    idPrefix: 'caltech_authors_us_inv',
    sourceRepo: 'CaltechAUTHORS',
    defaultJournal: 'CaltechAUTHORS (EUA)',
    defaultDesc: 'Repositório institucional InvenioRDM do California Institute of Technology (EUA).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://authors.library.caltech.edu/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUchicagoInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uchicago_us_inv',
    idPrefix: 'uchicago_us_inv',
    sourceRepo: 'Knowledge@UChicago',
    defaultJournal: 'Knowledge@UChicago (EUA)',
    defaultDesc: 'Repositório institucional InvenioRDM da University of Chicago (EUA).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://knowledge.uchicago.edu/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchTudodataDortmundDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/tudodata_de_dv',
    idPrefix: 'tudodata_de_dv',
    sourceRepo: 'TUDOdata TU Dortmund',
    defaultJournal: 'TUDOdata TU Dortmund (Alemanha)',
    defaultDesc: 'Repositório Dataverse de dados de pesquisa da Technische Universität Dortmund (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://data.tu-dortmund.de/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchBerkeleyDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/berkeley_us_dv',
    idPrefix: 'berkeley_us_dv',
    sourceRepo: 'UC Berkeley Library Dataverse',
    defaultJournal: 'UC Berkeley Library Dataverse (EUA)',
    defaultDesc: 'Repositório Dataverse de dados de pesquisa da University of California, Berkeley (EUA).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://datasets.lib.berkeley.edu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchTrr170PlanetaryDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/trr170_de_dv',
    idPrefix: 'trr170_de_dv',
    sourceRepo: 'TRR170-DB Planetary Data',
    defaultJournal: 'TRR170-DB Planetary Data (Alemanha)',
    defaultDesc: 'Repositório Dataverse de dados planetários e geofísicos TRR170-DB (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://planetary-data-portal.org/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUliegeDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uliege_be_dv',
    idPrefix: 'uliege_be_dv',
    sourceRepo: 'ULiège Open Data',
    defaultJournal: 'ULiège Open Data (Bélgica)',
    defaultDesc: 'Repositório Dataverse de dados abertos da Université de Liège (Bélgica).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.uliege.be/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchMuensterInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/muenster_de_inv',
    idPrefix: 'muenster_de_inv',
    sourceRepo: 'DataStore Münster',
    defaultJournal: 'DataStore Münster (Alemanha)',
    defaultDesc: 'Repositório InvenioRDM de dados de pesquisa da Universität Münster (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://datastore.uni-muenster.de/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUniveVeneziaDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unive_it_dv',
    idPrefix: 'unive_it_dv',
    sourceRepo: 'Ca’ Foscari Venezia Datarepository',
    defaultJournal: 'Ca’ Foscari Venezia Datarepository (Itália)',
    defaultDesc: 'Repositório Dataverse da Università Ca’ Foscari Venezia (Itália).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://datarepository.unive.it/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchCesaColombiaDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cesa_co_dv',
    idPrefix: 'cesa_co_dv',
    sourceRepo: 'CESA Datos Académicos',
    defaultJournal: 'CESA Datos Académicos (Colômbia)',
    defaultDesc: 'Repositório Dataverse de dados acadêmicos do Colegio de Estudios Superiores de Administración (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://opendata.cesa.edu.co/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchOasisbrBrasilVufind(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/oasisbr_vf',
    idPrefix: 'oasisbr_vf',
    sourceRepo: 'Oasisbr IBICT',
    defaultJournal: 'Oasisbr IBICT (Brasil)',
    defaultDesc: 'Portal brasileiro de publicações e dados científicos em acesso aberto (VuFind nacional, IBICT).',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}`,
  });
}

export async function searchRogueScholarInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/rogue_scholar_inv',
    idPrefix: 'rogue_scholar_inv',
    sourceRepo: 'Rogue Scholar',
    defaultJournal: 'Rogue Scholar (Internacional)',
    defaultDesc: 'Arquivo científico InvenioRDM de blogs e comunicações acadêmicas em acesso aberto com DOI.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://rogue-scholar.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchCernRepositoryInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cern_repo_inv',
    idPrefix: 'cern_repo_inv',
    sourceRepo: 'CERN Scientific Repository',
    defaultJournal: 'CERN Scientific Repository (Suíça)',
    defaultDesc: 'Repositório institucional InvenioRDM do CERN com artigos, relatórios e publicações científicas.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repository.cern/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchIcimodHimaldocInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/icimod_himaldoc_inv',
    idPrefix: 'icimod_himaldoc_inv',
    sourceRepo: 'HIMALDOC ICIMOD',
    defaultJournal: 'HIMALDOC ICIMOD (Internacional)',
    defaultDesc: 'Repositório InvenioRDM do ICIMOD (clima e desenvolvimento sustentável).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://lib.icimod.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchHcommonsWorksInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hcommons_works_inv',
    idPrefix: 'hcommons_works_inv',
    sourceRepo: 'Knowledge Commons Works',
    defaultJournal: 'Knowledge Commons Works (Internacional)',
    defaultDesc: 'Repositório multidisciplinar InvenioRDM de comunicação acadêmica aberta.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://works.hcommons.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUnescoOpenScienceInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesco_openscience_inv',
    idPrefix: 'unesco_openscience_inv',
    sourceRepo: 'UNESCO Open Science',
    defaultJournal: 'UNESCO Open Science (Internacional)',
    defaultDesc: 'Repositório InvenioRDM de publicações e recursos da iniciativa de Ciência Aberta da UNESCO.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://open-science.unesco.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchMaterialsCloudInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/materialscloud_ch_inv',
    idPrefix: 'materialscloud_ch_inv',
    sourceRepo: 'Materials Cloud Archive',
    defaultJournal: 'Materials Cloud Archive (Suíça)',
    defaultDesc: 'Repositório InvenioRDM moderado de dados de ciência computacional dos materiais (Suíça).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://archive.materialscloud.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchTaltechEstoniaInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/taltech_ee_inv',
    idPrefix: 'taltech_ee_inv',
    sourceRepo: 'TalTech Data Repository',
    defaultJournal: 'TalTech Data Repository (Estônia)',
    defaultDesc: 'Repositório InvenioRDM de dados de pesquisa da Tallinn University of Technology (Estônia).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://data.taltech.ee/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchBollandianumBelgicaInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bollandianum_be_inv',
    idPrefix: 'bollandianum_be_inv',
    sourceRepo: 'Museum Bollandianum',
    defaultJournal: 'Museum Bollandianum (Bélgica)',
    defaultDesc: 'Repositório InvenioRDM de estudos históricos e humanidades do Museum Bollandianum (Bélgica).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://museumbollandianum.be/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchMsdliveDoeInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/msdlive_us_inv',
    idPrefix: 'msdlive_us_inv',
    sourceRepo: 'MSD-LIVE DOE',
    defaultJournal: 'MSD-LIVE DOE (EUA)',
    defaultDesc: 'Repositório InvenioRDM de dados multissetoriais e ambientais do U.S. Department of Energy.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://data.msdlive.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchBambergAlemanhaInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bamberg_de_inv',
    idPrefix: 'bamberg_de_inv',
    sourceRepo: 'FD-Repo Uni Bamberg',
    defaultJournal: 'FD-Repo Uni Bamberg (Alemanha)',
    defaultDesc: 'Repositório InvenioRDM de dados de pesquisa da Universität Bamberg (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://fd-repo.uni-bamberg.de/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchKthSueciaInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/kth_se_inv',
    idPrefix: 'kth_se_inv',
    sourceRepo: 'KTH Data Repository',
    defaultJournal: 'KTH Data Repository (Suécia)',
    defaultDesc: 'Repositório InvenioRDM de dados de pesquisa do KTH Royal Institute of Technology (Suécia).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://datarepository.kth.se/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchGriffithAustralia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/griffith_au',
    idPrefix: 'griffith_au',
    sourceRepo: 'Griffith Research Repository',
    defaultJournal: 'Griffith University (Austrália)',
    defaultDesc: 'Repositório DSpace de artigos, teses e dados da Griffith University (Austrália).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://research-repository.griffith.edu.au/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchApertaTurquiaInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/aperta_tr_inv',
    idPrefix: 'aperta_tr_inv',
    sourceRepo: 'Aperta Turkey Open Archive',
    defaultJournal: 'TÜBİTAK ULAKBİM Aperta (Turquia)',
    defaultDesc: 'Repositório nacional aberto InvenioRDM do TÜBİTAK ULAKBİM (Turquia).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://aperta.ulakbim.gov.tr/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchLoarDinamarca(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/loar_dk',
    idPrefix: 'loar_dk',
    sourceRepo: 'LOAR Royal Danish Library',
    defaultJournal: 'LOAR Biblioteca Real (Dinamarca)',
    defaultDesc: 'Arquivo aberto institucional DSpace da Biblioteca Real Dinamarquesa (Dinamarca).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://loar.kb.dk/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchIochemBdEspanha(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/iochem_es',
    idPrefix: 'iochem_es',
    sourceRepo: 'ioChem-BD',
    defaultJournal: 'ioChem-BD ICIQ (Espanha)',
    defaultDesc: 'Repositório DSpace de química computacional e dados moleculares (ICIQ/Espanha).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.iochem-bd.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchBerdNfdiAlemanhaInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/berd_nfdi_de_inv',
    idPrefix: 'berd_nfdi_de_inv',
    sourceRepo: 'BERD@NFDI Data Portal',
    defaultJournal: 'BERD@NFDI (Alemanha)',
    defaultDesc: 'Portal InvenioRDM de dados em negócios, economia e ciências relacionadas (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://berd-platform.de/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchEbpInpPolonia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebp_inp_pl',
    idPrefix: 'ebp_inp_pl',
    sourceRepo: 'e-Biblioteka Prawnicza PAN',
    defaultJournal: 'INP PAN (Polônia)',
    defaultDesc: 'Biblioteca jurídica digital DSpace do Instituto de Ciências Jurídicas da PAN (Polônia).',
    defaultLanguage: 'pl',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://e-bp.inp.pan.pl/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEoscCzInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/eosc_cz_inv',
    idPrefix: 'eosc_cz_inv',
    sourceRepo: 'EOSC CZ Data Repository',
    defaultJournal: 'EOSC CZ (Tchéquia)',
    defaultDesc: 'Repositório nacional InvenioRDM de dados científicos da iniciativa EOSC CZ (Tchéquia).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://datarepo.eosc.cz/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUibkAustriaInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uibk_at_inv',
    idPrefix: 'uibk_at_inv',
    sourceRepo: 'Universität Innsbruck Research Data',
    defaultJournal: 'Universität Innsbruck (Áustria)',
    defaultDesc: 'Repositório InvenioRDM de dados de pesquisa da Universidade de Innsbruck (Áustria).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://researchdata.uibk.ac.at/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenDataUsmMalasia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usm_data_my',
    idPrefix: 'usm_data_my',
    sourceRepo: 'OpenData@USM',
    defaultJournal: 'Universiti Sains Malaysia (Malásia)',
    defaultDesc: 'Repositório DSpace de dados abertos de pesquisa da Universiti Sains Malaysia (Malásia).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://opendata.usm.my/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchClarinPolonia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/clarin_pl_ds',
    idPrefix: 'clarin_pl_ds',
    sourceRepo: 'CLARIN-PL Repository',
    defaultJournal: 'CLARIN-PL (Polônia)',
    defaultDesc: 'Repositório DSpace de recursos linguísticos e humanidades digitais da Polônia.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://clarin-pl.eu/repository/xmlui/discover?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUvciCostaMarfimInvenio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uvci_ci_inv',
    idPrefix: 'uvci_ci_inv',
    sourceRepo: 'UVCI Côte d’Ivoire',
    defaultJournal: 'UVCI (Costa do Marfim)',
    defaultDesc: 'Biblioteca digital InvenioRDM da Université Virtuelle de Côte d’Ivoire.',
    defaultLanguage: 'fr',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://biblio.uvci.edu.ci/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUistMacedonia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uist_mk_ds',
    idPrefix: 'uist_mk_ds',
    sourceRepo: 'UIST Digital Repository',
    defaultJournal: 'UIST Ohrid (Macedônia do Norte)',
    defaultDesc: 'Repositório institucional DSpace da University of Information Science and Technology (Ohrid).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://repository.uist.edu.mk/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchClarinItalia(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/clarin_it_ds',
    idPrefix: 'clarin_it_ds',
    sourceRepo: 'ILC-CNR CLARIN-IT',
    defaultJournal: 'ILC-CNR CLARIN-IT (Itália)',
    defaultDesc: 'Repositório DSpace de recursos linguísticos e humanidades digitais do CNR-ILC (Itália).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dspace-clarin-it.ilc.cnr.it/repository/xmlui/discover?query=${encodeURIComponent(q)}`,
  });
}

export async function searchHhuResearchData(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hhu_data_de_ds',
    idPrefix: 'hhu_data_de_ds',
    sourceRepo: 'HHU ResearchData',
    defaultJournal: 'HHU Düsseldorf (Alemanha)',
    defaultDesc: 'Repositório DSpace de dados de pesquisa da Heinrich Heine University Düsseldorf (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://researchdata.hhu.de/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchOeDataRepIngv(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/oedatarep_it_inv',
    idPrefix: 'oedatarep_it_inv',
    sourceRepo: 'OEDataRep INGV',
    defaultJournal: 'INGV Osservatorio Etneo (Itália)',
    defaultDesc: 'Repositório InvenioRDM de dados geofísicos e vulcanológicos do INGV Osservatorio Etneo (Itália).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://oedatarep.ct.ingv.it/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchFreiDataFreiburg(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/freidata_de_inv',
    idPrefix: 'freidata_de_inv',
    sourceRepo: 'FreiData Uni Freiburg',
    defaultJournal: 'Universität Freiburg (Alemanha)',
    defaultDesc: 'Repositório InvenioRDM de dados científicos da Universidade de Freiburg (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://freidata.uni-freiburg.de/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchClarinLituania(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/clarin_lt_ds',
    idPrefix: 'clarin_lt_ds',
    sourceRepo: 'CLARIN-LT',
    defaultJournal: 'CLARIN-LT (Lituânia)',
    defaultDesc: 'Repositório DSpace de recursos linguísticos e corpora digitais da Lituânia.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://clarin-repo.lt/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchNuResearchDataKz(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nurdata_kz_ds',
    idPrefix: 'nurdata_kz_ds',
    sourceRepo: 'NU Research Data Repository',
    defaultJournal: 'Nazarbayev University (Cazaquistão)',
    defaultDesc: 'Repositório DSpace de dados de pesquisa da Nazarbayev University (Cazaquistão).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://nurdata.nu.edu.kz/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchNfdi4PlantsArchive(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nfdi4plants_de_inv',
    idPrefix: 'nfdi4plants_de_inv',
    sourceRepo: 'ARChive NFDI4Plants',
    defaultJournal: 'NFDI4Plants (Alemanha)',
    defaultDesc: 'Repositório InvenioRDM de dados de biologia vegetal do consórcio NFDI4Plants (Alemanha).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://archive.nfdi4plants.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUdecChileDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udec_cl_dv',
    idPrefix: 'udec_cl_dv',
    sourceRepo: 'UdeC Datos Investigación',
    defaultJournal: 'Universidad de Concepción (Chile)',
    defaultDesc: 'Portal Dataverse de dados científicos da Universidad de Concepción (Chile).',
    defaultLanguage: 'es',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://datav.udec.cl/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUscDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usc_us_dv',
    idPrefix: 'usc_us_dv',
    sourceRepo: 'USC Dataverse',
    defaultJournal: 'USC Dataverse (EUA)',
    defaultDesc: 'Repositório Dataverse de dados de pesquisa da University of Southern California (EUA).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.carc.usc.edu/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchJaverianaDatosDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/javeriana_co_dv',
    idPrefix: 'javeriana_co_dv',
    sourceRepo: 'Javeriana Datos Investigación',
    defaultJournal: 'PUJ Javeriana (Colômbia)',
    defaultDesc: 'Portal Dataverse de dados de pesquisa da Pontificia Universidad Javeriana (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://dataverse.javeriana.edu.co/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchClarinDinamarca(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/clarin_dk_ds',
    idPrefix: 'clarin_dk_ds',
    sourceRepo: 'CLARIN-DK-UCPH Repository',
    defaultJournal: 'CLARIN-DK UCPH (Dinamarca)',
    defaultDesc: 'Repositório DSpace de recursos linguísticos da Universidade de Copenhague (Dinamarca).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://repository.clarin.dk/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUdistritalDatosDataverse(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/udistrital_co_dv',
    idPrefix: 'udistrital_co_dv',
    sourceRepo: 'UDistrital Datos Investigación',
    defaultJournal: 'UDistrital (Colômbia)',
    defaultDesc: 'Portal Dataverse de dados de pesquisa da Universidad Distrital Francisco José de Caldas (Colômbia).',
    defaultLanguage: 'es',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://datosinvestigacion.udistrital.edu.co/dataverse/root?q=${encodeURIComponent(q)}`,
  });
}

export async function searchIstexCnrs(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/istex_fr',
    idPrefix: 'istex_fr',
    sourceRepo: 'ISTEX CNRS',
    defaultJournal: 'ISTEX CNRS (França)',
    defaultDesc: 'Acervo científico multidisciplinar do CNRS com milhões de artigos e livros acadêmicos.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://api.istex.fr/document/?q=${encodeURIComponent(q)}&size=10`,
  });
}

export async function searchObisMarine(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/obis_marine',
    idPrefix: 'obis_marine',
    sourceRepo: 'OBIS (UNESCO/IOC)',
    defaultJournal: 'OBIS Ocean Biodiversity (UNESCO/IOC)',
    defaultDesc: 'Sistema global de informações sobre biodiversidade marinha e conjuntos de dados oceânicos.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://obis.org/datasets?q=${encodeURIComponent(q)}`,
  });
}

export async function searchNihReporter(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nih_reporter_us',
    idPrefix: 'nih_reporter_us',
    sourceRepo: 'NIH RePORTER',
    defaultJournal: 'NIH RePORTER (EUA)',
    defaultDesc: 'Base oficial de projetos de pesquisa biomédica financiados pelo National Institutes of Health.',
    defaultLanguage: 'en',
    defaultType: 'report',
    portalUrlBuilder: (q) => `https://reporter.nih.gov/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchReactomePathways(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/reactome_pw',
    idPrefix: 'reactome_pw',
    sourceRepo: 'Reactome Pathway Database',
    defaultJournal: 'Reactome (EMBL-EBI / OICR / NYU)',
    defaultDesc: 'Base curada e revisada por pares de vias biológicas e moleculares (EMBL-EBI / OICR / NYU).',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://reactome.org/content/query?q=${encodeURIComponent(q)}&types=Pathway`,
  });
}

export async function searchEuropePmcPreprints(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/europe_pmc_ppr',
    idPrefix: 'europe_pmc_ppr',
    sourceRepo: 'Europe PMC Preprints',
    defaultJournal: 'Europe PMC Preprints',
    defaultDesc: 'Preprints biomédicos e interdisciplinares indexados no Europe PMC (SRC:PPR).',
    defaultLanguage: 'en',
    defaultType: 'preprint',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND SRC:PPR`)}`,
  });
}

export async function searchDataEuropaEu(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/data_europa_eu',
    idPrefix: 'data_europa_eu',
    sourceRepo: 'data.europa.eu',
    defaultJournal: 'data.europa.eu (União Europeia)',
    defaultDesc: 'Portal oficial europeu de dados abertos com títulos multilíngues incluindo português.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://data.europa.eu/data/datasets?query=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenReviewMl(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openreview_ml',
    idPrefix: 'openreview_ml',
    sourceRepo: 'OpenReview',
    defaultJournal: 'OpenReview (IA / ML)',
    defaultDesc: 'Artigos revisados por pares de conferências e periódicos de aprendizado de máquina e IA.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://openreview.net/search?term=${encodeURIComponent(q)}`,
  });
}

export async function searchHuggingFacePapers(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hf_papers_ai',
    idPrefix: 'hf_papers_ai',
    sourceRepo: 'Hugging Face Papers',
    defaultJournal: 'Hugging Face Papers (IA)',
    defaultDesc: 'Artigos científicos recentes de inteligência artificial indexados no Hugging Face Papers.',
    defaultLanguage: 'en',
    defaultType: 'preprint',
    portalUrlBuilder: (q) => `https://huggingface.co/papers?q=${encodeURIComponent(q)}`,
  });
}

export async function searchNsfAwards(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nsf_awards_us',
    idPrefix: 'nsf_awards_us',
    sourceRepo: 'NSF Awards',
    defaultJournal: 'National Science Foundation (EUA)',
    defaultDesc: 'Projetos e bolsas científicas financiadas pela National Science Foundation (EUA).',
    defaultLanguage: 'en',
    defaultType: 'report',
    portalUrlBuilder: (q) => `https://www.nsf.gov/awardsearch/simpleSearchResult?queryText=${encodeURIComponent(q)}`,
  });
}

export async function searchUniprotLiterature(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniprot_lit_eu',
    idPrefix: 'uniprot_lit_eu',
    sourceRepo: 'UniProt Literature',
    defaultJournal: 'UniProt (EMBL-EBI / SIB)',
    defaultDesc: 'Citações científicas curadas em biologia molecular e proteômica do UniProt.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://www.uniprot.org/citations?query=${encodeURIComponent(q)}`,
  });
}

export async function searchRcsbPdb(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/rcsb_pdb',
    idPrefix: 'rcsb_pdb',
    sourceRepo: 'RCSB PDB',
    defaultJournal: 'RCSB Protein Data Bank',
    defaultDesc: 'Publicações primárias e estruturas macromoleculares do Protein Data Bank.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.rcsb.org/search?request=${encodeURIComponent(q)}`,
  });
}

export async function searchGutendexBooks(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gutendex_books',
    idPrefix: 'gutendex_books',
    sourceRepo: 'Project Gutenberg (Gutendex)',
    defaultJournal: 'Project Gutenberg (Gutendex)',
    defaultDesc: 'Obras científicas clássicas e livros de domínio público em acesso aberto.',
    defaultLanguage: 'en',
    defaultType: 'book',
    portalUrlBuilder: (q) => `https://www.gutenberg.org/ebooks/search/?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiPride(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_pride',
    idPrefix: 'ebi_pride',
    sourceRepo: 'PRIDE Proteomics Archive (EMBL-EBI)',
    defaultJournal: 'PRIDE Proteomics Archive (EMBL-EBI)',
    defaultDesc: 'Arquivo global de projetos e dados experimentais de proteômica e espectrometria de massas.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/pride/archive?keyword=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiOls4(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_ols4',
    idPrefix: 'ebi_ols4',
    sourceRepo: 'EMBL-EBI Ontology Lookup Service (OLS4)',
    defaultJournal: 'EMBL-EBI OLS4',
    defaultDesc: 'Termos e definições padronizadas em ontologias biomédicas e científicas internacionais.',
    defaultLanguage: 'en',
    defaultType: 'other',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/ols4/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiInterpro(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_interpro',
    idPrefix: 'ebi_interpro',
    sourceRepo: 'InterPro Protein Families (EMBL-EBI)',
    defaultJournal: 'InterPro (EMBL-EBI)',
    defaultDesc: 'Classificação de famílias, domínios e sítios funcionais de proteínas com termos Gene Ontology.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/interpro/search/text/${encodeURIComponent(q)}/`,
  });
}

export async function searchEuropePmcPatents(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/europe_pmc_pat',
    idPrefix: 'europe_pmc_pat',
    sourceRepo: 'Europe PMC Patents (EPO / USPTO)',
    defaultJournal: 'Europe PMC Patents',
    defaultDesc: 'Patentes científicas e tecnológicas indexadas no Europe PMC.',
    defaultLanguage: 'en',
    defaultType: 'other',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=SRC%3APAT+AND+${encodeURIComponent(q)}`,
  });
}

export async function searchUniprotKb(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniprot_kb',
    idPrefix: 'uniprot_kb',
    sourceRepo: 'UniProtKB Swiss-Prot / TrEMBL',
    defaultJournal: 'UniProtKB',
    defaultDesc: 'Catálogo revisado e anotado de sequências proteicas e organismos científicos.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.uniprot.org/uniprotkb?query=${encodeURIComponent(q)}`,
  });
}

export async function searchDoajJournals(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/doaj_journals',
    idPrefix: 'doaj_journals',
    sourceRepo: 'DOAJ Open Access Journals',
    defaultJournal: 'DOAJ Journals',
    defaultDesc: 'Diretório oficial de periódicos científicos de acesso aberto e suas políticas editoriais.',
    defaultLanguage: 'en',
    defaultType: 'other',
    portalUrlBuilder: (q) => `https://doaj.org/search/journals?ref=homepage-box&source=%7B%22query%22%3A%7B%22query_string%22%3A%7B%22query%22%3A%22${encodeURIComponent(q)}%22%7D%7D%7D`,
  });
}

export async function searchRorOrgs(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ror_orgs',
    idPrefix: 'ror_orgs',
    sourceRepo: 'ROR Research Organization Registry',
    defaultJournal: 'ROR Registry',
    defaultDesc: 'Registro global aberto de universidades, institutos e agências de pesquisa.',
    defaultLanguage: 'en',
    defaultType: 'other',
    portalUrlBuilder: (q) => `https://ror.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchPubchemNcbi(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/pubchem_ncbi',
    idPrefix: 'pubchem_ncbi',
    sourceRepo: 'PubChem Compounds (NCBI / NIH)',
    defaultJournal: 'PubChem (NCBI / NIH)',
    defaultDesc: 'Base aberta de compostos químicos, descrições científicas e identificadores CID.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://pubchem.ncbi.nlm.nih.gov/#query=${encodeURIComponent(q)}`,
  });
}

export async function searchChecklistbankCol(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/checklistbank_col',
    idPrefix: 'checklistbank_col',
    sourceRepo: 'Catalogue of Life (ChecklistBank)',
    defaultJournal: 'Catalogue of Life',
    defaultDesc: 'Catálogo taxonômico global de espécies aceitas e classificações biológicas.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.catalogueoflife.org/data/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchInaturalistTaxa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/inaturalist_taxa',
    idPrefix: 'inaturalist_taxa',
    sourceRepo: 'iNaturalist Biodiversity Taxa',
    defaultJournal: 'iNaturalist',
    defaultDesc: 'Táxons e registros de biodiversidade com contagem global de observações científicas.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.inaturalist.org/taxa/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchWormsMarine(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/worms_marine',
    idPrefix: 'worms_marine',
    sourceRepo: 'WoRMS Marine Species',
    defaultJournal: 'WoRMS',
    defaultDesc: 'Registro mundial oficial de espécies marinhas e taxonomia oceânica.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.marinespecies.org/aphia.php?p=taxlist&tName=${encodeURIComponent(q)}`,
  });
}

export async function searchRe3dataRepos(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/re3data_repos',
    idPrefix: 're3data_repos',
    sourceRepo: 're3data.org Data Repositories',
    defaultJournal: 're3data.org',
    defaultDesc: 'Registro internacional de repositórios de dados de pesquisa com DOIs e metadados.',
    defaultLanguage: 'en',
    defaultType: 'other',
    portalUrlBuilder: (q) => `https://www.re3data.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchOrcidResearchers(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/orcid_researchers',
    idPrefix: 'orcid_researchers',
    sourceRepo: 'ORCID Researcher Registry',
    defaultJournal: 'ORCID Researcher Registry',
    defaultDesc: 'Registro global aberto de pesquisadores, identificadores ORCID e afiliações institucionais.',
    defaultLanguage: 'en',
    defaultType: 'other',
    portalUrlBuilder: (q) => `https://orcid.org/orcid-search/search?searchQuery=${encodeURIComponent(q)}`,
  });
}

export async function searchCrossrefJournals(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/crossref_journals',
    idPrefix: 'crossref_journals',
    sourceRepo: 'Crossref Journals Directory',
    defaultJournal: 'Crossref Journals',
    defaultDesc: 'Catálogo oficial de periódicos científicos indexados na Crossref com editoras e ISSNs.',
    defaultLanguage: 'en',
    defaultType: 'other',
    portalUrlBuilder: (q) => `https://search.crossref.org/search/works?q=${encodeURIComponent(q)}&from_ui=yes`,
  });
}

export async function searchCrossrefFunders(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/crossref_funders',
    idPrefix: 'crossref_funders',
    sourceRepo: 'Crossref Funder Registry',
    defaultJournal: 'Crossref Funders',
    defaultDesc: 'Registro internacional de agências de fomento à pesquisa com DOIs de financiadores.',
    defaultLanguage: 'en',
    defaultType: 'other',
    portalUrlBuilder: (q) => `https://search.crossref.org/funding?q=${encodeURIComponent(q)}`,
  });
}

export async function searchOsfRegistrations(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/osf_registrations',
    idPrefix: 'osf_registrations',
    sourceRepo: 'OSF Preregistrations',
    defaultJournal: 'OSF Preregistrations',
    defaultDesc: 'Pré-registros e protocolos abertos de pesquisa no Open Science Framework (OSF).',
    defaultLanguage: 'en',
    defaultType: 'report',
    portalUrlBuilder: (q) => `https://osf.io/search?resourceType=Registration&q=${encodeURIComponent(q)}`,
  });
}

export async function searchOsfProjects(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/osf_projects',
    idPrefix: 'osf_projects',
    sourceRepo: 'OSF Research Projects',
    defaultJournal: 'OSF Research Projects',
    defaultDesc: 'Projetos científicos públicos, materiais e colaborações abertas hospedadas no OSF.',
    defaultLanguage: 'en',
    defaultType: 'other',
    portalUrlBuilder: (q) => `https://osf.io/search?resourceType=Project&q=${encodeURIComponent(q)}`,
  });
}

export async function searchGbifDatasets(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gbif_datasets',
    idPrefix: 'gbif_datasets',
    sourceRepo: 'GBIF Biodiversity Datasets',
    defaultJournal: 'GBIF Datasets',
    defaultDesc: 'Conjuntos de dados globais de biodiversidade publicados por museus, herbários e institutos.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.gbif.org/dataset/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchNasaCmr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_cmr',
    idPrefix: 'nasa_cmr',
    sourceRepo: 'NASA Earthdata CMR',
    defaultJournal: 'NASA Earthdata CMR',
    defaultDesc: 'Coleções geoespaciais, climáticas e de observação da Terra do catálogo CMR da NASA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://search.earthdata.nasa.gov/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchNasaImages(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_images',
    idPrefix: 'nasa_images',
    sourceRepo: 'NASA Image & Video Library',
    defaultJournal: 'NASA Image Library',
    defaultDesc: 'Acervo científico aberto de imagens, missões espaciais e registros visuais da NASA.',
    defaultLanguage: 'en',
    defaultType: 'other',
    portalUrlBuilder: (q) => `https://images.nasa.gov/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchEuropePmcAgricola(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/europe_pmc_agr',
    idPrefix: 'europe_pmc_agr',
    sourceRepo: 'Europe PMC Agricola (USDA / NAL)',
    defaultJournal: 'Europe PMC Agricola',
    defaultDesc: 'Literatura agrícola, veterinária e de ciências da terra indexada no Agricola via Europe PMC.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=SRC%3AAGR+AND+${encodeURIComponent(q)}`,
  });
}

export async function searchOpenfdaDrugs(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_drugs',
    idPrefix: 'openfda_drugs',
    sourceRepo: 'openFDA Drug Labels (FDA / EUA)',
    defaultJournal: 'openFDA Drug Labels',
    defaultDesc: 'Bulas e registros oficiais de medicamentos aprovados pela FDA com indicações clínicas.',
    defaultLanguage: 'en',
    defaultType: 'report',
    portalUrlBuilder: (q) => `https://labels.fda.gov/?search=${encodeURIComponent(q)}`,
  });
}

export async function searchWhoGho(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/who_gho',
    idPrefix: 'who_gho',
    sourceRepo: 'WHO Global Health Observatory (OMS)',
    defaultJournal: 'WHO GHO',
    defaultDesc: 'Indicadores globais de saúde pública e epidemiologia mantidos pela Organização Mundial da Saúde.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.who.int/data/gho/data/indicators?search=${encodeURIComponent(q)}`,
  });
}

export async function searchUniprotDiseases(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniprot_diseases',
    idPrefix: 'uniprot_diseases',
    sourceRepo: 'UniProt Human Diseases',
    defaultJournal: 'UniProt Diseases',
    defaultDesc: 'Catálogo biomédico curado de doenças humanas, siglas e definições clínicas no UniProt.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.uniprot.org/diseases?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEuropePmcTheses(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/europe_pmc_eth',
    idPrefix: 'europe_pmc_eth',
    sourceRepo: 'Europe PMC Theses (EThOS)',
    defaultJournal: 'Europe PMC Theses',
    defaultDesc: 'Teses de doutorado do Reino Unido indexadas via British Library EThOS no Europe PMC.',
    defaultLanguage: 'en',
    defaultType: 'thesis',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=SRC%3AETH%20AND%20(${encodeURIComponent(q)})`,
  });
}

export async function searchNobelLaureates(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nobel_laureates',
    idPrefix: 'nobel_laureates',
    sourceRepo: 'Nobel Prize Laureates',
    defaultJournal: 'Nobel Prize Archive',
    defaultDesc: 'Arquivo oficial dos laureados com o Prêmio Nobel por nome ou área do conhecimento.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.nobelprize.org/prizes/lists/all-nobel-prizes/',
  });
}

export async function searchEbiBiostudies(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_biostudies',
    idPrefix: 'ebi_biostudies',
    sourceRepo: 'EMBL-EBI BioStudies',
    defaultJournal: 'EMBL-EBI BioStudies',
    defaultDesc: 'Repositório multidisciplinar de estudos biológicos e conjuntos de dados suplementares do EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/biostudies/studies?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiMetabolights(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_metabolights',
    idPrefix: 'ebi_metabolights',
    sourceRepo: 'EMBL-EBI MetaboLights',
    defaultJournal: 'EMBL-EBI MetaboLights',
    defaultDesc: 'Base aberta de estudos experimentais de metabolômica e espectrometria de massa do EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/metabolights/search?freeTextQuery=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiRnacentral(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_rnacentral',
    idPrefix: 'ebi_rnacentral',
    sourceRepo: 'EMBL-EBI RNAcentral',
    defaultJournal: 'EMBL-EBI RNAcentral',
    defaultDesc: 'Catálogo unificado de sequências de RNA não codificante (ncRNA) de múltiplos bancos globais.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://rnacentral.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiBiosamples(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_biosamples',
    idPrefix: 'ebi_biosamples',
    sourceRepo: 'EMBL-EBI BioSamples',
    defaultJournal: 'EMBL-EBI BioSamples',
    defaultDesc: 'Metadados de amostras biológicas utilizadas em estudos genômicos e biomédicos do EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/biosamples/samples?text=${encodeURIComponent(q)}`,
  });
}

export async function searchUniprotProteomes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniprot_proteomes',
    idPrefix: 'uniprot_proteomes',
    sourceRepo: 'UniProt Proteomes',
    defaultJournal: 'UniProt Proteomes',
    defaultDesc: 'Conjuntos de proteínas completas de organismos sequenciados mantidos pelo consórcio UniProt.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.uniprot.org/proteomes?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUniprotTaxonomy(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniprot_taxonomy',
    idPrefix: 'uniprot_taxonomy',
    sourceRepo: 'UniProt Taxonomy',
    defaultJournal: 'UniProt Taxonomy',
    defaultDesc: 'Classificação taxonômica e linhagem evolutiva de organismos no banco UniProt.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.uniprot.org/taxonomy?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUniprotKeywords(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniprot_keywords',
    idPrefix: 'uniprot_keywords',
    sourceRepo: 'UniProt Keywords Ontology',
    defaultJournal: 'UniProt Keywords',
    defaultDesc: 'Vocabulário controlado e ontologia de funções biológicas e processos celulares do UniProt.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.uniprot.org/keywords?query=${encodeURIComponent(q)}`,
  });
}

export async function searchGbifSpecies(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gbif_species',
    idPrefix: 'gbif_species',
    sourceRepo: 'GBIF Species Backbone',
    defaultJournal: 'GBIF Species',
    defaultDesc: 'Taxonomia global de referência com nomes científicos, postos e hierarquia biológica no GBIF.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.gbif.org/species/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenlibraryAuthors(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openlibrary_authors',
    idPrefix: 'openlibrary_authors',
    sourceRepo: 'Open Library Authors',
    defaultJournal: 'Open Library Authors',
    defaultDesc: 'Diretório aberto de autores, obras principais e temas bibliográficos do Internet Archive.',
    defaultLanguage: 'en',
    defaultType: 'book',
    portalUrlBuilder: (q) => `https://openlibrary.org/search/authors?q=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenfdaDevices(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_devices',
    idPrefix: 'openfda_devices',
    sourceRepo: 'openFDA Device Classification',
    defaultJournal: 'openFDA Devices',
    defaultDesc: 'Classificação oficial de dispositivos médicos, especialidades e regulamentação da FDA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfPCD/classification.cfm?start_search=1&DeviceName=${encodeURIComponent(q)}`,
  });
}

export async function searchEnaPortalStudies(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ena_portal_studies',
    idPrefix: 'ena_portal_studies',
    sourceRepo: 'European Nucleotide Archive (ENA)',
    defaultJournal: 'ENA Portal (EMBL-EBI)',
    defaultDesc: 'Estudos públicos de sequenciamento genômico e nucleotídeos do EMBL-EBI European Nucleotide Archive.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/ena/browser/text-search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEuropePmcCtx(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/europe_pmc_ctx',
    idPrefix: 'europe_pmc_ctx',
    sourceRepo: 'Europe PMC CiteXplore',
    defaultJournal: 'Europe PMC CiteXplore',
    defaultDesc: 'Referências bibliográficas e metadados científicos agregados na coleção CiteXplore do Europe PMC.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=SRC%3ACTX%20AND%20(${encodeURIComponent(q)})`,
  });
}

export async function searchEuropePmcHir(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/europe_pmc_hir',
    idPrefix: 'europe_pmc_hir',
    sourceRepo: 'Europe PMC NHS Evidence',
    defaultJournal: 'Europe PMC NHS Evidence',
    defaultDesc: 'Evidências clínicas e revisões em saúde pública indexadas via NHS Evidence no Europe PMC.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=SRC%3AHIR%20AND%20(${encodeURIComponent(q)})`,
  });
}

export async function searchEbiBiomodels(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_biomodels',
    idPrefix: 'ebi_biomodels',
    sourceRepo: 'EMBL-EBI BioModels',
    defaultJournal: 'EMBL-EBI BioModels',
    defaultDesc: 'Repositório de modelos matemáticos e computacionais de sistemas biológicos do EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/biomodels/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiAtlas(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_atlas',
    idPrefix: 'ebi_atlas',
    sourceRepo: 'EMBL-EBI Expression Atlas',
    defaultJournal: 'EMBL-EBI Expression Atlas',
    defaultDesc: 'Experimentos curados de expressão gênica e proteica em diferentes tecidos e condições no EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/gxa/search?geneQuery=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiEva(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_eva',
    idPrefix: 'ebi_eva',
    sourceRepo: 'EMBL-EBI European Variation Archive',
    defaultJournal: 'EMBL-EBI EVA',
    defaultDesc: 'Arquivo aberto de estudos de variação genética e SNPs mantido pelo EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/eva/?Studies&query=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiIntact(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_intact',
    idPrefix: 'ebi_intact',
    sourceRepo: 'EMBL-EBI IntAct',
    defaultJournal: 'EMBL-EBI IntAct',
    defaultDesc: 'Banco curado de interações moleculares proteína-proteína e complexos biológicos do EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/intact/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUniprotSubcell(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniprot_subcell',
    idPrefix: 'uniprot_subcell',
    sourceRepo: 'UniProt Subcellular Locations',
    defaultJournal: 'UniProt Locations',
    defaultDesc: 'Vocabulário controlado de localizações subcelulares e organelas no banco UniProt.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.uniprot.org/locations?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUniprotDatabases(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniprot_databases',
    idPrefix: 'uniprot_databases',
    sourceRepo: 'UniProt Databases',
    defaultJournal: 'UniProt Databases',
    defaultDesc: 'Diretório de bases bioinformáticas externas com referências cruzadas integradas ao UniProt.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.uniprot.org/database?query=${encodeURIComponent(q)}`,
  });
}

export async function searchGbifOrgs(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gbif_orgs',
    idPrefix: 'gbif_orgs',
    sourceRepo: 'GBIF Research Organizations',
    defaultJournal: 'GBIF Organizations',
    defaultDesc: 'Museus, herbários e instituições científicas publicadoras de dados globais de biodiversidade.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.gbif.org/publisher/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenfdaFoodRecalls(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_food_recalls',
    idPrefix: 'openfda_food_recalls',
    sourceRepo: 'openFDA Food Safety Recalls',
    defaultJournal: 'openFDA Food Safety',
    defaultDesc: 'Registros públicos de recalls e fiscalização sanitária de alimentos mantidos pela FDA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.accessdata.fda.gov/scripts/ires/index.cfm',
  });
}

export async function searchArticArtworks(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/artic_artworks',
    idPrefix: 'artic_artworks',
    sourceRepo: 'Art Institute of Chicago',
    defaultJournal: 'Art Institute of Chicago',
    defaultDesc: 'Coleção aberta de obras, história da arte e registros em domínio público (CC0) do AIC.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.artic.edu/collection?q=${encodeURIComponent(q)}`,
  });
}

export async function searchWellcomeWorks(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/wellcome_works',
    idPrefix: 'wellcome_works',
    sourceRepo: 'Wellcome Collection',
    defaultJournal: 'Wellcome Collection',
    defaultDesc: 'Catálogo histórico de medicina, saúde pública e ciências da vida da Wellcome Collection.',
    defaultLanguage: 'en',
    defaultType: 'book',
    portalUrlBuilder: (q) => `https://wellcomecollection.org/works?query=${encodeURIComponent(q)}`,
  });
}

export async function searchSmithsonianOpen(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/smithsonian_open',
    idPrefix: 'smithsonian_open',
    sourceRepo: 'Smithsonian Open Access',
    defaultJournal: 'Smithsonian Institution',
    defaultDesc: 'Acervo aberto de ciência, história natural, bibliotecas e museus do Smithsonian Institution.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.si.edu/search?edan_q=${encodeURIComponent(q)}`,
  });
}

export async function searchClevelandArt(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cleveland_art',
    idPrefix: 'cleveland_art',
    sourceRepo: 'Cleveland Museum of Art',
    defaultJournal: 'Cleveland Museum of Art',
    defaultDesc: 'Coleção aberta (CC0) de história da arte, arqueologia e cultura material do CMA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.clevelandart.org/art/collection/search?search=${encodeURIComponent(q)}`,
  });
}

export async function searchUsdaFdc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usda_fdc',
    idPrefix: 'usda_fdc',
    sourceRepo: 'USDA FoodData Central',
    defaultJournal: 'USDA FoodData Central',
    defaultDesc: 'Base oficial de composição nutricional e ciência de alimentos mantida pelo USDA / NAL.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://fdc.nal.usda.gov/food-search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiOmim(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_omim',
    idPrefix: 'ebi_omim',
    sourceRepo: 'OMIM (via EMBL-EBI)',
    defaultJournal: 'OMIM',
    defaultDesc: 'Catálogo de genes humanos e distúrbios genéticos mendelianos (Online Mendelian Inheritance in Man).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://omim.org/search?search=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiChebi(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_chebi',
    idPrefix: 'ebi_chebi',
    sourceRepo: 'EMBL-EBI ChEBI',
    defaultJournal: 'EMBL-EBI ChEBI',
    defaultDesc: 'Dicionário e ontologia de entidades químicas de interesse biológico do EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/chebi/advancedSearchFT.do?searchString=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiGo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_go',
    idPrefix: 'ebi_go',
    sourceRepo: 'EMBL-EBI Gene Ontology',
    defaultJournal: 'Gene Ontology',
    defaultDesc: 'Termos e definições controladas de processos biológicos e funções moleculares do Gene Ontology.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/QuickGO/search/${encodeURIComponent(q)}`,
  });
}

export async function searchEbiEmdb(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_emdb',
    idPrefix: 'ebi_emdb',
    sourceRepo: 'EMBL-EBI EMDB (Cryo-EM)',
    defaultJournal: 'EMBL-EBI EMDB',
    defaultDesc: 'Arquivo global de mapas estruturais de criomicroscopia eletrônica mantido pelo EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/emdb/search/${encodeURIComponent(q)}`,
  });
}

export async function searchEbiEfo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_efo',
    idPrefix: 'ebi_efo',
    sourceRepo: 'EMBL-EBI EFO Ontology',
    defaultJournal: 'EMBL-EBI EFO',
    defaultDesc: 'Experimental Factor Ontology descrevendo variáveis experimentais e biomédicas no EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/ols4/search?q=${encodeURIComponent(q)}&ontology=efo`,
  });
}

export async function searchEbiPdbe(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_pdbe',
    idPrefix: 'ebi_pdbe',
    sourceRepo: 'Protein Data Bank in Europe (PDBe)',
    defaultJournal: 'EMBL-EBI PDBe',
    defaultDesc: 'Estruturas macromoleculares 3D de proteínas e ácidos nucleicos no braço europeu do PDB.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/pdbe/entry/search/index?text:${encodeURIComponent(q)}`,
  });
}

export async function searchOpenfdaDrugRecalls(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_drug_recalls',
    idPrefix: 'openfda_drug_recalls',
    sourceRepo: 'openFDA Drug Enforcement',
    defaultJournal: 'openFDA Drug Enforcement',
    defaultDesc: 'Registros públicos de recalls e fiscalização farmacêutica da FDA (EUA).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.accessdata.fda.gov/scripts/ires/index.cfm',
  });
}

export async function searchOpenfdaDevice510k(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_device_510k',
    idPrefix: 'openfda_device_510k',
    sourceRepo: 'openFDA 510(k) Clearances',
    defaultJournal: 'openFDA 510(k)',
    defaultDesc: 'Aprovações pré-mercado 510(k) de dispositivos médicos registradas pela FDA (EUA).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?DeviceName=${encodeURIComponent(q)}`,
  });
}

export async function searchFederalRegister(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/federal_register',
    idPrefix: 'federal_register',
    sourceRepo: 'U.S. Federal Register',
    defaultJournal: 'U.S. Federal Register',
    defaultDesc: 'Atos, normas, diretrizes e avisos regulatórios oficiais do governo dos Estados Unidos.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.federalregister.gov/documents/search?conditions%5Bterm%5D=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiMesh(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_mesh',
    idPrefix: 'ebi_mesh',
    sourceRepo: 'MeSH Medical Subject Headings',
    defaultJournal: 'MeSH (via EMBL-EBI)',
    defaultDesc: 'Vocabulário controlado biomédico MeSH (NLM) indexado pelo motor de busca do EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://meshb.nlm.nih.gov/search?searchInField=allTerms&sort=&size=20&searchType=exactMatch&searchMethod=FullWord&q=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiPfam(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_pfam',
    idPrefix: 'ebi_pfam',
    sourceRepo: 'EMBL-EBI Pfam Protein Families',
    defaultJournal: 'EMBL-EBI Pfam',
    defaultDesc: 'Famílias e domínios funcionais de proteínas curados pelo consórcio Pfam/InterPro.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/interpro/entry/pfam/?search=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiRfam(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_rfam',
    idPrefix: 'ebi_rfam',
    sourceRepo: 'EMBL-EBI Rfam RNA Families',
    defaultJournal: 'EMBL-EBI Rfam',
    defaultDesc: 'Famílias estruturais e alinhamentos de RNAs não codificantes do banco Rfam (EMBL-EBI).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://rfam.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiMetabolomicsWb(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_metabolomics_wb',
    idPrefix: 'ebi_metabolomics_wb',
    sourceRepo: 'Metabolomics Workbench (EMBL-EBI)',
    defaultJournal: 'Metabolomics Workbench',
    defaultDesc: 'Estudos públicos de metabolômica do NIH Metabolomics Workbench indexados via EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.metabolomicsworkbench.org/data/DRCCMetadata.php?Mode=ProjectList',
  });
}

export async function searchEbiEnsemblGenomes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_ensembl_genomes',
    idPrefix: 'ebi_ensembl_genomes',
    sourceRepo: 'Ensembl Genomes (EMBL-EBI)',
    defaultJournal: 'Ensembl Genomes',
    defaultDesc: 'Genes e anotações genômicas de bactérias, fungos, plantas, protistas e metazoários.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/ebisearch/search?db=ensemblGenomes&query=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiTaxonomy(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_taxonomy',
    idPrefix: 'ebi_taxonomy',
    sourceRepo: 'EMBL-EBI Taxonomy',
    defaultJournal: 'EMBL-EBI Taxonomy',
    defaultDesc: 'Árvore taxonômica e identificadores de espécies utilizados pelo European Nucleotide Archive.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/ebisearch/search?db=taxonomy&query=${encodeURIComponent(q)}`,
  });
}

export async function searchGbifCollections(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gbif_collections',
    idPrefix: 'gbif_collections',
    sourceRepo: 'GBIF GRSciColl Collections',
    defaultJournal: 'GBIF GRSciColl Collections',
    defaultDesc: 'Catálogo mundial de coleções científicas, herbários e acervos biológicos no GBIF.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://scientific-collections.gbif.org/collection/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchGbifInstitutions(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gbif_institutions',
    idPrefix: 'gbif_institutions',
    sourceRepo: 'GBIF GRSciColl Institutions',
    defaultJournal: 'GBIF GRSciColl Institutions',
    defaultDesc: 'Registro global de museus, jardins botânicos e instituições mantenedoras de coleções.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://scientific-collections.gbif.org/institution/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenlibrarySubjects(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openlibrary_subjects',
    idPrefix: 'openlibrary_subjects',
    sourceRepo: 'Open Library Academic Subjects',
    defaultJournal: 'Open Library Academic Subjects',
    defaultDesc: 'Obras e livros catalogados por área temática acadêmica no Open Library.',
    defaultLanguage: 'en',
    defaultType: 'book',
    portalUrlBuilder: (q) => `https://openlibrary.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenfdaDrugNdc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_drug_ndc',
    idPrefix: 'openfda_drug_ndc',
    sourceRepo: 'openFDA Drug NDC Directory',
    defaultJournal: 'openFDA Drug NDC',
    defaultDesc: 'Diretório oficial NDC de medicamentos registrados na FDA com princípio ativo e classe farmacológica.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.accessdata.fda.gov/scripts/cder/ndc/index.cfm?searchterm=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenfdaDeviceRecalls(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_device_recalls',
    idPrefix: 'openfda_device_recalls',
    sourceRepo: 'openFDA Device Enforcement',
    defaultJournal: 'openFDA Device Enforcement',
    defaultDesc: 'Registros públicos de recalls e fiscalização de dispositivos médicos da FDA (EUA).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.accessdata.fda.gov/scripts/ires/index.cfm',
  });
}

export async function searchOpenfdaDrugEvents(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_drug_events',
    idPrefix: 'openfda_drug_events',
    sourceRepo: 'openFDA Drug Adverse Events (FAERS)',
    defaultJournal: 'openFDA FAERS',
    defaultDesc: 'Relatos públicos de eventos adversos e farmacovigilância de medicamentos registrados pela FDA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://open.fda.gov/apis/drug/event/',
  });
}

export async function searchOpenfdaAnimalEvents(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_animal_events',
    idPrefix: 'openfda_animal_events',
    sourceRepo: 'openFDA Animal & Veterinary Events',
    defaultJournal: 'openFDA CVM',
    defaultDesc: 'Registros públicos de eventos adversos veterinários coletados pelo CVM/FDA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://open.fda.gov/apis/animalandveterinary/event/',
  });
}

export async function searchOpenfdaDevicePma(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_device_pma',
    idPrefix: 'openfda_device_pma',
    sourceRepo: 'openFDA Device PMA Approvals',
    defaultJournal: 'openFDA PMA',
    defaultDesc: 'Aprovações pré-mercado (PMA) de dispositivos médicos de classe III na FDA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpma/pma.cfm',
  });
}

export async function searchOpenfdaFoodEvent(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_food_event',
    idPrefix: 'openfda_food_event',
    sourceRepo: 'openFDA Food Adverse Events (CAERS)',
    defaultJournal: 'openFDA CAERS',
    defaultDesc: 'Eventos adversos relacionados a alimentos e suplementos alimentares na base CAERS da FDA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://open.fda.gov/apis/food/event/',
  });
}

export async function searchOpenfdaDeviceUdi(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_device_udi',
    idPrefix: 'openfda_device_udi',
    sourceRepo: 'openFDA Device UDI (GUDID)',
    defaultJournal: 'openFDA GUDID',
    defaultDesc: 'Identificação única e metadados de segurança (RM) de dispositivos médicos no GUDID/FDA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://accessgudid.nlm.nih.gov/devices/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenfdaCosmeticEvent(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_cosmetic_event',
    idPrefix: 'openfda_cosmetic_event',
    sourceRepo: 'openFDA Cosmetic Adverse Events',
    defaultJournal: 'openFDA Cosmetic Events',
    defaultDesc: 'Relatos públicos de reações adversas envolvendo cosméticos registrados na FDA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://open.fda.gov/apis/cosmetic/event/',
  });
}

export async function searchNasaNeo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_neo',
    idPrefix: 'nasa_neo',
    sourceRepo: 'NASA Near-Earth Objects (NeoWs)',
    defaultJournal: 'NASA NeoWs',
    defaultDesc: 'Catálogo de asteroides e objetos próximos da Terra monitorados pelo NASA JPL.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://cneos.jpl.nasa.gov/',
  });
}

export async function searchUsgsEarthquakes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usgs_earthquakes',
    idPrefix: 'usgs_earthquakes',
    sourceRepo: 'USGS Earthquake Catalog',
    defaultJournal: 'USGS Earthquakes',
    defaultDesc: 'Catálogo geofísico em tempo real de eventos sísmicos globais mantido pelo USGS.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://earthquake.usgs.gov/earthquakes/map/',
  });
}

export async function searchWorldbankIndicators(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/worldbank_indicators',
    idPrefix: 'worldbank_indicators',
    sourceRepo: 'World Bank Open Data Indicators',
    defaultJournal: 'World Bank Indicators',
    defaultDesc: 'Indicadores abertos de economia, saúde, educação e desenvolvimento do Banco Mundial.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://data.worldbank.org/indicator?q=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiMerops(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_merops',
    idPrefix: 'ebi_merops',
    sourceRepo: 'EMBL-EBI MEROPS Peptidases',
    defaultJournal: 'EMBL-EBI MEROPS',
    defaultDesc: 'Base curada de peptidases (proteases) e famílias enzimáticas hospedada pelo EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/ebisearch/search?db=merops&query=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiUniref100(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_uniref100',
    idPrefix: 'ebi_uniref100',
    sourceRepo: 'EMBL-EBI UniRef100 Protein Clusters',
    defaultJournal: 'EMBL-EBI UniRef100',
    defaultDesc: 'Agrupamentos de sequências proteicas idênticas (100%) do UniProt/EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.uniprot.org/uniref?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiChemblAssay(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_chembl_assay',
    idPrefix: 'ebi_chembl_assay',
    sourceRepo: 'EMBL-EBI ChEMBL Bioassays',
    defaultJournal: 'EMBL-EBI ChEMBL Bioassays',
    defaultDesc: 'Bioensaios farmacológicos e triagens químicas curadas no banco ChEMBL (EMBL-EBI).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/chembl/g/#search_results/all/query=${encodeURIComponent(q)}`,
  });
}

export async function searchNobelPrizes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nobel_prizes',
    idPrefix: 'nobel_prizes',
    sourceRepo: 'Nobel Prize Awards',
    defaultJournal: 'Nobel Prize Awards',
    defaultDesc: 'Prêmios Nobel por categoria, ano e motivação oficial desde 1901 (Nobel Foundation API).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.nobelprize.org/prizes/',
  });
}

export async function searchWorldbankCountries(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/worldbank_countries',
    idPrefix: 'worldbank_countries',
    sourceRepo: 'World Bank Countries & Economies',
    defaultJournal: 'World Bank Countries',
    defaultDesc: 'Perfis de países, regiões e níveis de renda do Banco Mundial.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://data.worldbank.org/country',
  });
}

export async function searchGbifOccurrences(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gbif_occurrences',
    idPrefix: 'gbif_occurrences',
    sourceRepo: 'GBIF Biodiversity Occurrences',
    defaultJournal: 'GBIF Occurrences',
    defaultDesc: 'Registros georreferenciados globais de ocorrência de espécies do GBIF.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.gbif.org/occurrence/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchNasaDonkiCme(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_donki_cme',
    idPrefix: 'nasa_donki_cme',
    sourceRepo: 'NASA DONKI Coronal Mass Ejections',
    defaultJournal: 'NASA DONKI CME',
    defaultDesc: 'Ejeções de massa coronal e eventos solares catalogados pelo sistema DONKI da NASA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://kauai.ccmc.gsfc.nasa.gov/DONKI/',
  });
}

export async function searchNasaDonkiGst(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_donki_gst',
    idPrefix: 'nasa_donki_gst',
    sourceRepo: 'NASA DONKI Geomagnetic Storms',
    defaultJournal: 'NASA DONKI GST',
    defaultDesc: 'Tempestades geomagnéticas e índices Kp monitorados pela NASA e NOAA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://kauai.ccmc.gsfc.nasa.gov/DONKI/',
  });
}

export async function searchOpenfdaDrugsfda(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_drugsfda',
    idPrefix: 'openfda_drugsfda',
    sourceRepo: 'openFDA Drugs@FDA Approvals',
    defaultJournal: 'openFDA Drugs@FDA',
    defaultDesc: 'Histórico oficial de aprovações e submissões farmacêuticas no Drugs@FDA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.accessdata.fda.gov/scripts/cder/daf/',
  });
}

export async function searchOpenfdaDeviceReg(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_device_reg',
    idPrefix: 'openfda_device_reg',
    sourceRepo: 'openFDA Device Registrations',
    defaultJournal: 'openFDA Device Registrations',
    defaultDesc: 'Registro oficial de estabelecimentos e listagens de dispositivos médicos na FDA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfRL/rl.cfm',
  });
}

export async function searchEbiSraStudy(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_sra_study',
    idPrefix: 'ebi_sra_study',
    sourceRepo: 'EMBL-EBI SRA Sequencing Studies',
    defaultJournal: 'EMBL-EBI SRA Study',
    defaultDesc: 'Estudos de sequenciamento de nucleotídeos do Sequence Read Archive via EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/ebisearch/search?db=sra-study&query=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiRhea(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_rhea',
    idPrefix: 'ebi_rhea',
    sourceRepo: 'EMBL-EBI Rhea Biochemical Reactions',
    defaultJournal: 'EMBL-EBI Rhea',
    defaultDesc: 'Banco curado de reações bioquímicas e enzimáticas do SIB/EMBL-EBI Rhea.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.rhea-db.org/rhea?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiUniref90(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_uniref90',
    idPrefix: 'ebi_uniref90',
    sourceRepo: 'EMBL-EBI UniRef90 Protein Clusters',
    defaultJournal: 'EMBL-EBI UniRef90',
    defaultDesc: 'Agrupamentos de sequências proteicas com 90% de identidade (UniProt/EMBL-EBI).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.uniprot.org/uniref?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiUniref50(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_uniref50',
    idPrefix: 'ebi_uniref50',
    sourceRepo: 'EMBL-EBI UniRef50 Protein Clusters',
    defaultJournal: 'EMBL-EBI UniRef50',
    defaultDesc: 'Agrupamentos de sequências proteicas com 50% de identidade (UniProt/EMBL-EBI).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.uniprot.org/uniref?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEbiChemblTarget(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_chembl_target',
    idPrefix: 'ebi_chembl_target',
    sourceRepo: 'EMBL-EBI ChEMBL Drug Targets',
    defaultJournal: 'EMBL-EBI ChEMBL Targets',
    defaultDesc: 'Alvos terapêuticos e moleculares curados no banco farmacológico ChEMBL (EMBL-EBI).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ebi.ac.uk/chembl/g/#search_results/targets/query=${encodeURIComponent(q)}`,
  });
}

export async function searchNlmIcd10(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_icd10',
    idPrefix: 'nlm_icd10',
    sourceRepo: 'NLM ICD-10-CM Diagnoses',
    defaultJournal: 'NIH / NLM ICD-10-CM',
    defaultDesc: 'Classificação internacional de diagnósticos clínicos ICD-10-CM (NIH/NLM).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://icd10cmtool.cdc.gov/?fy=FY2025&query=${encodeURIComponent(q)}`,
  });
}

export async function searchNlmConditions(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_conditions',
    idPrefix: 'nlm_conditions',
    sourceRepo: 'NLM Medical Conditions',
    defaultJournal: 'NIH / NLM Medical Conditions',
    defaultDesc: 'Catálogo de condições médicas e sinônimos clínicos com códigos ICD-10-CM (NIH/NLM).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://medlineplus.gov/search/?query=${encodeURIComponent(q)}`,
  });
}

export async function searchNlmRxterms(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_rxterms',
    idPrefix: 'nlm_rxterms',
    sourceRepo: 'NLM RxTerms Medications',
    defaultJournal: 'NIH / NLM RxTerms',
    defaultDesc: 'Vocabulário clínico de medicamentos, concentrações, formas farmacêuticas e códigos RxCUI (NIH/NLM).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://clinicaltables.nlm.nih.gov/apidoc/rxterms/v3/doc.html',
  });
}

export async function searchNlmGenes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_genes',
    idPrefix: 'nlm_genes',
    sourceRepo: 'NLM NCBI Genes',
    defaultJournal: 'NCBI / NLM Genes',
    defaultDesc: 'Base de genes humanos e símbolos HGNC/NCBI com localização cromossômica (NIH/NLM).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ncbi.nlm.nih.gov/gene/?term=${encodeURIComponent(q)}`,
  });
}

export async function searchNlmHpo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_hpo',
    idPrefix: 'nlm_hpo',
    sourceRepo: 'NLM Human Phenotype Ontology (HPO)',
    defaultJournal: 'NLM HPO Ontology',
    defaultDesc: 'Ontologia padronizada de anormalidades fenotípicas humanas (HPO/NIH/NLM).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://hpo.jax.org/browse/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchNlmLoinc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_loinc',
    idPrefix: 'nlm_loinc',
    sourceRepo: 'NLM LOINC Clinical Tests',
    defaultJournal: 'NLM LOINC',
    defaultDesc: 'Códigos e descrições padronizadas de exames laboratoriais e observações clínicas (LOINC/NIH/NLM).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://loinc.org/search/?t=1&s=${encodeURIComponent(q)}`,
  });
}

export async function searchNasaDonkiFlr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_donki_flr',
    idPrefix: 'nasa_donki_flr',
    sourceRepo: 'NASA DONKI Solar Flares',
    defaultJournal: 'NASA DONKI FLR',
    defaultDesc: 'Registros de erupções solares (classes C/M/X) e regiões ativas do NASA CCMC DONKI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://ccmc.gsfc.nasa.gov/tools/DONKI/',
  });
}

export async function searchNasaDonkiSep(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_donki_sep',
    idPrefix: 'nasa_donki_sep',
    sourceRepo: 'NASA DONKI Solar Energetic Particles',
    defaultJournal: 'NASA DONKI SEP',
    defaultDesc: 'Eventos de partículas energéticas solares (SEP) do NASA CCMC DONKI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://ccmc.gsfc.nasa.gov/tools/DONKI/',
  });
}

export async function searchNasaDonkiIps(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_donki_ips',
    idPrefix: 'nasa_donki_ips',
    sourceRepo: 'NASA DONKI Interplanetary Shocks',
    defaultJournal: 'NASA DONKI IPS',
    defaultDesc: 'Choques interplanetários registrados pelo catálogo NASA CCMC DONKI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://ccmc.gsfc.nasa.gov/tools/DONKI/',
  });
}

export async function searchNoaaSwpcAlerts(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_swpc_alerts',
    idPrefix: 'noaa_swpc_alerts',
    sourceRepo: 'NOAA SWPC Space Weather Alerts',
    defaultJournal: 'NOAA SWPC Alerts',
    defaultDesc: 'Alertas e avisos oficiais de clima espacial emitidos pelo NOAA SWPC.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/products/alerts-watches-and-warnings',
  });
}

export async function searchNoaaSolarCycle(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_solar_cycle',
    idPrefix: 'noaa_solar_cycle',
    sourceRepo: 'NOAA Solar Cycle Indices',
    defaultJournal: 'NOAA Solar Cycle',
    defaultDesc: 'Série histórica mensal de manchas solares (SSN) e fluxo F10.7 desde 1749 (NOAA SWPC / SILSO).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/products/solar-cycle-progression',
  });
}

export async function searchEbiAlphafold(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_alphafold',
    idPrefix: 'ebi_alphafold',
    sourceRepo: 'AlphaFold Protein Structures (EMBL-EBI)',
    defaultJournal: 'EMBL-EBI AlphaFold DB',
    defaultDesc: 'Modelos estruturais 3D de proteínas previstos pelo banco AlphaFold DB (EMBL-EBI).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://alphafold.ebi.ac.uk/search/text/${encodeURIComponent(q)}`,
  });
}

export async function searchOpenlibraryBooks(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openlibrary_books',
    idPrefix: 'openlibrary_books',
    sourceRepo: 'Open Library Books',
    defaultJournal: 'Open Library',
    defaultDesc: 'Catálogo aberto de livros e edições acadêmicas via Open Library Search API.',
    defaultLanguage: 'en',
    defaultType: 'book',
    portalUrlBuilder: (q) => `https://openlibrary.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchNasaExoplanets(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_exoplanets',
    idPrefix: 'nasa_exoplanets',
    sourceRepo: 'NASA Exoplanet Archive',
    defaultJournal: 'NASA Exoplanet Archive',
    defaultDesc: 'Exoplanetas confirmados e parâmetros orbitais (NASA/Caltech IPAC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://exoplanetarchive.ipac.caltech.edu/',
  });
}

export async function searchNasaEonet(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_eonet',
    idPrefix: 'nasa_eonet',
    sourceRepo: 'NASA EONET Natural Events',
    defaultJournal: 'NASA EONET',
    defaultDesc: 'Rastreador global de eventos naturais da NASA (ciclones, vulcões, queimadas e gelo marinho).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://eonet.gsfc.nasa.gov/',
  });
}

export async function searchOpenfdaDrugShortages(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_drug_shortages',
    idPrefix: 'openfda_drug_shortages',
    sourceRepo: 'openFDA Drug Shortages',
    defaultJournal: 'openFDA Drug Shortages',
    defaultDesc: 'Registros oficiais de disponibilidade e desabastecimento de medicamentos (FDA/EUA).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://dps.fda.gov/drugshortages',
  });
}

export async function searchNoaaKpIndex(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_kp_index',
    idPrefix: 'noaa_kp_index',
    sourceRepo: 'NOAA Planetary K-index (Kp)',
    defaultJournal: 'NOAA SWPC Kp',
    defaultDesc: 'Medições recentes do índice geomagnético planetário Kp (NOAA SWPC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/products/planetary-k-index',
  });
}

export async function searchRxnavDrugs(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/rxnav_drugs',
    idPrefix: 'rxnav_drugs',
    sourceRepo: 'NIH RxNav / RxNorm Drugs',
    defaultJournal: 'NIH / NLM RxNorm',
    defaultDesc: 'Nomenclatura farmacológica normalizada de medicamentos e códigos RxCUI (NIH/NLM).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://mor.nlm.nih.gov/RxNav/',
  });
}

export async function searchNlmIcd11(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_icd11',
    idPrefix: 'nlm_icd11',
    sourceRepo: 'WHO ICD-11 Codes (NLM)',
    defaultJournal: 'WHO ICD-11 / NLM',
    defaultDesc: 'Classificação Internacional de Doenças ICD-11 (OMS) via NIH/NLM Clinical Tables.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://icd.who.int/en',
  });
}

export async function searchNlmSnps(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_snps',
    idPrefix: 'nlm_snps',
    sourceRepo: 'NCBI dbSNP Variants (NLM)',
    defaultJournal: 'NCBI dbSNP / NLM',
    defaultDesc: 'Polimorfismos de nucleotídeo único (SNPs) com cromossomo, posição e gene (NCBI/NLM).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ncbi.nlm.nih.gov/snp/?term=${encodeURIComponent(q)}`,
  });
}

export async function searchNlmDiseases(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_diseases',
    idPrefix: 'nlm_diseases',
    sourceRepo: 'NLM Genetic Disease Names',
    defaultJournal: 'NIH / NLM MedGen',
    defaultDesc: 'Índice de doenças e condições genéticas do catálogo MedGen/NCBI (NIH/NLM).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ncbi.nlm.nih.gov/medgen/?term=${encodeURIComponent(q)}`,
  });
}

export async function searchNlmIcd9dx(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_icd9dx',
    idPrefix: 'nlm_icd9dx',
    sourceRepo: 'NLM ICD-9-CM Diagnoses',
    defaultJournal: 'NLM ICD-9-CM Dx',
    defaultDesc: 'Classificação histórica de diagnósticos clínicos ICD-9-CM (NIH/NLM).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://clinicaltables.nlm.nih.gov/apidoc/icd9cm_dx/v3/doc.html',
  });
}

export async function searchNlmIcd9sg(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_icd9sg',
    idPrefix: 'nlm_icd9sg',
    sourceRepo: 'NLM ICD-9-CM Procedures',
    defaultJournal: 'NLM ICD-9-CM Procedures',
    defaultDesc: 'Códigos históricos de procedimentos cirúrgicos e clínicos ICD-9-CM (NIH/NLM).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://clinicaltables.nlm.nih.gov/apidoc/icd9cm_sg/v3/doc.html',
  });
}

export async function searchNlmUcum(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_ucum',
    idPrefix: 'nlm_ucum',
    sourceRepo: 'NLM UCUM Scientific Units',
    defaultJournal: 'NLM UCUM',
    defaultDesc: 'Padrão internacional de unidades científicas e biomédicas UCUM (Regenstrief/NLM).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://ucum.org/ucum',
  });
}

export async function searchDataciteClients(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/datacite_clients',
    idPrefix: 'datacite_clients',
    sourceRepo: 'DataCite Repositories & Clients',
    defaultJournal: 'DataCite Registry',
    defaultDesc: 'Repositórios científicos e clientes emissores de DOI registrados no DataCite.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://commons.datacite.org/repositories?query=${encodeURIComponent(q)}`,
  });
}

export async function searchWbSources(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/wb_sources',
    idPrefix: 'wb_sources',
    sourceRepo: 'World Bank Data Sources',
    defaultJournal: 'World Bank Open Data',
    defaultDesc: 'Bases estatísticas e coleções de dados oficiais catalogadas pelo Banco Mundial.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://datacatalog.worldbank.org/',
  });
}

export async function searchWbTopics(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/wb_topics',
    idPrefix: 'wb_topics',
    sourceRepo: 'World Bank Research Topics',
    defaultJournal: 'World Bank Topics',
    defaultDesc: 'Temas macroeconômicos, sociais e de desenvolvimento global do Banco Mundial.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://data.worldbank.org/topic',
  });
}

export async function searchNihRxclass(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nih_rxclass',
    idPrefix: 'nih_rxclass',
    sourceRepo: 'NIH RxClass Drug Classifications',
    defaultJournal: 'NIH / NLM RxClass',
    defaultDesc: 'Classificações terapêuticas e classes farmacológicas por medicamento (NIH/NLM RxClass).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://mor.nlm.nih.gov/RxNav/',
  });
}

export async function searchNlmCosmic(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_cosmic',
    idPrefix: 'nlm_cosmic',
    sourceRepo: 'COSMIC Cancer Mutations (NLM)',
    defaultJournal: 'COSMIC / NLM',
    defaultDesc: 'Catálogo de mutações somáticas em câncer (COSMIC / Wellcome Sanger) via NIH/NLM.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://cancer.sanger.ac.uk/cosmic/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchNlmRefseqs(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_refseqs',
    idPrefix: 'nlm_refseqs',
    sourceRepo: 'NCBI RefSeq Transcripts (NLM)',
    defaultJournal: 'NCBI RefSeq / NLM',
    defaultDesc: 'Sequências de referência gênicas e transcritos NCBI RefSeq via NIH/NLM.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ncbi.nlm.nih.gov/nuccore/?term=${encodeURIComponent(q)}`,
  });
}

export async function searchNlmHcpcs(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_hcpcs',
    idPrefix: 'nlm_hcpcs',
    sourceRepo: 'NLM HCPCS Medical Codes',
    defaultJournal: 'NLM HCPCS',
    defaultDesc: 'Códigos padronizados de procedimentos e insumos médicos HCPCS (CMS/NIH/NLM).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://clinicaltables.nlm.nih.gov/apidoc/hcpcs/v3/doc.html',
  });
}

export async function searchNlmProcedures(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_procedures',
    idPrefix: 'nlm_procedures',
    sourceRepo: 'NLM Clinical Procedures',
    defaultJournal: 'NIH / NLM Procedures',
    defaultDesc: 'Índice de procedimentos clínicos e diagnósticos mantido pela NIH/NLM.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://medlineplus.gov/search/?query=${encodeURIComponent(q)}`,
  });
}

export async function searchNlmCyto(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_cyto',
    idPrefix: 'nlm_cyto',
    sourceRepo: 'NLM Cytogenetic Locations',
    defaultJournal: 'NLM Cytogenetics',
    defaultDesc: 'Lócus e bandas cromossômicas humanas padronizadas via NIH/NLM.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.ncbi.nlm.nih.gov/gene/?term=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenfdaTobaccoProblem(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_tobacco_problem',
    idPrefix: 'openfda_tobacco_problem',
    sourceRepo: 'openFDA Tobacco Problem Reports',
    defaultJournal: 'openFDA Tobacco',
    defaultDesc: 'Relatórios oficiais de problemas relacionados a produtos de tabaco (FDA/EUA).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://open.fda.gov/apis/tobacco/problem/',
  });
}

export async function searchNoaaGoesXray(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_goes_xray',
    idPrefix: 'noaa_goes_xray',
    sourceRepo: 'NOAA GOES Solar X-ray Flux',
    defaultJournal: 'NOAA GOES X-ray',
    defaultDesc: 'Medições recentes do fluxo de raios X solares coletadas pelos satélites GOES (NOAA SWPC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/products/goes-x-ray-flux',
  });
}

export async function searchNasaDonkiHss(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_donki_hss',
    idPrefix: 'nasa_donki_hss',
    sourceRepo: 'NASA DONKI High-Speed Streams',
    defaultJournal: 'NASA DONKI HSS',
    defaultDesc: 'Eventos de correntes solares de alta velocidade (HSS) registrados no NASA CCMC DONKI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://ccmc.gsfc.nasa.gov/tools/DONKI/',
  });
}

export async function searchNoaaGoesProtons(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_goes_protons',
    idPrefix: 'noaa_goes_protons',
    sourceRepo: 'NOAA GOES Integral Protons Flux',
    defaultJournal: 'NOAA GOES Protons',
    defaultDesc: 'Medições recentes do fluxo integral de prótons solares coletadas pelos satélites GOES (NOAA SWPC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/products/goes-proton-flux',
  });
}

export async function searchGdcProjects(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gdc_projects',
    idPrefix: 'gdc_projects',
    sourceRepo: 'NCI GDC Cancer Projects',
    defaultJournal: 'NCI GDC',
    defaultDesc: 'Projetos oficiais de genômica oncológica do NCI Genomic Data Commons.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://portal.gdc.cancer.gov/projects',
  });
}

export async function searchCbioportalStudies(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cbioportal_studies',
    idPrefix: 'cbioportal_studies',
    sourceRepo: 'cBioPortal Cancer Genomics Studies',
    defaultJournal: 'cBioPortal',
    defaultDesc: 'Estudos de genômica do câncer e coortes moleculares do cBioPortal.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.cbioportal.org/',
  });
}

export async function searchJplCad(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/jpl_cad',
    idPrefix: 'jpl_cad',
    sourceRepo: 'NASA JPL Close-Approach Data',
    defaultJournal: 'NASA JPL CAD',
    defaultDesc: 'Aproximações orbitais de asteroides e cometas monitoradas pelo NASA JPL CNEOS.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://cneos.jpl.nasa.gov/ca/',
  });
}

export async function searchJplFireball(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/jpl_fireball',
    idPrefix: 'jpl_fireball',
    sourceRepo: 'NASA JPL Fireball & Bolide Data',
    defaultJournal: 'NASA JPL Fireball',
    defaultDesc: 'Observações de bólidos e meteoros luminosos catalogadas pelo NASA JPL CNEOS.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://cneos.jpl.nasa.gov/fireballs/',
  });
}

export async function searchJplSentry(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/jpl_sentry',
    idPrefix: 'jpl_sentry',
    sourceRepo: 'NASA JPL Sentry Impact Risk',
    defaultJournal: 'NASA JPL Sentry',
    defaultDesc: 'Catálogo de objetos próximos à Terra com análise de risco de impacto (NASA JPL Sentry).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://cneos.jpl.nasa.gov/sentry/',
  });
}

export async function searchLl2Launches(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ll2_launches',
    idPrefix: 'll2_launches',
    sourceRepo: 'Spaceflight Launch Library 2',
    defaultJournal: 'Launch Library 2',
    defaultDesc: 'Base aberta de lançamentos orbitais e missões espaciais internacionais.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://thespacedevs.com/llapi',
  });
}

export async function searchVamObjects(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/vam_objects',
    idPrefix: 'vam_objects',
    sourceRepo: 'V&A Museum Collections',
    defaultJournal: 'V&A Museum',
    defaultDesc: 'Acervo histórico, artístico e científico do Victoria and Albert Museum.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://collections.vam.ac.uk/',
  });
}

export async function searchOpenfdaDevRecall(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_dev_recall',
    idPrefix: 'openfda_dev_recall',
    sourceRepo: 'openFDA Medical Device Recalls',
    defaultJournal: 'openFDA Device Recall',
    defaultDesc: 'Recalls oficiais de dispositivos médicos registrados na base openFDA CDRH.',
    defaultLanguage: 'en',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfres/res.cfm',
  });
}

export async function searchOpenfdaNsde(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_nsde',
    idPrefix: 'openfda_nsde',
    sourceRepo: 'openFDA NDC SPL Data Elements',
    defaultJournal: 'openFDA NSDE',
    defaultDesc: 'Elementos estruturados de rotulagem e códigos NDC de medicamentos registrados na FDA.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://open.fda.gov/apis/other/nsde/',
  });
}

export async function searchOpenfdaHistorical(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_historical',
    idPrefix: 'openfda_historical',
    sourceRepo: 'openFDA Historical Documents',
    defaultJournal: 'openFDA Historical',
    defaultDesc: 'Documentos históricos e comunicados regulatórios oficiais da U.S. FDA.',
    defaultLanguage: 'en',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://open.fda.gov/apis/other/historicaldocument/',
  });
}

export async function searchNoaaGoesFlares(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_goes_flares',
    idPrefix: 'noaa_goes_flares',
    sourceRepo: 'NOAA GOES Solar X-ray Flares',
    defaultJournal: 'NOAA GOES Flares',
    defaultDesc: 'Erupções solares de raios X detectadas nos últimos 7 dias pelos satélites GOES (NOAA SWPC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/products/goes-x-ray-flux',
  });
}

export async function searchNasaDonkiWsa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_donki_wsa',
    idPrefix: 'nasa_donki_wsa',
    sourceRepo: 'NASA DONKI WSA-Enlil Simulations',
    defaultJournal: 'NASA DONKI WSA-Enlil',
    defaultDesc: 'Simulações numéricas WSA-Enlil de propagação de vento solar e CMEs (NASA CCMC DONKI).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://ccmc.gsfc.nasa.gov/tools/DONKI/',
  });
}

export async function searchNasaDonkiNotif(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_donki_notif',
    idPrefix: 'nasa_donki_notif',
    sourceRepo: 'NASA DONKI Space Weather Notifications',
    defaultJournal: 'NASA DONKI Notifications',
    defaultDesc: 'Boletins e notificações de clima espacial emitidos pelo NASA CCMC DONKI.',
    defaultLanguage: 'en',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://ccmc.gsfc.nasa.gov/tools/DONKI/',
  });
}

export async function searchOpenfdaDeviceEvent(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openfda_device_event',
    idPrefix: 'openfda_device_event',
    sourceRepo: 'openFDA Device Adverse Events (MAUDE)',
    defaultJournal: 'openFDA MAUDE',
    defaultDesc: 'Relatórios de eventos adversos com dispositivos médicos registrados na base MAUDE/openFDA.',
    defaultLanguage: 'en',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://open.fda.gov/apis/device/event/',
  });
}

export async function searchGdcGenes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gdc_genes',
    idPrefix: 'gdc_genes',
    sourceRepo: 'NCI GDC Cancer Genes',
    defaultJournal: 'NCI GDC Genes',
    defaultDesc: 'Genes associados ao câncer com anotação genômica do NCI Genomic Data Commons.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://portal.gdc.cancer.gov/',
  });
}

export async function searchCbioportalCancertypes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cbioportal_cancertypes',
    idPrefix: 'cbioportal_cancertypes',
    sourceRepo: 'cBioPortal Cancer Types',
    defaultJournal: 'cBioPortal OncoTree',
    defaultDesc: 'Taxonomia OncoTree de tipos e subtipos tumorais utilizados no cBioPortal.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.cbioportal.org/',
  });
}

export async function searchNlmNpiOrg(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_npi_org',
    idPrefix: 'nlm_npi_org',
    sourceRepo: 'NLM NPI Healthcare Organizations',
    defaultJournal: 'NLM NPI Organizations',
    defaultDesc: 'Organizações de saúde e hospitais catalogados no registro NPI (NLM Clinical Tables).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://npiregistry.cms.hhs.gov/',
  });
}

export async function searchNlmNpiIdv(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_npi_idv',
    idPrefix: 'nlm_npi_idv',
    sourceRepo: 'NLM NPI Healthcare Providers',
    defaultJournal: 'NLM NPI Providers',
    defaultDesc: 'Profissionais e especialidades de saúde catalogados no registro NPI (NLM Clinical Tables).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://npiregistry.cms.hhs.gov/',
  });
}

export async function searchWbRegions(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/wb_regions',
    idPrefix: 'wb_regions',
    sourceRepo: 'World Bank Regions',
    defaultJournal: 'World Bank Regions',
    defaultDesc: 'Agrupamentos regionais e macrorregiões estatísticas do Banco Mundial.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://data.worldbank.org/',
  });
}

export async function searchWbIncome(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/wb_income',
    idPrefix: 'wb_income',
    sourceRepo: 'World Bank Income Levels',
    defaultJournal: 'World Bank Income Levels',
    defaultDesc: 'Classificações econômicas de faixas de renda de países e economias no Banco Mundial.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://datahelpdesk.worldbank.org/knowledgebase/articles/906519-world-bank-country-and-lending-groups',
  });
}

export async function searchNoaaGoesMag(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_goes_mag',
    idPrefix: 'noaa_goes_mag',
    sourceRepo: 'NOAA GOES Magnetometers',
    defaultJournal: 'NOAA GOES Magnetometer',
    defaultDesc: 'Leituras recentes do campo magnético espacial dos satélites GOES (NOAA SWPC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/products/goes-magnetometer',
  });
}

export async function searchNoaaGoesElectrons(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_goes_electrons',
    idPrefix: 'noaa_goes_electrons',
    sourceRepo: 'NOAA GOES Integral Electrons Flux',
    defaultJournal: 'NOAA GOES Electrons',
    defaultDesc: 'Medições recentes do fluxo integral de elétrons energéticos dos satélites GOES (NOAA SWPC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/products/goes-electron-flux',
  });
}

export async function searchNoaaSwpcKp1m(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_swpc_kp1m',
    idPrefix: 'noaa_swpc_kp1m',
    sourceRepo: 'NOAA SWPC Planetary K-index (1-Min)',
    defaultJournal: 'NOAA SWPC Kp 1-Min',
    defaultDesc: 'Série temporal de 1 minuto do índice geomagnético planetário Kp (NOAA SWPC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/products/planetary-k-index',
  });
}

export async function searchGdcCases(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gdc_cases',
    idPrefix: 'gdc_cases',
    sourceRepo: 'NCI GDC Cancer Cases',
    defaultJournal: 'NCI GDC Cases',
    defaultDesc: 'Casos clínicos e genômicos oncológicos do NCI Genomic Data Commons.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://portal.gdc.cancer.gov/repository',
  });
}

export async function searchGdcFiles(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gdc_files',
    idPrefix: 'gdc_files',
    sourceRepo: 'NCI GDC Genomic Files',
    defaultJournal: 'NCI GDC Files',
    defaultDesc: 'Arquivos de dados genômicos e metadados experimentais do NCI Genomic Data Commons.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://portal.gdc.cancer.gov/repository',
  });
}

export async function searchCbioportalGenePanels(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cbioportal_gene_panels',
    idPrefix: 'cbioportal_gene_panels',
    sourceRepo: 'cBioPortal Gene Panels',
    defaultJournal: 'cBioPortal Gene Panels',
    defaultDesc: 'Painéis gênicos oncológicos catalogados no cBioPortal.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.cbioportal.org/',
  });
}

export async function searchDatacitePrefixes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/datacite_prefixes',
    idPrefix: 'datacite_prefixes',
    sourceRepo: 'DataCite DOI Prefixes',
    defaultJournal: 'DataCite Prefixes',
    defaultDesc: 'Prefixos DOI registrados na infraestrutura DataCite.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://commons.datacite.org/',
  });
}

export async function searchCrossrefTypes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/crossref_types',
    idPrefix: 'crossref_types',
    sourceRepo: 'Crossref Publication Types',
    defaultJournal: 'Crossref Types',
    defaultDesc: 'Tipos oficiais de publicação catalogados pela Crossref.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://api.crossref.org/types',
  });
}

export async function searchGbifNetworks(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gbif_networks',
    idPrefix: 'gbif_networks',
    sourceRepo: 'GBIF Biodiversity Networks',
    defaultJournal: 'GBIF Networks',
    defaultDesc: 'Redes de dados de biodiversidade registradas no GBIF.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.gbif.org/network/search',
  });
}

export async function searchGbifNodes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gbif_nodes',
    idPrefix: 'gbif_nodes',
    sourceRepo: 'GBIF Country & Regional Nodes',
    defaultJournal: 'GBIF Nodes',
    defaultDesc: 'Nós nacionais e regionais participantes da rede GBIF.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.gbif.org/the-gbif-network',
  });
}

export async function searchObisInstitutes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/obis_institutes',
    idPrefix: 'obis_institutes',
    sourceRepo: 'OBIS Marine Research Institutes',
    defaultJournal: 'OBIS Institutes',
    defaultDesc: 'Institutos de pesquisa marinha contribuintes do OBIS (UNESCO/IOC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://obis.org/institutes',
  });
}

export async function searchObisNodes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/obis_nodes',
    idPrefix: 'obis_nodes',
    sourceRepo: 'OBIS Regional Nodes (UNESCO/IOC)',
    defaultJournal: 'OBIS Nodes',
    defaultDesc: 'Nós regionais de biodiversidade oceânica do OBIS (UNESCO/IOC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://obis.org/nodes',
  });
}

export async function searchNoaaSwpcDst(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_swpc_dst',
    idPrefix: 'noaa_swpc_dst',
    sourceRepo: 'NOAA SWPC Kyoto Dst Index',
    defaultJournal: 'NOAA SWPC Kyoto Dst',
    defaultDesc: 'Série temporal do índice geomagnético Kyoto Dst (NOAA SWPC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/products/geospace-magnetosphere-movies',
  });
}

export async function searchNoaaSwpcF107(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_swpc_f107',
    idPrefix: 'noaa_swpc_f107',
    sourceRepo: 'NOAA SWPC Solar F10.7 cm Flux',
    defaultJournal: 'NOAA SWPC F10.7 Flux',
    defaultDesc: 'Fluxo de rádio solar em 10,7 cm monitorado pela NOAA SWPC.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/phenomena/f107-cm-radio-emissions',
  });
}

export async function searchNoaaSwpcSunspots(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_swpc_sunspots',
    idPrefix: 'noaa_swpc_sunspots',
    sourceRepo: 'NOAA SWPC Sunspot Cycle History',
    defaultJournal: 'NOAA SWPC Sunspots',
    defaultDesc: 'Série histórica mensal de manchas solares (SSN) desde 1749 (NOAA SWPC / SILSO).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/products/solar-cycle-progression',
  });
}

export async function searchSpaceflightNewsArticles(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/spaceflight_news_articles',
    idPrefix: 'spaceflight_news_articles',
    sourceRepo: 'Spaceflight News Science Articles',
    defaultJournal: 'Spaceflight News API',
    defaultDesc: 'Artigos recentes sobre ciência espacial e engenharia aeroespacial.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: () => 'https://spaceflightnewsapi.net/',
  });
}

export async function searchSpaceflightNewsReports(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/spaceflight_news_reports',
    idPrefix: 'spaceflight_news_reports',
    sourceRepo: 'Spaceflight News Mission Reports',
    defaultJournal: 'Spaceflight Mission Reports',
    defaultDesc: 'Relatórios técnicos de missões espaciais internacionais.',
    defaultLanguage: 'en',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://spaceflightnewsapi.net/',
  });
}

export async function searchSpaceflightNewsBlogs(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/spaceflight_news_blogs',
    idPrefix: 'spaceflight_news_blogs',
    sourceRepo: 'Spaceflight News Research Blogs',
    defaultJournal: 'Spaceflight Research Blogs',
    defaultDesc: 'Notas e blogs oficiais de pesquisa de agências espaciais.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: () => 'https://spaceflightnewsapi.net/',
  });
}

export async function searchReactomeTopPathways(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/reactome_top_pathways',
    idPrefix: 'reactome_top_pathways',
    sourceRepo: 'Reactome Human Top Pathways',
    defaultJournal: 'Reactome Pathways',
    defaultDesc: 'Principais vias biológicas humanas curadas no Reactome.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://reactome.org/PathwayBrowser/',
  });
}

export async function searchReactomeSpecies(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/reactome_species',
    idPrefix: 'reactome_species',
    sourceRepo: 'Reactome Model Species',
    defaultJournal: 'Reactome Species',
    defaultDesc: 'Espécies modelo e organismos catalogados no Reactome.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://reactome.org/',
  });
}

export async function searchEnsemblSpecies(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ensembl_species',
    idPrefix: 'ensembl_species',
    sourceRepo: 'Ensembl Genome Species',
    defaultJournal: 'Ensembl (EMBL-EBI)',
    defaultDesc: 'Catálogo de espécies e montagens genômicas do Ensembl (EMBL-EBI).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.ensembl.org/',
  });
}

export async function searchGdcAnnotations(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gdc_annotations',
    idPrefix: 'gdc_annotations',
    sourceRepo: 'NCI GDC Genomic Annotations',
    defaultJournal: 'NCI GDC Annotations',
    defaultDesc: 'Anotações técnicas sobre casos e arquivos oncológicos do NCI GDC.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://portal.gdc.cancer.gov/',
  });
}

export async function searchCbioportalGenes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cbioportal_genes',
    idPrefix: 'cbioportal_genes',
    sourceRepo: 'cBioPortal Oncology Genes',
    defaultJournal: 'cBioPortal Genes',
    defaultDesc: 'Genes oncológicos e símbolos HUGO/Entrez catalogados no cBioPortal.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.cbioportal.org/',
  });
}

export async function searchObisCountries(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/obis_countries',
    idPrefix: 'obis_countries',
    sourceRepo: 'OBIS Marine Biodiversity Countries',
    defaultJournal: 'OBIS Countries',
    defaultDesc: 'Países e jurisdições costeiras no sistema OBIS (UNESCO/IOC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://obis.org/countries',
  });
}

export async function searchObisAreas(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/obis_areas',
    idPrefix: 'obis_areas',
    sourceRepo: 'OBIS Marine Biodiversity Areas',
    defaultJournal: 'OBIS Areas',
    defaultDesc: 'Áreas marinhas ecológicas catalogadas no OBIS (UNESCO/IOC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://obis.org/',
  });
}

export async function searchNoaaSwpcRegions(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_swpc_regions',
    idPrefix: 'noaa_swpc_regions',
    sourceRepo: 'NOAA SWPC Active Solar Regions',
    defaultJournal: 'NOAA SWPC Solar Regions',
    defaultDesc: 'Resumo de regiões solares ativas e explosões solares (NOAA SWPC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/products/solar-region-summary',
  });
}

export async function searchNoaaSwpcKpForecast(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_swpc_kp_forecast',
    idPrefix: 'noaa_swpc_kp_forecast',
    sourceRepo: 'NOAA SWPC Planetary K-index Forecast',
    defaultJournal: 'NOAA SWPC Kp Forecast',
    defaultDesc: 'Previsão de curto prazo do índice geomagnético Kp (NOAA SWPC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/products/3-day-forecast',
  });
}

export async function searchNasaOsd(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_osd',
    idPrefix: 'nasa_osd',
    sourceRepo: 'NASA Open Science Data Repository (OSDR)',
    defaultJournal: 'NASA OSDR',
    defaultDesc: 'Estudos de biologia espacial e microgravidade do repositório NASA OSDR.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://osdr.nasa.gov/',
  });
}

export async function searchIbgePesquisas(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ibge_pesquisas',
    idPrefix: 'ibge_pesquisas',
    sourceRepo: 'IBGE Pesquisas Oficiais (Brasil)',
    defaultJournal: 'IBGE Pesquisas',
    defaultDesc: 'Catálogo oficial de pesquisas estatísticas do IBGE.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://cidades.ibge.gov.br/',
  });
}

export async function searchIbgeNoticias(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ibge_noticias',
    idPrefix: 'ibge_noticias',
    sourceRepo: 'Agência IBGE de Notícias & Estudos',
    defaultJournal: 'Agência IBGE',
    defaultDesc: 'Estudos e divulgações oficiais de pesquisas do IBGE.',
    defaultLanguage: 'pt',
    defaultType: 'article',
    portalUrlBuilder: () => 'https://agenciadenoticias.ibge.gov.br/',
  });
}

export async function searchBdmepStations(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bdmep_stations',
    idPrefix: 'bdmep_stations',
    sourceRepo: 'INMET Estações Meteorológicas (Brasil)',
    defaultJournal: 'INMET / MAPA',
    defaultDesc: 'Rede de estações meteorológicas nacionais do INMET.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://mapas.inmet.gov.br/',
  });
}

export async function searchNoaaSwpcScales(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_swpc_scales',
    idPrefix: 'noaa_swpc_scales',
    sourceRepo: 'NOAA SWPC Space Weather Scales (R/S/G)',
    defaultJournal: 'NOAA SWPC Scales',
    defaultDesc: 'Escalas R/S/G de clima espacial monitoradas pela NOAA SWPC.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/noaa-scales-explanation',
  });
}

export async function searchNasaDonkiRbe(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_donki_rbe',
    idPrefix: 'nasa_donki_rbe',
    sourceRepo: 'NASA DONKI Radiation Belt Enhancements',
    defaultJournal: 'NASA DONKI RBE',
    defaultDesc: 'Eventos de ampliação dos cinturões de radiação (NASA DONKI).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://ccmc.gsfc.nasa.gov/DONKI/',
  });
}

export async function searchNasaDonkiMpc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nasa_donki_mpc',
    idPrefix: 'nasa_donki_mpc',
    sourceRepo: 'NASA DONKI Magnetopause Crossings',
    defaultJournal: 'NASA DONKI MPC',
    defaultDesc: 'Cruzamentos da magnetopausa registrados pelo NASA DONKI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://ccmc.gsfc.nasa.gov/DONKI/',
  });
}

export async function searchNoaaSwpcPredictedSc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_swpc_predicted_sc',
    idPrefix: 'noaa_swpc_predicted_sc',
    sourceRepo: 'NOAA SWPC Predicted Solar Cycle',
    defaultJournal: 'NOAA SWPC Predicted SC',
    defaultDesc: 'Projeções mensais de manchas solares e fluxo F10.7 cm (NOAA SWPC).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/products/solar-cycle-progression',
  });
}

export async function searchEnsemblCompara(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ensembl_compara',
    idPrefix: 'ensembl_compara',
    sourceRepo: 'Ensembl Compara Species Trees',
    defaultJournal: 'Ensembl Compara',
    defaultDesc: 'Árvores filogenéticas e alinhamentos de genomas do Ensembl (EMBL-EBI).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.ensembl.org/info/genome/compara/index.html',
  });
}

export async function searchWbLending(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/wb_lending',
    idPrefix: 'wb_lending',
    sourceRepo: 'World Bank Lending Types',
    defaultJournal: 'World Bank',
    defaultDesc: 'Classificações oficiais de financiamento do Banco Mundial.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://data.worldbank.org/',
  });
}

export async function searchOpenMeteoGeo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/open_meteo_geo',
    idPrefix: 'open_meteo_geo',
    sourceRepo: 'Open-Meteo Scientific Geocoding',
    defaultJournal: 'Open-Meteo',
    defaultDesc: 'Geocodificação científica com coordenadas, altitude e fuso horário.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://open-meteo.com/',
  });
}

export async function searchGbifInstallations(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/gbif_installations',
    idPrefix: 'gbif_installations',
    sourceRepo: 'GBIF Hosting Installations',
    defaultJournal: 'GBIF Installations',
    defaultDesc: 'Instalações hospedeiras de dados de biodiversidade registradas no GBIF.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.gbif.org/installation/search',
  });
}

export async function searchIbgeMetadados(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ibge_metadados',
    idPrefix: 'ibge_metadados',
    sourceRepo: 'IBGE Agregados & Séries Estatísticas',
    defaultJournal: 'IBGE Agregados',
    defaultDesc: 'Catálogo oficial de agregados e séries estatísticas do IBGE (SIDRA).',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://sidra.ibge.gov.br/',
  });
}

export async function searchIbgePaises(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ibge_paises',
    idPrefix: 'ibge_paises',
    sourceRepo: 'IBGE Países & Indicadores',
    defaultJournal: 'IBGE Países',
    defaultDesc: 'Perfis geográficos, idiomas e áreas territoriais dos países segundo o IBGE.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://paises.ibge.gov.br/',
  });
}

export async function searchIbgeEstados(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ibge_estados',
    idPrefix: 'ibge_estados',
    sourceRepo: 'IBGE Estados do Brasil',
    defaultJournal: 'IBGE Localidades',
    defaultDesc: 'Unidades Federativas brasileiras e divisão regional oficial do IBGE.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://cidades.ibge.gov.br/',
  });
}

export async function searchCamaraProposicoes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/camara_proposicoes',
    idPrefix: 'camara_proposicoes',
    sourceRepo: 'Câmara dos Deputados — Proposições',
    defaultJournal: 'Câmara dos Deputados',
    defaultDesc: 'Projetos de lei e proposições legislativas da Câmara dos Deputados.',
    defaultLanguage: 'pt',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://www.camara.leg.br/busca-portal/proposicoes/pesquisa-simplificada',
  });
}

export async function searchCamaraEventos(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/camara_eventos',
    idPrefix: 'camara_eventos',
    sourceRepo: 'Câmara dos Deputados — Eventos & Audiências',
    defaultJournal: 'Câmara dos Deputados',
    defaultDesc: 'Audiências públicas e reuniões deliberativas recentes da Câmara dos Deputados.',
    defaultLanguage: 'pt',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://www.camara.leg.br/evento-legislativo/',
  });
}

export async function searchBcbSgsSelic(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bcb_sgs_selic',
    idPrefix: 'bcb_sgs_selic',
    sourceRepo: 'Banco Central (SGS) — Taxa Selic Diária',
    defaultJournal: 'Banco Central SGS 11',
    defaultDesc: 'Série histórica recente da Taxa Selic diária oficial (SGS 11).',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www3.bcb.gov.br/sgspub/consultarvalores/consultarValoresSeries.do?method=consultarValores&series=11',
  });
}

export async function searchBcbSgsIpca(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bcb_sgs_ipca',
    idPrefix: 'bcb_sgs_ipca',
    sourceRepo: 'Banco Central (SGS) — Inflação IPCA Mensal',
    defaultJournal: 'Banco Central SGS 433',
    defaultDesc: 'Série histórica recente da inflação oficial IPCA mensal (SGS 433).',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www3.bcb.gov.br/sgspub/consultarvalores/consultarValoresSeries.do?method=consultarValores&series=433',
  });
}

export async function searchBcbSgsPib(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bcb_sgs_pib',
    idPrefix: 'bcb_sgs_pib',
    sourceRepo: 'Banco Central (SGS) — PIB Mensal Estimado',
    defaultJournal: 'Banco Central SGS 4380',
    defaultDesc: 'Série histórica recente da estimativa do PIB mensal (SGS 4380).',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www3.bcb.gov.br/sgspub/consultarvalores/consultarValoresSeries.do?method=consultarValores&series=4380',
  });
}

export async function searchBcbSgsCambio(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bcb_sgs_cambio',
    idPrefix: 'bcb_sgs_cambio',
    sourceRepo: 'Banco Central (SGS) — Câmbio USD/BRL (PTAX)',
    defaultJournal: 'Banco Central SGS 1',
    defaultDesc: 'Série histórica recente da taxa de câmbio USD/BRL (SGS 1).',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www3.bcb.gov.br/sgspub/consultarvalores/consultarValoresSeries.do?method=consultarValores&series=1',
  });
}

export async function searchFiocruzDengue(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fiocruz_dengue',
    idPrefix: 'fiocruz_dengue',
    sourceRepo: 'Fiocruz InfoDengue — Alertas Epidemiológicos',
    defaultJournal: 'Fiocruz InfoDengue',
    defaultDesc: 'Monitoramento semanal de alertas de dengue em capitais brasileiras.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://info.dengue.mat.br/',
  });
}

export async function searchEbiOlsOntologies(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ebi_ols_ontologies',
    idPrefix: 'ebi_ols_ontologies',
    sourceRepo: 'EMBL-EBI OLS4 Ontologies Directory',
    defaultJournal: 'EMBL-EBI OLS4',
    defaultDesc: 'Diretório de ontologias biomédicas e científicas do EMBL-EBI.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.ebi.ac.uk/ols4/ontologies',
  });
}

export async function searchUsgsM45Week(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usgs_m45_week',
    idPrefix: 'usgs_m45_week',
    sourceRepo: 'USGS Earthquakes M4.5+ (Últimos 7 dias)',
    defaultJournal: 'USGS Earthquakes',
    defaultDesc: 'Eventos sísmicos globais M4.5+ registrados pelo USGS nos últimos 7 dias.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://earthquake.usgs.gov/earthquakes/map/',
  });
}

export async function searchUsgsSignificantMonth(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usgs_significant_month',
    idPrefix: 'usgs_significant_month',
    sourceRepo: 'USGS Significant Earthquakes (30 Dias)',
    defaultJournal: 'USGS Earthquakes',
    defaultDesc: 'Terremotos significativos registrados pelo USGS nos últimos 30 dias.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://earthquake.usgs.gov/earthquakes/map/',
  });
}

export async function searchUsgsAllDay(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usgs_all_day',
    idPrefix: 'usgs_all_day',
    sourceRepo: 'USGS Earthquakes All Magnitudes (24h)',
    defaultJournal: 'USGS Earthquakes',
    defaultDesc: 'Eventos sísmicos globais de todas as magnitudes nas últimas 24h.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://earthquake.usgs.gov/earthquakes/map/',
  });
}

export async function searchNoaaSwpcSolarProb(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/noaa_swpc_solar_prob',
    idPrefix: 'noaa_swpc_solar_prob',
    sourceRepo: 'NOAA SWPC Solar Flare Probabilities',
    defaultJournal: 'NOAA SWPC',
    defaultDesc: 'Probabilidades diárias de explosões solares e prótons energéticos.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.swpc.noaa.gov/',
  });
}

export async function searchInmetEstacoesM(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/inmet_estacoes_m',
    idPrefix: 'inmet_estacoes_m',
    sourceRepo: 'INMET Estações Convencionais (Brasil)',
    defaultJournal: 'INMET',
    defaultDesc: 'Estações meteorológicas convencionais operadas pelo INMET no Brasil.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://mapas.inmet.gov.br/',
  });
}

export async function searchClinicaltrialsFields(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/clinicaltrials_fields',
    idPrefix: 'clinicaltrials_fields',
    sourceRepo: 'ClinicalTrials.gov Schema & Fields',
    defaultJournal: 'ClinicalTrials.gov',
    defaultDesc: 'Dicionário de metadados e campos estruturados da API ClinicalTrials.gov v2.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://clinicaltrials.gov/data-api/about-api/study-data-structure',
  });
}

export async function searchIbgeMesorregioes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ibge_mesorregioes',
    idPrefix: 'ibge_mesorregioes',
    sourceRepo: 'IBGE Mesorregiões do Brasil',
    defaultJournal: 'IBGE Localidades',
    defaultDesc: 'Divisão oficial das 137 mesorregiões geográficas brasileiras.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://cidades.ibge.gov.br/',
  });
}

export async function searchIbgeMunicipios(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ibge_municipios',
    idPrefix: 'ibge_municipios',
    sourceRepo: 'IBGE Municípios do Brasil (5.571)',
    defaultJournal: 'IBGE Localidades',
    defaultDesc: 'Base territorial completa dos 5.571 municípios brasileiros.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://cidades.ibge.gov.br/',
  });
}

export async function searchCamaraOrgaos(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/camara_orgaos',
    idPrefix: 'camara_orgaos',
    sourceRepo: 'Câmara dos Deputados — Comissões & Órgãos',
    defaultJournal: 'Câmara dos Deputados',
    defaultDesc: 'Comissões e órgãos legislativos oficiais da Câmara dos Deputados.',
    defaultLanguage: 'pt',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://www.camara.leg.br/comissoes',
  });
}

export async function searchCamaraFrentes(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/camara_frentes',
    idPrefix: 'camara_frentes',
    sourceRepo: 'Câmara dos Deputados — Frentes Parlamentares',
    defaultJournal: 'Câmara dos Deputados',
    defaultDesc: 'Frentes parlamentares registradas na Câmara dos Deputados.',
    defaultLanguage: 'pt',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://www.camara.leg.br/internet/deputado/frentes.asp',
  });
}

export async function searchBcbSgsCdi(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bcb_sgs_cdi',
    idPrefix: 'bcb_sgs_cdi',
    sourceRepo: 'Banco Central (SGS) — Taxa CDI Diária',
    defaultJournal: 'Banco Central SGS 12',
    defaultDesc: 'Série histórica recente da taxa CDI diária oficial (SGS 12).',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www3.bcb.gov.br/sgspub/consultarvalores/consultarValoresSeries.do?method=consultarValores&series=12',
  });
}

export async function searchBcbSgsIgpm(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bcb_sgs_igpm',
    idPrefix: 'bcb_sgs_igpm',
    sourceRepo: 'Banco Central (SGS) — Índice IGP-M Mensal',
    defaultJournal: 'Banco Central SGS 189',
    defaultDesc: 'Série histórica recente do índice IGP-M mensal (SGS 189).',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www3.bcb.gov.br/sgspub/consultarvalores/consultarValoresSeries.do?method=consultarValores&series=189',
  });
}

export async function searchFiocruzChikungunya(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fiocruz_chikungunya',
    idPrefix: 'fiocruz_chikungunya',
    sourceRepo: 'Fiocruz InfoDengue — Alertas Chikungunya',
    defaultJournal: 'Fiocruz InfoDengue',
    defaultDesc: 'Monitoramento semanal de alertas de chikungunya em capitais brasileiras.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://info.dengue.mat.br/',
  });
}

export async function searchDicionarioAberto(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dicionario_aberto',
    idPrefix: 'dicionario_aberto',
    sourceRepo: 'Dicionário Aberto (Português)',
    defaultJournal: 'Dicionário Aberto',
    defaultDesc: 'Definições, classes gramaticais e etimologia de palavras em língua portuguesa.',
    defaultLanguage: 'pt',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://dicionario-aberto.net/',
  });
}

export async function searchDicionarioAbertoPrefix(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dicionario_aberto_prefix',
    idPrefix: 'dicionario_aberto_prefix',
    sourceRepo: 'Dicionário Aberto (PT) — Prefixo',
    defaultJournal: 'Dicionário Aberto',
    defaultDesc: 'Busca de palavras em português por prefixo no Dicionário Aberto.',
    defaultLanguage: 'pt',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://dicionario-aberto.net/',
  });
}

export async function searchDicionarioAbertoInfix(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dicionario_aberto_infix',
    idPrefix: 'dicionario_aberto_infix',
    sourceRepo: 'Dicionário Aberto (PT) — Termo Interno',
    defaultJournal: 'Dicionário Aberto',
    defaultDesc: 'Busca de palavras em português contendo o trecho informado.',
    defaultLanguage: 'pt',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://dicionario-aberto.net/',
  });
}

export async function searchDicionarioPtFree(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dicionario_pt_free',
    idPrefix: 'dicionario_pt_free',
    sourceRepo: 'Free Dictionary API (Português)',
    defaultJournal: 'Free Dictionary API',
    defaultDesc: 'Pronúncia fonética (IPA BR/PT), sinônimos e exemplos em português.',
    defaultLanguage: 'pt',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://dicionario-aberto.net/',
  });
}

export async function searchMedlineplusCid10(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/medlineplus_cid10',
    idPrefix: 'medlineplus_cid10',
    sourceRepo: 'MedlinePlus Connect (NLM) — CID-10',
    defaultJournal: 'MedlinePlus Connect',
    defaultDesc: 'Resumo clínico oficial da NLM para códigos CID-10 e doenças.',
    defaultLanguage: 'en',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://medlineplus.gov/',
  });
}

export async function searchMedlineplusCid10Es(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/medlineplus_cid10_es',
    idPrefix: 'medlineplus_cid10_es',
    sourceRepo: 'MedlinePlus Connect (ES) — CID-10',
    defaultJournal: 'MedlinePlus Connect ES',
    defaultDesc: 'Resumo clínico em espanhol da NLM para códigos CID-10 e doenças.',
    defaultLanguage: 'es',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://medlineplus.gov/spanish/',
  });
}

export async function searchMydiseaseInfo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/mydisease_info',
    idPrefix: 'mydisease_info',
    sourceRepo: 'MyDisease.info — Doenças & CID',
    defaultJournal: 'MyDisease.info',
    defaultDesc: 'Enciclopédia biomédica integrando MONDO, DOID e CID-10.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://mydisease.info/',
  });
}

export async function searchOpenTargetsDiseases(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/open_targets_diseases',
    idPrefix: 'open_targets_diseases',
    sourceRepo: 'Open Targets Platform — Doenças',
    defaultJournal: 'Open Targets',
    defaultDesc: 'Descrições clínicas e alvos terapêuticos de doenças (EMBL-EBI).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://platform.opentargets.org/',
  });
}

export async function searchOls4Doid(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ols4_doid',
    idPrefix: 'ols4_doid',
    sourceRepo: 'Human Disease Ontology (DOID)',
    defaultJournal: 'EMBL-EBI DOID',
    defaultDesc: 'Ontologia oficial de doenças humanas e definições etiológicas.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.ebi.ac.uk/ols4/ontologies/doid',
  });
}

export async function searchOls4Mondo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ols4_mondo',
    idPrefix: 'ols4_mondo',
    sourceRepo: 'Mondo Disease Ontology (MONDO)',
    defaultJournal: 'EMBL-EBI MONDO',
    defaultDesc: 'Ontologia harmonizada de doenças integrando CID, OMIM e Orphanet.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.ebi.ac.uk/ols4/ontologies/mondo',
  });
}

export async function searchOls4Ordo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ols4_ordo',
    idPrefix: 'ols4_ordo',
    sourceRepo: 'Orphanet Rare Disease Ontology (ORDO)',
    defaultJournal: 'EMBL-EBI ORDO',
    defaultDesc: 'Classificação ontológica oficial de doenças raras (Orphanet).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.ebi.ac.uk/ols4/ontologies/ordo',
  });
}

export async function searchOrphadataCid(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/orphadata_cid',
    idPrefix: 'orphadata_cid',
    sourceRepo: 'Orphadata — Doenças Raras & CID',
    defaultJournal: 'Orphadata',
    defaultDesc: 'Catálogo de doenças raras com referências cruzadas para CID-10 e CID-11.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.orpha.net/',
  });
}

export async function searchOpencitationsIndex(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/opencitations_index',
    idPrefix: 'opencitations_index',
    sourceRepo: 'OpenCitations Index v2',
    defaultJournal: 'OpenCitations Index v2',
    defaultDesc: 'Citações abertas e artigos citantes recuperados por DOI.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: () => 'https://opencitations.net/',
  });
}

export async function searchDicionarioAbertoSuffix(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/dicionario_aberto_suffix',
    idPrefix: 'dicionario_aberto_suffix',
    sourceRepo: 'Dicionário Aberto (PT) — Sufixo',
    defaultJournal: 'Dicionário Aberto',
    defaultDesc: 'Busca de palavras e termos científicos em português por sufixo.',
    defaultLanguage: 'pt',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://dicionario-aberto.net/',
  });
}

export async function searchFreedictEn(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/freedict_en',
    idPrefix: 'freedict_en',
    sourceRepo: 'Free Dictionary API (Inglês)',
    defaultJournal: 'Free Dictionary API',
    defaultDesc: 'Definições, pronúncia IPA e sinônimos de termos em inglês.',
    defaultLanguage: 'en',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://freedictionaryapi.com/',
  });
}

export async function searchFreedictEs(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/freedict_es',
    idPrefix: 'freedict_es',
    sourceRepo: 'Free Dictionary API (Espanhol)',
    defaultJournal: 'Free Dictionary API',
    defaultDesc: 'Definições, pronúncia IPA e sinônimos de termos em espanhol.',
    defaultLanguage: 'es',
    defaultType: 'report',
    portalUrlBuilder: () => 'https://freedictionaryapi.com/',
  });
}

export async function searchDatamuseLexicon(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/datamuse_lexicon',
    idPrefix: 'datamuse_lexicon',
    sourceRepo: 'Datamuse — Léxico & Termos Relacionados',
    defaultJournal: 'Datamuse',
    defaultDesc: 'Termos semanticamente relacionados para expansão de buscas.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.datamuse.com/api/',
  });
}

export async function searchMygeneInfo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/mygene_info',
    idPrefix: 'mygene_info',
    sourceRepo: 'MyGene.info — Genes',
    defaultJournal: 'MyGene.info',
    defaultDesc: 'Anotação integrada e resumos funcionais de genes (BioThings).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://mygene.info/',
  });
}

export async function searchOpenTargetsTargets(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/open_targets_targets',
    idPrefix: 'open_targets_targets',
    sourceRepo: 'Open Targets — Genes & Alvos',
    defaultJournal: 'Open Targets',
    defaultDesc: 'Genes e alvos biológicos no Open Targets Platform (EMBL-EBI).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://platform.opentargets.org/',
  });
}

export async function searchOpenTargetsDrugs(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/open_targets_drugs',
    idPrefix: 'open_targets_drugs',
    sourceRepo: 'Open Targets — Fármacos',
    defaultJournal: 'Open Targets',
    defaultDesc: 'Fármacos e moléculas terapêuticas no Open Targets Platform.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://platform.opentargets.org/',
  });
}

export async function searchOls4Ncit(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ols4_ncit',
    idPrefix: 'ols4_ncit',
    sourceRepo: 'NCI Thesaurus Ontology (NCIT)',
    defaultJournal: 'EMBL-EBI NCIT',
    defaultDesc: 'Vocabulário controlado de oncologia do NCI (EMBL-EBI OLS4).',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.ebi.ac.uk/ols4/ontologies/ncit',
  });
}

export async function searchOls4Hp(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ols4_hp',
    idPrefix: 'ols4_hp',
    sourceRepo: 'Human Phenotype Ontology (HPO)',
    defaultJournal: 'EMBL-EBI HPO',
    defaultDesc: 'Termos padronizados de fenótipos e sinais clínicos humanos.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.ebi.ac.uk/ols4/ontologies/hp',
  });
}

export async function searchOls4So(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ols4_so',
    idPrefix: 'ols4_so',
    sourceRepo: 'Sequence Ontology (SO)',
    defaultJournal: 'EMBL-EBI SO',
    defaultDesc: 'Ontologia de sequências genômicas e mutações biológicas.',
    defaultLanguage: 'en',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://www.ebi.ac.uk/ols4/ontologies/so',
  });
}

export async function searchDiseaseShCountries(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/disease_sh_countries',
    idPrefix: 'disease_sh_countries',
    sourceRepo: 'Disease.sh — COVID-19 por País',
    defaultJournal: 'Disease.sh',
    defaultDesc: 'Dados epidemiológicos globais de COVID-19 por país.',
    defaultLanguage: 'pt',
    defaultType: 'dataset',
    portalUrlBuilder: () => 'https://disease.sh/docs/',
  });
}

export async function searchBrasilApiIsbn(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/brasilapi_isbn',
    idPrefix: 'brasilapi_isbn',
    sourceRepo: 'BrasilAPI / CBL (ISBN)',
    defaultJournal: 'BrasilAPI / CBL',
    defaultDesc: 'Metadados oficiais de livros brasileiros por ISBN.',
    defaultLanguage: 'pt',
    defaultType: 'book',
    portalUrlBuilder: () => 'https://brasilapi.com.br/',
  });
}

export async function searchOpenLibraryIsbn(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openlibrary_isbn',
    idPrefix: 'openlibrary_isbn',
    sourceRepo: 'Open Library (ISBN)',
    defaultJournal: 'Open Library',
    defaultDesc: 'Consulta direta de livros por ISBN-10 ou ISBN-13.',
    defaultLanguage: 'en',
    defaultType: 'book',
    portalUrlBuilder: () => 'https://openlibrary.org/',
  });
}

export async function searchCrossrefIsbn(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/crossref_isbn',
    idPrefix: 'crossref_isbn',
    sourceRepo: 'Crossref Works (ISBN)',
    defaultJournal: 'Crossref',
    defaultDesc: 'Livros e capítulos acadêmicos registrados na Crossref por ISBN.',
    defaultLanguage: 'en',
    defaultType: 'book',
    portalUrlBuilder: () => 'https://search.crossref.org/',
  });
}

export async function searchHathiTrustIsbn(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hathitrust_isbn',
    idPrefix: 'hathitrust_isbn',
    sourceRepo: 'HathiTrust (ISBN)',
    defaultJournal: 'HathiTrust Digital Library',
    defaultDesc: 'Registros bibliográficos digitalizados no HathiTrust por ISBN.',
    defaultLanguage: 'en',
    defaultType: 'book',
    portalUrlBuilder: () => 'https://catalog.hathitrust.org/',
  });
}

export async function searchInventaireIsbn(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/inventaire_isbn',
    idPrefix: 'inventaire_isbn',
    sourceRepo: 'Inventaire (ISBN)',
    defaultJournal: 'Inventaire',
    defaultDesc: 'Grafo aberto de livros e edições indexados por ISBN.',
    defaultLanguage: 'en',
    defaultType: 'book',
    portalUrlBuilder: () => 'https://inventaire.io/',
  });
}

export async function searchOpenBdIsbn(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openbd_isbn',
    idPrefix: 'openbd_isbn',
    sourceRepo: 'OpenBD ONIX (ISBN)',
    defaultJournal: 'OpenBD',
    defaultDesc: 'Metadados editoriais ONIX para livros por ISBN.',
    defaultLanguage: 'ja',
    defaultType: 'book',
    portalUrlBuilder: () => 'https://openbd.jp/',
  });
}

export async function searchLocBooksIsbn(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/loc_books_isbn',
    idPrefix: 'loc_books_isbn',
    sourceRepo: 'Library of Congress (ISBN)',
    defaultJournal: 'Library of Congress',
    defaultDesc: 'Registros catalográficos de livros da Biblioteca do Congresso por ISBN.',
    defaultLanguage: 'en',
    defaultType: 'book',
    portalUrlBuilder: () => 'https://www.loc.gov/books/',
  });
}

export async function searchCrossrefIssn(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/crossref_issn',
    idPrefix: 'crossref_issn',
    sourceRepo: 'Crossref Journals (ISSN)',
    defaultJournal: 'Crossref Journals',
    defaultDesc: 'Ficha oficial de periódicos científicos por ISSN.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: () => 'https://search.crossref.org/',
  });
}

export async function searchCrossrefIssnWorks(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/crossref_issn_works',
    idPrefix: 'crossref_issn_works',
    sourceRepo: 'Crossref Works (ISSN)',
    defaultJournal: 'Crossref',
    defaultDesc: 'Artigos científicos de um periódico identificado por ISSN.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: () => 'https://search.crossref.org/',
  });
}

export async function searchDoajIssn(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/doaj_issn',
    idPrefix: 'doaj_issn',
    sourceRepo: 'DOAJ Periódicos (ISSN)',
    defaultJournal: 'DOAJ',
    defaultDesc: 'Periódicos de acesso aberto localizados por ISSN.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: () => 'https://doaj.org/',
  });
}

export async function searchDoajArticlesIssn(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/doaj_articles_issn',
    idPrefix: 'doaj_articles_issn',
    sourceRepo: 'DOAJ Artigos (ISSN)',
    defaultJournal: 'DOAJ',
    defaultDesc: 'Artigos de acesso aberto de um periódico por ISSN.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: () => 'https://doaj.org/',
  });
}

export async function searchHathiTrustIssn(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hathitrust_issn',
    idPrefix: 'hathitrust_issn',
    sourceRepo: 'HathiTrust (ISSN)',
    defaultJournal: 'HathiTrust Digital Library',
    defaultDesc: 'Periódicos e volumes seriados digitalizados por ISSN.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: () => 'https://catalog.hathitrust.org/',
  });
}

export async function searchNlmCatalogIssn(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/nlm_catalog_issn',
    idPrefix: 'nlm_catalog_issn',
    sourceRepo: 'NLM Catalog NCBI (ISSN)',
    defaultJournal: 'NLM Catalog',
    defaultDesc: 'Periódicos biomédicos da National Library of Medicine por ISSN.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: () => 'https://www.ncbi.nlm.nih.gov/nlmcatalog/',
  });
}

export async function searchEuropePmcIssn(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/europepmc_issn',
    idPrefix: 'europepmc_issn',
    sourceRepo: 'Europe PMC (ISSN)',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Artigos biomédicos de um periódico específico por ISSN.',
    defaultLanguage: 'en',
    defaultType: 'article',
    portalUrlBuilder: () => 'https://europepmc.org/',
  });
}

// =========================================================================
// WAVE 77: +14 scholarly/preprint/thesis/citation search functions
// =========================================================================
export async function searchOpenAireGraphV2(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openaire_graph_v2',
    idPrefix: 'openaire_graph_v2',
    sourceRepo: 'OpenAIRE Graph v2',
    defaultJournal: 'OpenAIRE Graph v2',
    defaultDesc: 'Produto científico indexado no grafo aberto OpenAIRE Graph v2.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://explore.openaire.eu/search/find?keyword=${encodeURIComponent(q)}`,
  });
}

export async function searchJossPapers(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/joss_papers',
    idPrefix: 'joss_papers',
    sourceRepo: 'JOSS (Software Científico)',
    defaultJournal: 'Journal of Open Source Software',
    defaultDesc: 'Artigo revisado por pares de software de código aberto para pesquisa.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://joss.theoj.org/papers/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchSciPostPubs(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/scipost_pubs',
    idPrefix: 'scipost_pubs',
    sourceRepo: 'SciPost (Diamond OA)',
    defaultJournal: 'SciPost Publications',
    defaultDesc: 'Publicação científica Diamond Open Access no SciPost.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://scipost.org/journals/?search=${encodeURIComponent(q)}`,
  });
}

export async function searchHalTheses(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_theses',
    idPrefix: 'hal_theses',
    sourceRepo: 'HAL — Teses',
    defaultJournal: 'HAL Science Ouverte — Teses',
    defaultDesc: 'Tese de doutorado de acesso aberto no HAL Science Ouverte.',
    defaultLanguage: 'en-US',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://hal.science/search/index?q=${encodeURIComponent(q)}`,
  });
}

export async function searchHalComm(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_comm',
    idPrefix: 'hal_comm',
    sourceRepo: 'HAL — Conferências',
    defaultJournal: 'HAL Science Ouverte — Conferências',
    defaultDesc: 'Artigo de conferência indexado no HAL Science Ouverte.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index?q=${encodeURIComponent(q)}`,
  });
}

export async function searchHalReport(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_report',
    idPrefix: 'hal_report',
    sourceRepo: 'HAL — Relatórios Técnicos',
    defaultJournal: 'HAL Science Ouverte — Relatórios',
    defaultDesc: 'Relatório técnico e científico registrado no HAL Science Ouverte.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index?q=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcPreprints(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_preprints',
    idPrefix: 'epmc_preprints',
    sourceRepo: 'Europe PMC — Preprints',
    defaultJournal: 'Europe PMC Preprints',
    defaultDesc: 'Preprint biomédico e de ciências da vida (bioRxiv / medRxiv).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND SRC:PPR`)}`,
  });
}

export async function searchEpmcReviews(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_reviews',
    idPrefix: 'epmc_reviews',
    sourceRepo: 'Europe PMC — Revisões',
    defaultJournal: 'Europe PMC Reviews',
    defaultDesc: 'Artigo de revisão científica indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'revisao',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND PUB_TYPE:"Review"`)}`,
  });
}

export async function searchEpmcClinical(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_clinical',
    idPrefix: 'epmc_clinical',
    sourceRepo: 'Europe PMC — Ensaios Clínicos',
    defaultJournal: 'Europe PMC Clinical Trials',
    defaultDesc: 'Publicação de ensaio clínico indexada no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND PUB_TYPE:"Clinical Trial"`)}`,
  });
}

export async function searchOpenCitationsRefs(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/opencitations_refs',
    idPrefix: 'opencitations_refs',
    sourceRepo: 'OpenCitations v2 — Referências',
    defaultJournal: 'OpenCitations Index v2',
    defaultDesc: 'Referências citadas por um artigo científico a partir do seu DOI.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: () => 'https://opencitations.net/',
  });
}

export async function searchOpenCitationsMeta(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/opencitations_meta',
    idPrefix: 'opencitations_meta',
    sourceRepo: 'OpenCitations Meta v1',
    defaultJournal: 'OpenCitations Meta v1',
    defaultDesc: 'Metadados bibliográficos abertos recuperados via OpenCitations Meta.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: () => 'https://opencitations.net/',
  });
}

export async function searchOrcidPublic(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/orcid_public',
    idPrefix: 'orcid_public',
    sourceRepo: 'ORCID — Pesquisadores',
    defaultJournal: 'ORCID Public Registry',
    defaultDesc: 'Perfil público de pesquisador(a) e afiliações no registro ORCID.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://orcid.org/orcid-search/search?searchQuery=${encodeURIComponent(q)}`,
  });
}

export async function searchDataciteDissertations(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/datacite_dissertations',
    idPrefix: 'datacite_dissertations',
    sourceRepo: 'DataCite — Teses & Dissertações',
    defaultJournal: 'DataCite Commons',
    defaultDesc: 'Tese ou dissertação registrada com DOI no DataCite Commons.',
    defaultLanguage: 'en-US',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://commons.datacite.org/doi.org?query=${encodeURIComponent(q)}`,
  });
}

export async function searchDataciteConference(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/datacite_conference',
    idPrefix: 'datacite_conference',
    sourceRepo: 'DataCite — Conferências',
    defaultJournal: 'DataCite Commons',
    defaultDesc: 'Artigo de conferência registrado com DOI no DataCite Commons.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://commons.datacite.org/doi.org?query=${encodeURIComponent(q)}`,
  });
}

// WAVE 78: +13 free, keyless scholarly search APIs
export async function searchZenodoSoftware(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_software',
    idPrefix: 'zenodo_software',
    sourceRepo: 'Zenodo — Software',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Software científico aberto registrado no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}&type=software`,
  });
}

export async function searchZenodoPresentations(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_presentations',
    idPrefix: 'zenodo_presentations',
    sourceRepo: 'Zenodo — Apresentações',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Apresentação científica aberta publicada no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}&type=presentation`,
  });
}

export async function searchZenodoPosters(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_posters',
    idPrefix: 'zenodo_posters',
    sourceRepo: 'Zenodo — Pôsteres',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Pôster científico aberto publicado no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}&type=poster`,
  });
}

export async function searchZenodoDatasets(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_datasets',
    idPrefix: 'zenodo_datasets',
    sourceRepo: 'Zenodo — Datasets',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Dataset científico aberto publicado no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}&type=dataset`,
  });
}

export async function searchHalHdr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_hdr',
    idPrefix: 'hal_hdr',
    sourceRepo: 'HAL — Teses HDR',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Tese de habilitação (HDR) no arquivo aberto HAL.',
    defaultLanguage: 'en-US',
    defaultType: 'tese',
    portalUrlBuilder: (q) => `https://hal.science/search/index?q=${encodeURIComponent(q)}`,
  });
}

export async function searchHalBook(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_book',
    idPrefix: 'hal_book',
    sourceRepo: 'HAL — Livros Acadêmicos',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Livro acadêmico no arquivo aberto HAL.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index?q=${encodeURIComponent(q)}`,
  });
}

export async function searchHalChapter(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_chapter',
    idPrefix: 'hal_chapter',
    sourceRepo: 'HAL — Capítulos de Livros',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Capítulo de livro acadêmico no arquivo aberto HAL.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index?q=${encodeURIComponent(q)}`,
  });
}

export async function searchHalPreprint(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_preprint',
    idPrefix: 'hal_preprint',
    sourceRepo: 'HAL — Preprints',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Preprint científico no arquivo aberto HAL.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index?q=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcMeta(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_meta',
    idPrefix: 'epmc_meta',
    sourceRepo: 'Europe PMC — Meta-Análises',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Meta-análise indexada no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'revisao',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcSystematic(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_systematic',
    idPrefix: 'epmc_systematic',
    sourceRepo: 'Europe PMC — Revisões Sistemáticas',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Revisão sistemática indexada no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'revisao',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcCases(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_cases',
    idPrefix: 'epmc_cases',
    sourceRepo: 'Europe PMC — Relatos de Caso',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Relato de caso clínico indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcHasPdf(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_haspdf',
    idPrefix: 'epmc_haspdf',
    sourceRepo: 'Europe PMC — Open Access PDF',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Artigo de acesso aberto com PDF disponível no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcOpenAccess(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_openaccess',
    idPrefix: 'epmc_openaccess',
    sourceRepo: 'Europe PMC — Open Access',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Artigo em acesso aberto irrestrito no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

// WAVE 79: +23 free, keyless scholarly search APIs
export async function searchCordisProjects(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cordis_projects',
    idPrefix: 'cordis_projects',
    sourceRepo: 'CORDIS / UE — Projetos',
    defaultJournal: 'CORDIS — European Commission',
    defaultDesc: 'Projeto científico financiado pela União Europeia no CORDIS.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://cordis.europa.eu/search/en?q=${encodeURIComponent(q)}`,
  });
}

export async function searchCordisResults(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cordis_results',
    idPrefix: 'cordis_results',
    sourceRepo: 'CORDIS / UE — Resultados',
    defaultJournal: 'CORDIS — European Commission',
    defaultDesc: 'Resultado científico público de projeto da União Europeia no CORDIS.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://cordis.europa.eu/search/en?q=${encodeURIComponent(q)}`,
  });
}

export async function searchLocSubjects(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/loc_subjects',
    idPrefix: 'loc_subjects',
    sourceRepo: 'Library of Congress — LCSH',
    defaultJournal: 'Library of Congress Subject Headings',
    defaultDesc: 'Cabeçalho de assunto controlado da Library of Congress.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://id.loc.gov/search/?q=${encodeURIComponent(q)}`,
  });
}

export async function searchLocNames(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/loc_names',
    idPrefix: 'loc_names',
    sourceRepo: 'Library of Congress — LCNAF',
    defaultJournal: 'Library of Congress Name Authority File',
    defaultDesc: 'Registro de autoridade de nome da Library of Congress.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://id.loc.gov/search/?q=${encodeURIComponent(q)}`,
  });
}

export async function searchViafAuthorities(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/viaf_authorities',
    idPrefix: 'viaf_authorities',
    sourceRepo: 'VIAF / OCLC',
    defaultJournal: 'Virtual International Authority File',
    defaultDesc: 'Registro internacional de autoridade no VIAF.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://viaf.org/viaf/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenaireDatasets(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openaire_datasets',
    idPrefix: 'openaire_datasets',
    sourceRepo: 'OpenAIRE — Datasets',
    defaultJournal: 'OpenAIRE Graph v2',
    defaultDesc: 'Conjunto de dados científicos abertos no OpenAIRE Graph v2.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://explore.openaire.eu/search/find?keyword=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenaireSoftware(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openaire_software',
    idPrefix: 'openaire_software',
    sourceRepo: 'OpenAIRE — Software',
    defaultJournal: 'OpenAIRE Graph v2',
    defaultDesc: 'Software científico aberto no OpenAIRE Graph v2.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://explore.openaire.eu/search/find?keyword=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenaireOther(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openaire_other',
    idPrefix: 'openaire_other',
    sourceRepo: 'OpenAIRE — Outros Produtos',
    defaultJournal: 'OpenAIRE Graph v2',
    defaultDesc: 'Produto de pesquisa aberto no OpenAIRE Graph v2.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://explore.openaire.eu/search/find?keyword=${encodeURIComponent(q)}`,
  });
}

export async function searchHalSoftware(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_software',
    idPrefix: 'hal_software',
    sourceRepo: 'HAL — Software',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Software científico aberto depositado no HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index/?q=${encodeURIComponent(q)}&docType_s=SOFTWARE`,
  });
}

export async function searchHalPoster(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_poster',
    idPrefix: 'hal_poster',
    sourceRepo: 'HAL — Pôsteres',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Pôster científico depositado no repositório HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index/?q=${encodeURIComponent(q)}&docType_s=POSTER`,
  });
}

export async function searchHalLecture(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_lecture',
    idPrefix: 'hal_lecture',
    sourceRepo: 'HAL — Aulas & Cursos',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Material de aula ou curso acadêmico depositado no HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index/?q=${encodeURIComponent(q)}&docType_s=LECTURE`,
  });
}

export async function searchHalMem(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_mem',
    idPrefix: 'hal_mem',
    sourceRepo: 'HAL — Dissertações & Memórias',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Dissertação ou memória acadêmica depositada no HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index/?q=${encodeURIComponent(q)}&docType_s=MEM`,
  });
}

export async function searchHalPatent(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_patent',
    idPrefix: 'hal_patent',
    sourceRepo: 'HAL — Patentes',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Patente científica registrada no repositório HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index/?q=${encodeURIComponent(q)}&docType_s=PATENT`,
  });
}

export async function searchZenodoImages(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_images',
    idPrefix: 'zenodo_images',
    sourceRepo: 'Zenodo — Figuras & Imagens',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Figura ou imagem científica com DOI registrada no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}&type=image`,
  });
}

export async function searchZenodoVideos(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_videos',
    idPrefix: 'zenodo_videos',
    sourceRepo: 'Zenodo — Vídeos & Palestras',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Vídeo ou palestra científica registrada no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}&type=video`,
  });
}

export async function searchZenodoLessons(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_lessons',
    idPrefix: 'zenodo_lessons',
    sourceRepo: 'Zenodo — Materiais Didáticos',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Lição ou material didático aberto registrado no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}&type=lesson`,
  });
}

export async function searchZenodoWorkflow(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_workflow',
    idPrefix: 'zenodo_workflow',
    sourceRepo: 'Zenodo — Workflows',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Fluxo de trabalho científico reprodutível registrado no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}&type=workflow`,
  });
}

export async function searchEpmcRct(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_rct',
    idPrefix: 'epmc_rct',
    sourceRepo: 'Europe PMC — Ensaios Randomizados',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Ensaio controlado randomizado (RCT) indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcGuideline(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_guideline',
    idPrefix: 'epmc_guideline',
    sourceRepo: 'Europe PMC — Diretrizes Clínicas',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Diretriz de prática clínica indexada no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcComparative(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_comparative',
    idPrefix: 'epmc_comparative',
    sourceRepo: 'Europe PMC — Estudos Comparativos',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Estudo comparativo indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcMulticenter(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_multicenter',
    idPrefix: 'epmc_multicenter',
    sourceRepo: 'Europe PMC — Estudos Multicêntricos',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Estudo multicêntrico indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcObservational(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_observational',
    idPrefix: 'epmc_observational',
    sourceRepo: 'Europe PMC — Estudos Observacionais',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Estudo observacional indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcValidation(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_validation',
    idPrefix: 'epmc_validation',
    sourceRepo: 'Europe PMC — Estudos de Validação',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Estudo de validação científica indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

// WAVE 80: +24 free, keyless scholarly search APIs
export async function searchOpenaireOaPubs(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openaire_oa_pubs',
    idPrefix: 'openaire_oa_pubs',
    sourceRepo: 'OpenAIRE — Publicações OA',
    defaultJournal: 'OpenAIRE Graph v2',
    defaultDesc: 'Publicação científica em acesso aberto no OpenAIRE Graph v2.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://explore.openaire.eu/search/find?keyword=${encodeURIComponent(q)}`,
  });
}

export async function searchZenodoArticle(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_article',
    idPrefix: 'zenodo_article',
    sourceRepo: 'Zenodo — Artigos',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Artigo científico revisado por pares no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}&type=publication&subtype=article`,
  });
}

export async function searchZenodoPreprint(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_preprint',
    idPrefix: 'zenodo_preprint',
    sourceRepo: 'Zenodo — Preprints',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Preprint científico registrado no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}&type=publication&subtype=preprint`,
  });
}

export async function searchZenodoReport(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_report',
    idPrefix: 'zenodo_report',
    sourceRepo: 'Zenodo — Relatórios',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Relatório técnico científico registrado no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}&type=publication&subtype=report`,
  });
}

export async function searchZenodoConfpaper(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_confpaper',
    idPrefix: 'zenodo_confpaper',
    sourceRepo: 'Zenodo — Conferências',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Artigo de conferência científica registrado no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}&type=publication&subtype=conferencepaper`,
  });
}

export async function searchZenodoWorkingpaper(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_workingpaper',
    idPrefix: 'zenodo_workingpaper',
    sourceRepo: 'Zenodo — Working Papers',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Working paper científico registrado no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}&type=publication&subtype=workingpaper`,
  });
}

export async function searchHalArt(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_art',
    idPrefix: 'hal_art',
    sourceRepo: 'HAL — Artigos',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Artigo científico publicado em periódico no HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index/?q=${encodeURIComponent(q)}&docType_s=ART`,
  });
}

export async function searchHalProceedings(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_proceedings',
    idPrefix: 'hal_proceedings',
    sourceRepo: 'HAL — Anais',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Anais de conferência científica depositados no HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index/?q=${encodeURIComponent(q)}&docType_s=PROCEEDINGS`,
  });
}

export async function searchHalIssue(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_issue',
    idPrefix: 'hal_issue',
    sourceRepo: 'HAL — Números Especiais',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Número especial de periódico científico no HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index/?q=${encodeURIComponent(q)}&docType_s=ISSUE`,
  });
}

export async function searchHalBlog(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_blog',
    idPrefix: 'hal_blog',
    sourceRepo: 'HAL — Blogs Científicos',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Artigo de divulgação científica no repositório HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index/?q=${encodeURIComponent(q)}&docType_s=BLOG`,
  });
}

export async function searchHalImg(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_img',
    idPrefix: 'hal_img',
    sourceRepo: 'HAL — Imagens Científicas',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Imagem ou registro visual científico no HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index/?q=${encodeURIComponent(q)}&docType_s=IMG`,
  });
}

export async function searchHalMap(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_map',
    idPrefix: 'hal_map',
    sourceRepo: 'HAL — Mapas Cartográficos',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Mapa científico ou histórico depositado no HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index/?q=${encodeURIComponent(q)}&docType_s=MAP`,
  });
}

export async function searchHalVideo(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_video',
    idPrefix: 'hal_video',
    sourceRepo: 'HAL — Vídeos Científicos',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Vídeo científico ou palestra depositada no HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index/?q=${encodeURIComponent(q)}&docType_s=VIDEO`,
  });
}

export async function searchHalSon(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_son',
    idPrefix: 'hal_son',
    sourceRepo: 'HAL — Áudios Acadêmicos',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Registro em áudio de seminário ou conferência no HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index/?q=${encodeURIComponent(q)}&docType_s=SON`,
  });
}

export async function searchEpmcEditorial(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_editorial',
    idPrefix: 'epmc_editorial',
    sourceRepo: 'Europe PMC — Editoriais',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Editorial científico indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcLetter(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_letter',
    idPrefix: 'epmc_letter',
    sourceRepo: 'Europe PMC — Cartas',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Carta científica indexada no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcEvaluation(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_evaluation',
    idPrefix: 'epmc_evaluation',
    sourceRepo: 'Europe PMC — Estudos de Avaliação',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Estudo de avaliação científica indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcPragmatic(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_pragmatic',
    idPrefix: 'epmc_pragmatic',
    sourceRepo: 'Europe PMC — Ensaios Pragmáticos',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Ensaio clínico pragmático indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcPhase1(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_phase1',
    idPrefix: 'epmc_phase1',
    sourceRepo: 'Europe PMC — Fase I',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Ensaio clínico de fase I indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcPhase2(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_phase2',
    idPrefix: 'epmc_phase2',
    sourceRepo: 'Europe PMC — Fase II',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Ensaio clínico de fase II indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcPhase3(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_phase3',
    idPrefix: 'epmc_phase3',
    sourceRepo: 'Europe PMC — Fase III',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Ensaio clínico de fase III indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcHistorical(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_historical',
    idPrefix: 'epmc_historical',
    sourceRepo: 'Europe PMC — Artigos Históricos',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Artigo histórico da ciência e medicina no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcTechreport(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_techreport',
    idPrefix: 'epmc_techreport',
    sourceRepo: 'Europe PMC — Relatórios Técnicos',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Relatório técnico indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcConsensus(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_consensus',
    idPrefix: 'epmc_consensus',
    sourceRepo: 'Europe PMC — Consensos Clínicos',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Documento de conferência de consenso clínico no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

// WAVE 81: +31 free, keyless scholarly search APIs
export async function searchIdrefSudoc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/idref_sudoc',
    idPrefix: 'idref_sudoc',
    sourceRepo: 'IdRef / ABES — Autoridades Acadêmicas',
    defaultJournal: 'IdRef / ABES',
    defaultDesc: 'Registro de autoridade acadêmica do sistema universitário francês SUDOC/IdRef.',
    defaultLanguage: 'fr-FR',
    defaultType: 'outro',
    portalUrlBuilder: (q) => `https://www.idref.fr/autorites/autorites.html?q=${encodeURIComponent(q)}`,
  });
}

export async function searchDataGouvFr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/data_gouv_fr',
    idPrefix: 'data_gouv_fr',
    sourceRepo: 'data.gouv.fr — Datasets Públicos',
    defaultJournal: 'data.gouv.fr',
    defaultDesc: 'Dataset científico e público aberto no portal nacional da França.',
    defaultLanguage: 'fr-FR',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.data.gouv.fr/fr/datasets/?q=${encodeURIComponent(q)}`,
  });
}

export async function searchUkDataGov(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uk_data_gov',
    idPrefix: 'uk_data_gov',
    sourceRepo: 'data.gov.uk — Dados Abertos',
    defaultJournal: 'data.gov.uk',
    defaultDesc: 'Conjunto de dados públicos e de pesquisa do Reino Unido.',
    defaultLanguage: 'en-GB',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://www.data.gov.uk/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchCaOpenGov(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ca_open_gov',
    idPrefix: 'ca_open_gov',
    sourceRepo: 'Open Government Canada — Dados Científicos',
    defaultJournal: 'Government of Canada',
    defaultDesc: 'Conjunto de dados científicos e ambientais abertos do Canadá.',
    defaultLanguage: 'en-CA',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://search.open.canada.ca/opendata/?search_text=${encodeURIComponent(q)}`,
  });
}

export async function searchZenodoDatamanagementplan(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_datamanagementplan',
    idPrefix: 'zenodo_datamanagementplan',
    sourceRepo: 'Zenodo — Planos de Gestão de Dados',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Plano de gestão de dados científicos depositado no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchZenodoProposal(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_proposal',
    idPrefix: 'zenodo_proposal',
    sourceRepo: 'Zenodo — Propostas de Pesquisa',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Proposta de pesquisa científica publicada no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchZenodoSoftwaredoc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_softwaredoc',
    idPrefix: 'zenodo_softwaredoc',
    sourceRepo: 'Zenodo — Documentação de Software',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Documentação técnica de software científico depositada no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchZenodoTaxonomictreatment(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_taxonomictreatment',
    idPrefix: 'zenodo_taxonomictreatment',
    sourceRepo: 'Zenodo — Tratamentos Taxonômicos',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Tratamento taxonômico em biodiversidade indexado no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchZenodoBookSection(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_book_section',
    idPrefix: 'zenodo_book_section',
    sourceRepo: 'Zenodo — Capítulos de Livro',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Capítulo de livro acadêmico em acesso aberto no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'livro',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchZenodoDeliverable(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_deliverable',
    idPrefix: 'zenodo_deliverable',
    sourceRepo: 'Zenodo — Entregáveis de Projeto',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Entregável de projeto científico depositado no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchZenodoAnnotation(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_annotation',
    idPrefix: 'zenodo_annotation',
    sourceRepo: 'Zenodo — Coleções de Anotações',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Coleção de anotações científicas depositada no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchZenodoDiagram(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_diagram',
    idPrefix: 'zenodo_diagram',
    sourceRepo: 'Zenodo — Diagramas Científicos',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Diagrama científico em acesso aberto no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'outro',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchZenodoPhoto(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_photo',
    idPrefix: 'zenodo_photo',
    sourceRepo: 'Zenodo — Fotografias Científicas',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Fotografia científica depositada com DOI no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'outro',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchZenodoPlot(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_plot',
    idPrefix: 'zenodo_plot',
    sourceRepo: 'Zenodo — Gráficos & Plots',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Gráfico científico ou visualização de dados no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'outro',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchZenodoOther(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/zenodo_other',
    idPrefix: 'zenodo_other',
    sourceRepo: 'Zenodo — Outros Recursos Científicos',
    defaultJournal: 'Zenodo / CERN',
    defaultDesc: 'Recurso científico complementar depositado no Zenodo.',
    defaultLanguage: 'en-US',
    defaultType: 'outro',
    portalUrlBuilder: (q) => `https://zenodo.org/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchHalNotice(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_notice',
    idPrefix: 'hal_notice',
    sourceRepo: 'HAL Science Ouverte — Registros Bibliográficos',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Registro bibliográfico indexado no arquivo aberto HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index?q=${encodeURIComponent(q)}`,
  });
}

export async function searchHalOther(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_other',
    idPrefix: 'hal_other',
    sourceRepo: 'HAL Science Ouverte — Outras Publicações',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Publicação acadêmica arquivada no portal aberto HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'outro',
    portalUrlBuilder: (q) => `https://hal.science/search/index?q=${encodeURIComponent(q)}`,
  });
}

export async function searchHalTrad(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hal_trad',
    idPrefix: 'hal_trad',
    sourceRepo: 'HAL Science Ouverte — Traduções Acadêmicas',
    defaultJournal: 'HAL Science Ouverte',
    defaultDesc: 'Tradução acadêmica depositada no repositório aberto HAL.',
    defaultLanguage: 'fr-FR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://hal.science/search/index?q=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcComment(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_comment',
    idPrefix: 'epmc_comment',
    sourceRepo: 'Europe PMC — Comentários Científicos',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Comentário científico indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcErratum(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_erratum',
    idPrefix: 'epmc_erratum',
    sourceRepo: 'Europe PMC — Erratas Publicadas',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Errata ou correção oficial publicada no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcPhase4(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_phase4',
    idPrefix: 'epmc_phase4',
    sourceRepo: 'Europe PMC — Ensaios Clínicos Fase IV',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Ensaio clínico de fase IV indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcControlledTrial(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_controlled_trial',
    idPrefix: 'epmc_controlled_trial',
    sourceRepo: 'Europe PMC — Ensaios Clínicos Controlados',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Ensaio clínico controlado indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcBiography(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_biography',
    idPrefix: 'epmc_biography',
    sourceRepo: 'Europe PMC — Biografias Científicas',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Biografia científica indexada no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcRetracted(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_retracted',
    idPrefix: 'epmc_retracted',
    sourceRepo: 'Europe PMC — Publicações Retratadas',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Registro de publicação retratada para verificação no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcMetaOa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_meta_oa',
    idPrefix: 'epmc_meta_oa',
    sourceRepo: 'Europe PMC — Meta-Análises Open Access',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Meta-análise em acesso aberto no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcTwinStudy(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_twin_study',
    idPrefix: 'epmc_twin_study',
    sourceRepo: 'Europe PMC — Estudos com Gêmeos',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Estudo científico com gêmeos indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcEquivalenceTrial(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_equivalence_trial',
    idPrefix: 'epmc_equivalence_trial',
    sourceRepo: 'Europe PMC — Ensaios de Equivalência',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Ensaio clínico de equivalência indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcClinicalStudy(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_clinical_study',
    idPrefix: 'epmc_clinical_study',
    sourceRepo: 'Europe PMC — Estudos Clínicos',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Estudo clínico indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcDataset(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_dataset',
    idPrefix: 'epmc_dataset',
    sourceRepo: 'Europe PMC — Conjuntos de Dados',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Conjunto de dados científicos indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'dataset',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcSystematicOa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_systematic_oa',
    idPrefix: 'epmc_systematic_oa',
    sourceRepo: 'Europe PMC — Revisões Sistemáticas OA',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Revisão sistemática em acesso aberto no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcCaseOa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_case_oa',
    idPrefix: 'epmc_case_oa',
    sourceRepo: 'Europe PMC — Relatos de Caso Open Access',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Relato de caso clínico em acesso aberto no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchHfDatasets(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hf_datasets',
    idPrefix: 'hf_datasets',
    sourceRepo: 'Hugging Face — Datasets Científicos & IA',
    defaultJournal: 'Hugging Face Datasets',
    defaultDesc: 'Conjunto de dados aberto no Hugging Face Hub.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://huggingface.co/datasets?search=${encodeURIComponent(q)}`,
  });
}

export async function searchHfModels(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hf_models',
    idPrefix: 'hf_models',
    sourceRepo: 'Hugging Face — Modelos Científicos & Biomédicos',
    defaultJournal: 'Hugging Face Models',
    defaultDesc: 'Modelo de IA aberto no Hugging Face Hub.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://huggingface.co/models?search=${encodeURIComponent(q)}`,
  });
}

export async function searchHfSpaces(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hf_spaces',
    idPrefix: 'hf_spaces',
    sourceRepo: 'Hugging Face — Spaces & Demos Científicas',
    defaultJournal: 'Hugging Face Spaces',
    defaultDesc: 'Aplicação ou demo científica aberta no Hugging Face Spaces.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://huggingface.co/spaces?search=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenmlDatasets(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openml_datasets',
    idPrefix: 'openml_datasets',
    sourceRepo: 'OpenML — Datasets de Machine Learning',
    defaultJournal: 'OpenML',
    defaultDesc: 'Dataset de aprendizado de máquina catalogado no OpenML.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://www.openml.org/search?type=data&q=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenmlTasks(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openml_tasks',
    idPrefix: 'openml_tasks',
    sourceRepo: 'OpenML — Tarefas & Benchmarks ML',
    defaultJournal: 'OpenML',
    defaultDesc: 'Tarefa e benchmark de machine learning no OpenML.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://www.openml.org/search?type=task&q=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenmlFlows(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openml_flows',
    idPrefix: 'openml_flows',
    sourceRepo: 'OpenML — Algoritmos & Pipelines (Flows)',
    defaultJournal: 'OpenML',
    defaultDesc: 'Algoritmo ou pipeline de machine learning documentado no OpenML.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://www.openml.org/search?type=flow&q=${encodeURIComponent(q)}`,
  });
}

export async function searchGithubSciRepos(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/github_sci_repos',
    idPrefix: 'github_sci_repos',
    sourceRepo: 'GitHub — Repositórios de Computação Científica',
    defaultJournal: 'GitHub',
    defaultDesc: 'Repositório público de código científico no GitHub.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://github.com/search?type=repositories&q=${encodeURIComponent(q)}`,
  });
}

export async function searchCratesSci(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/crates_sci',
    idPrefix: 'crates_sci',
    sourceRepo: 'crates.io — Bibliotecas Científicas Rust',
    defaultJournal: 'crates.io',
    defaultDesc: 'Biblioteca open source em Rust para computação científica.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://crates.io/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenaireOaDatasets(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openaire_oa_datasets',
    idPrefix: 'openaire_oa_datasets',
    sourceRepo: 'OpenAIRE Graph v2 — Datasets Open Access',
    defaultJournal: 'OpenAIRE Graph v2',
    defaultDesc: 'Dataset em acesso aberto indexado no OpenAIRE Graph v2.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://explore.openaire.eu/search/find/datasets?fv0=${encodeURIComponent(q)}`,
  });
}

export async function searchOpenaireOaSoftware(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/openaire_oa_software',
    idPrefix: 'openaire_oa_software',
    sourceRepo: 'OpenAIRE Graph v2 — Software Open Access',
    defaultJournal: 'OpenAIRE Graph v2',
    defaultDesc: 'Software científico em acesso aberto no OpenAIRE Graph v2.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://explore.openaire.eu/search/find/software?fv0=${encodeURIComponent(q)}`,
  });
}

export async function searchPlosBiology(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/plos_biology',
    idPrefix: 'plos_biology',
    sourceRepo: 'PLOS Biology',
    defaultJournal: 'PLOS Biology',
    defaultDesc: 'Artigo em acesso aberto publicado na revista PLOS Biology.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://journals.plos.org/plosbiology/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchPlosMedicine(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/plos_medicine',
    idPrefix: 'plos_medicine',
    sourceRepo: 'PLOS Medicine',
    defaultJournal: 'PLOS Medicine',
    defaultDesc: 'Artigo médico em acesso aberto na revista PLOS Medicine.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://journals.plos.org/plosmedicine/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchPlosGenetics(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/plos_genetics',
    idPrefix: 'plos_genetics',
    sourceRepo: 'PLOS Genetics',
    defaultJournal: 'PLOS Genetics',
    defaultDesc: 'Artigo de genética em acesso aberto na revista PLOS Genetics.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://journals.plos.org/plosgenetics/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchPlosPathogens(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/plos_pathogens',
    idPrefix: 'plos_pathogens',
    sourceRepo: 'PLOS Pathogens',
    defaultJournal: 'PLOS Pathogens',
    defaultDesc: 'Estudo sobre patógenos em acesso aberto na PLOS Pathogens.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://journals.plos.org/plospathogens/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchPlosCompbiol(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/plos_compbiol',
    idPrefix: 'plos_compbiol',
    sourceRepo: 'PLOS Computational Biology',
    defaultJournal: 'PLOS Computational Biology',
    defaultDesc: 'Artigo de biologia computacional na PLOS Computational Biology.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://journals.plos.org/ploscompbiol/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchPlosNtd(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/plos_ntd',
    idPrefix: 'plos_ntd',
    sourceRepo: 'PLOS Neglected Tropical Diseases',
    defaultJournal: 'PLOS Neglected Tropical Diseases',
    defaultDesc: 'Pesquisa sobre doenças tropicais negligenciadas na PLOS NTD.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://journals.plos.org/plosntds/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchPlosOneOa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/plos_one_oa',
    idPrefix: 'plos_one_oa',
    sourceRepo: 'PLOS ONE (Acesso Aberto)',
    defaultJournal: 'PLOS ONE',
    defaultDesc: 'Artigo científico multidisciplinar em acesso aberto na PLOS ONE.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://journals.plos.org/plosone/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchPlosResearchArticles(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/plos_research_articles',
    idPrefix: 'plos_research_articles',
    sourceRepo: 'PLOS — Artigos de Pesquisa',
    defaultJournal: 'PLOS',
    defaultDesc: 'Artigo original de pesquisa nas revistas abertas da PLOS.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://journals.plos.org/plosone/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchPlosReviews(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/plos_reviews',
    idPrefix: 'plos_reviews',
    sourceRepo: 'PLOS — Artigos de Revisão',
    defaultJournal: 'PLOS',
    defaultDesc: 'Artigo de revisão publicado nas revistas abertas da PLOS.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://journals.plos.org/plosone/search?q=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcClinicalConf(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_clinical_conf',
    idPrefix: 'epmc_clinical_conf',
    sourceRepo: 'Europe PMC — Conferências Clínicas',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Registro de conferência clínica indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcGuidelineOa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_guideline_oa',
    idPrefix: 'epmc_guideline_oa',
    sourceRepo: 'Europe PMC — Diretrizes Clínicas OA',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Diretriz de prática clínica em acesso aberto no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcRctOa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_rct_oa',
    idPrefix: 'epmc_rct_oa',
    sourceRepo: 'Europe PMC — Ensaios Randomizados OA',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Ensaio clínico randomizado em acesso aberto no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcReviewOa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_review_oa',
    idPrefix: 'epmc_review_oa',
    sourceRepo: 'Europe PMC — Revisões Open Access',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Artigo de revisão em acesso aberto no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcClinicalOa(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_clinical_oa',
    idPrefix: 'epmc_clinical_oa',
    sourceRepo: 'Europe PMC — Ensaios Clínicos OA',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Ensaio clínico em acesso aberto no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcNonusFunded(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_nonus_funded',
    idPrefix: 'epmc_nonus_funded',
    sourceRepo: 'Europe PMC — Financiamento Internacional',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Pesquisa apoiada por agências governamentais internacionais no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcNihFunded(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_nih_funded',
    idPrefix: 'epmc_nih_funded',
    sourceRepo: 'Europe PMC — Financiamento NIH Extramural',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Estudo com financiamento extramural do NIH no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcNews(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_news',
    idPrefix: 'epmc_news',
    sourceRepo: 'Europe PMC — Notícias Científicas',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Notícia científica indexada no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcLecture(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_lecture',
    idPrefix: 'epmc_lecture',
    sourceRepo: 'Europe PMC — Aulas & Palestras',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Aula ou palestra científica indexada no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchEpmcIntroJournal(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/epmc_intro_journal',
    idPrefix: 'epmc_intro_journal',
    sourceRepo: 'Europe PMC — Artigos Introdutórios',
    defaultJournal: 'Europe PMC',
    defaultDesc: 'Artigo introdutório de periódico indexado no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(q)}`,
  });
}

// Wave 83: Repositórios de Universidades & Institutos de São Paulo (SP)
export async function searchFgvSpDspace(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fgv_sp_dspace',
    idPrefix: 'fgv_sp_dspace',
    sourceRepo: 'FGV Repositório Digital (SP)',
    defaultJournal: 'FGV Repositório Digital',
    defaultDesc: 'Produção acadêmica e teses da Fundação Getulio Vargas (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://repositorio.fgv.br/search?query=${encodeURIComponent(q)}`,
  });
}

export async function searchUspOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usp_oasisbr',
    idPrefix: 'usp_oasisbr',
    sourceRepo: 'USP — Universidade de São Paulo',
    defaultJournal: 'USP / OASISBR',
    defaultDesc: 'Artigos, teses e dissertações da Universidade de São Paulo (USP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter[]=institution%3A%22USP%22`,
  });
}

export async function searchUnicampOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unicamp_oasisbr',
    idPrefix: 'unicamp_oasisbr',
    sourceRepo: 'Unicamp — Univ. Estadual de Campinas',
    defaultJournal: 'Unicamp / OASISBR',
    defaultDesc: 'Produção científica e teses da Universidade Estadual de Campinas.',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter[]=institution%3A%22UNICAMP%22`,
  });
}

export async function searchUnespOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_oasisbr',
    idPrefix: 'unesp_oasisbr',
    sourceRepo: 'UNESP — Produção & Teses (SP)',
    defaultJournal: 'UNESP / OASISBR',
    defaultDesc: 'Produção acadêmica e teses da Universidade Estadual Paulista (UNESP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter[]=institution%3A%22UNESP%22`,
  });
}

export async function searchPucspOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/pucsp_oasisbr',
    idPrefix: 'pucsp_oasisbr',
    sourceRepo: 'PUC-SP — Pontifícia Univ. Católica de SP',
    defaultJournal: 'PUC-SP / OASISBR',
    defaultDesc: 'Teses, dissertações e artigos da PUC-SP.',
    defaultLanguage: 'pt-BR',
    defaultType: 'dissertacao',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter[]=institution%3A%22PUC_SP%22`,
  });
}

export async function searchUfscarOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufscar_oasisbr',
    idPrefix: 'ufscar_oasisbr',
    sourceRepo: 'UFSCar — Produção Científica (SP)',
    defaultJournal: 'UFSCar / OASISBR',
    defaultDesc: 'Produção acadêmica e teses da Universidade Federal de São Carlos.',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter[]=institution%3A%22UFSCAR%22`,
  });
}

export async function searchIpenSpOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ipen_sp_oasisbr',
    idPrefix: 'ipen_sp_oasisbr',
    sourceRepo: 'IPEN/USP — Energia e Tecnologia Nuclear',
    defaultJournal: 'IPEN/USP / OASISBR',
    defaultDesc: 'Pesquisas do Instituto de Pesquisas Energéticas e Nucleares (IPEN/USP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter[]=institution%3A%22IPEN%22`,
  });
}

export async function searchIfspOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsp_oasisbr',
    idPrefix: 'ifsp_oasisbr',
    sourceRepo: 'IFSP — Instituto Federal de São Paulo',
    defaultJournal: 'IFSP / OASISBR',
    defaultDesc: 'Produção científica e tecnológica do Instituto Federal de São Paulo.',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter[]=institution%3A%22IFSP%22`,
  });
}

export async function searchUnoesteSpOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unoeste_sp_oasisbr',
    idPrefix: 'unoeste_sp_oasisbr',
    sourceRepo: 'UNOESTE — Univ. do Oeste Paulista',
    defaultJournal: 'UNOESTE / OASISBR',
    defaultDesc: 'Produção científica da Universidade do Oeste Paulista (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter[]=institution%3A%22UNOESTE%22`,
  });
}

export async function searchUnitauSpOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unitau_sp_oasisbr',
    idPrefix: 'unitau_sp_oasisbr',
    sourceRepo: 'UNITAU — Universidade de Taubaté',
    defaultJournal: 'UNITAU / OASISBR',
    defaultDesc: 'Teses, dissertações e artigos da Universidade de Taubaté (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter[]=institution%3A%22UNITAU%22`,
  });
}

export async function searchFamerpSpOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/famerp_sp_oasisbr',
    idPrefix: 'famerp_sp_oasisbr',
    sourceRepo: 'FAMERP — Fac. de Medicina de SJRP',
    defaultJournal: 'FAMERP / OASISBR',
    defaultDesc: 'Produção científica da Faculdade de Medicina de São José do Rio Preto (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter[]=institution%3A%22FAMERP%22`,
  });
}

export async function searchUnisoSpOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniso_sp_oasisbr',
    idPrefix: 'uniso_sp_oasisbr',
    sourceRepo: 'UNISO — Universidade de Sorocaba',
    defaultJournal: 'UNISO / OASISBR',
    defaultDesc: 'Pesquisas e dissertações da Universidade de Sorocaba (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter[]=institution%3A%22UNISO%22`,
  });
}

export async function searchUnifespEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifesp_epmc',
    idPrefix: 'unifesp_epmc',
    sourceRepo: 'UNIFESP — Univ. Federal de São Paulo',
    defaultJournal: 'UNIFESP / Europe PMC',
    defaultDesc: 'Artigos científicos afiliados à UNIFESP indexados no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Universidade Federal de Sao Paulo"`)}`,
  });
}

export async function searchUfabcEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufabc_epmc',
    idPrefix: 'ufabc_epmc',
    sourceRepo: 'UFABC — Univ. Federal do ABC',
    defaultJournal: 'UFABC / Europe PMC',
    defaultDesc: 'Artigos científicos afiliados à UFABC (SP) indexados no Europe PMC.',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Universidade Federal do ABC"`)}`,
  });
}

export async function searchButantanEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/butantan_epmc',
    idPrefix: 'butantan_epmc',
    sourceRepo: 'Instituto Butantan (SP)',
    defaultJournal: 'Instituto Butantan / Europe PMC',
    defaultDesc: 'Pesquisas biomédicas e em vacinas do Instituto Butantan (SP).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Instituto Butantan"`)}`,
  });
}

export async function searchEinsteinSpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/einstein_sp_epmc',
    idPrefix: 'einstein_sp_epmc',
    sourceRepo: 'Hospital Israelita Albert Einstein (SP)',
    defaultJournal: 'Albert Einstein SP / Europe PMC',
    defaultDesc: 'Artigos clínicos e científicos do Hospital Israelita Albert Einstein (SP).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Albert Einstein" AND AFF:"Sao Paulo"`)}`,
  });
}

export async function searchItaSpCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ita_sp_crossref',
    idPrefix: 'ita_sp_crossref',
    sourceRepo: 'ITA — Inst. Tecnológico de Aeronáutica',
    defaultJournal: 'ITA / Crossref',
    defaultDesc: 'Artigos científicos afiliados ao ITA (São José dos Campos/SP).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Instituto Tecnológico de Aeronáutica`)}`,
  });
}

export async function searchInpeSpCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/inpe_sp_crossref',
    idPrefix: 'inpe_sp_crossref',
    sourceRepo: 'INPE — Pesquisas Espaciais (SP)',
    defaultJournal: 'INPE / Crossref',
    defaultDesc: 'Produção científica do Instituto Nacional de Pesquisas Espaciais (SP).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Instituto Nacional de Pesquisas Espaciais`)}`,
  });
}

export async function searchInsperSpCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/insper_sp_crossref',
    idPrefix: 'insper_sp_crossref',
    sourceRepo: 'Insper — Ensino e Pesquisa (SP)',
    defaultJournal: 'Insper / Crossref',
    defaultDesc: 'Pesquisas em economia, gestão, direito e engenharia do Insper (SP).',
    defaultLanguage: 'en-US',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Insper`)}`,
  });
}

export async function searchUnipSpCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unip_sp_crossref',
    idPrefix: 'unip_sp_crossref',
    sourceRepo: 'UNIP — Universidade Paulista',
    defaultJournal: 'UNIP / Crossref',
    defaultDesc: 'Produção científica afiliada à Universidade Paulista (UNIP/SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Universidade Paulista`)}`,
  });
}

export async function searchUnifafibeNwspOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifafibe_nwsp_oasisbr',
    idPrefix: 'unifafibe_nwsp_oasisbr',
    sourceRepo: 'UNIFAFIBE — Bebedouro (Noroeste SP)',
    defaultJournal: 'UNIFAFIBE / OASISBR',
    defaultDesc: 'Produção acadêmica do Centro Universitário UNIFAFIBE (Bebedouro/SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter%5B%5D=institution%3A%22UNIFAFIBE%22`,
  });
}

export async function searchFaceresNwspOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/faceres_nwsp_oasisbr',
    idPrefix: 'faceres_nwsp_oasisbr',
    sourceRepo: 'FACERES — Medicina SJRP (Noroeste SP)',
    defaultJournal: 'FACERES / OASISBR',
    defaultDesc: 'Produção médica e científica da Faculdade de Medicina FACERES (São José do Rio Preto/SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter%5B%5D=institution%3A%22FACERES%22`,
  });
}

export async function searchFatecNwspOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_nwsp_oasisbr',
    idPrefix: 'fatec_nwsp_oasisbr',
    sourceRepo: 'FATEC / CPS — Faculdades de Tecnologia (SP)',
    defaultJournal: 'FATEC / OASISBR',
    defaultDesc: 'Produção tecnológica das FATECs (incl. SJRP, Araçatuba, Catanduva, Jales e Bebedouro).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter%5B%5D=institution%3A%22FATEC%22`,
  });
}

export async function searchHospitalAmorBarretosEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hospital_amor_barretos_epmc',
    idPrefix: 'hospital_amor_barretos_epmc',
    sourceRepo: 'Hospital de Amor / Fund. Pio XII (Barretos)',
    defaultJournal: 'Hospital de Amor / Europe PMC',
    defaultDesc: 'Pesquisas em oncologia e saúde pública do Hospital de Amor (Barretos/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Barretos Cancer Hospital"`)}`,
  });
}

export async function searchUnespIbilceEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_ibilce_epmc',
    idPrefix: 'unesp_ibilce_epmc',
    sourceRepo: 'UNESP IBILCE — São José do Rio Preto',
    defaultJournal: 'UNESP IBILCE / Europe PMC',
    defaultDesc: 'Pesquisas científicas do Instituto de Biociências, Letras e Ciências Exatas (UNESP/SJRP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"IBILCE"`)}`,
  });
}

export async function searchUnespIlhaSolteiraEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_ilha_solteira_epmc',
    idPrefix: 'unesp_ilha_solteira_epmc',
    sourceRepo: 'UNESP FEIS — Ilha Solteira (Noroeste SP)',
    defaultJournal: 'UNESP Ilha Solteira / Europe PMC',
    defaultDesc: 'Produção científica da Faculdade de Engenharia de Ilha Solteira (UNESP/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Ilha Solteira" AFF:"UNESP"`)}`,
  });
}

export async function searchFacisbBarretosEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/facisb_barretos_epmc',
    idPrefix: 'facisb_barretos_epmc',
    sourceRepo: 'FACISB — Ciências da Saúde de Barretos',
    defaultJournal: 'FACISB / Europe PMC',
    defaultDesc: 'Artigos em medicina e ciências da saúde da FACISB (Barretos/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"FACISB"`)}`,
  });
}

export async function searchUnifipaCatanduvaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifipa_catanduva_epmc',
    idPrefix: 'unifipa_catanduva_epmc',
    sourceRepo: 'UNIFIPA / FAMECA — Catanduva (Noroeste SP)',
    defaultJournal: 'UNIFIPA / Europe PMC',
    defaultDesc: 'Publicações médicas e científicas do Centro Universitário Padre Albino (Catanduva/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"UNIFIPA"`)}`,
  });
}

export async function searchUnilagoSjrpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unilago_sjrp_epmc',
    idPrefix: 'unilago_sjrp_epmc',
    sourceRepo: 'UNILAGO — Grandes Lagos (SJRP)',
    defaultJournal: 'UNILAGO / Europe PMC',
    defaultDesc: 'Artigos científicos da União das Faculdades dos Grandes Lagos (São José do Rio Preto/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"UNILAGO"`)}`,
  });
}

export async function searchUnespAracatubaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_aracatuba_crossref',
    idPrefix: 'unesp_aracatuba_crossref',
    sourceRepo: 'UNESP Araçatuba (FOA / FMVA)',
    defaultJournal: 'UNESP Araçatuba / Crossref',
    defaultDesc: 'Pesquisas em odontologia, veterinária e saúde da UNESP Araçatuba (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Araçatuba UNESP`)}`,
  });
}

export async function searchUnirpSjrpCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unirp_sjrp_crossref',
    idPrefix: 'unirp_sjrp_crossref',
    sourceRepo: 'UNIRP — Rio Preto (Noroeste SP)',
    defaultJournal: 'UNIRP / Crossref',
    defaultDesc: 'Artigos afiliados ao Centro Universitário de Rio Preto (UNIRP/SJRP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} UNIRP`)}`,
  });
}

export async function searchUnifebBarretosCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifeb_barretos_crossref',
    idPrefix: 'unifeb_barretos_crossref',
    sourceRepo: 'UNIFEB — Barretos (Noroeste SP)',
    defaultJournal: 'UNIFEB / Crossref',
    defaultDesc: 'Artigos afiliados ao Centro Universitário da Fundação Educacional de Barretos (UNIFEB).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} UNIFEB`)}`,
  });
}

export async function searchUnisalesianoAracatubaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unisalesiano_aracatuba_crossref',
    idPrefix: 'unisalesiano_aracatuba_crossref',
    sourceRepo: 'UniSALESIANO — Araçatuba e Região',
    defaultJournal: 'UniSALESIANO / Crossref',
    defaultDesc: 'Produção acadêmica afiliada ao UniSALESIANO (Araçatuba e Lins/SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} UniSALESIANO`)}`,
  });
}

export async function searchUnitoledoAracatubaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unitoledo_aracatuba_crossref',
    idPrefix: 'unitoledo_aracatuba_crossref',
    sourceRepo: 'UniToledo — Araçatuba (Noroeste SP)',
    defaultJournal: 'UniToledo / Crossref',
    defaultDesc: 'Artigos com afiliação em Toledo / Araçatuba (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Toledo Araçatuba`)}`,
  });
}

export async function searchUnivBrasilFernandopolisCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/univ_brasil_fernandopolis_crossref',
    idPrefix: 'univ_brasil_fernandopolis_crossref',
    sourceRepo: 'Universidade Brasil — Fernandópolis (SP)',
    defaultJournal: 'Univ. Brasil / Crossref',
    defaultDesc: 'Artigos afiliados à Universidade Brasil e instituições de Fernandópolis (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fernandópolis`)}`,
  });
}

export async function searchUnijalesNwspCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unijales_nwsp_crossref',
    idPrefix: 'unijales_nwsp_crossref',
    sourceRepo: 'Polo Acadêmico de Jales (Noroeste SP)',
    defaultJournal: 'Jales / Crossref',
    defaultDesc: 'Artigos com afiliação em Jales (UNIJALES, Fundação Pio XII e faculdades regionais).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Jales`)}`,
  });
}

export async function searchCatanduvaNwspCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/catanduva_nwsp_crossref',
    idPrefix: 'catanduva_nwsp_crossref',
    sourceRepo: 'Polo Acadêmico de Catanduva (Noroeste SP)',
    defaultJournal: 'Catanduva / Crossref',
    defaultDesc: 'Artigos com afiliação em Catanduva (FATEC, IMES, UNIFIPA e instituições locais).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Catanduva`)}`,
  });
}

export async function searchBiriguiNwspCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/birigui_nwsp_crossref',
    idPrefix: 'birigui_nwsp_crossref',
    sourceRepo: 'Polo Acadêmico de Birigui (Noroeste SP)',
    defaultJournal: 'Birigui / Crossref',
    defaultDesc: 'Artigos com afiliação em Birigui (IFSP Campus Birigui, FATEB e instituições locais).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Birigui`)}`,
  });
}

export async function searchUniaraNwspOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniara_nwsp_oasisbr',
    idPrefix: 'uniara_nwsp_oasisbr',
    sourceRepo: 'UNIARA — Universidade de Araraquara',
    defaultJournal: 'UNIARA / OASISBR',
    defaultDesc: 'Produção acadêmica da Universidade de Araraquara (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(q)}&filter%5B%5D=institution%3A%22UNIARA%22`,
  });
}

export async function searchUnespJaboticabalEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_jaboticabal_epmc',
    idPrefix: 'unesp_jaboticabal_epmc',
    sourceRepo: 'UNESP FCAV — Jaboticabal',
    defaultJournal: 'UNESP Jaboticabal / Europe PMC',
    defaultDesc: 'Pesquisas em agronomia, veterinária e zootecnia da UNESP Jaboticabal (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Jaboticabal" AFF:"UNESP"`)}`,
  });
}

export async function searchFunfarmeHbSjrpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/funfarme_hb_sjrp_epmc',
    idPrefix: 'funfarme_hb_sjrp_epmc',
    sourceRepo: 'Hospital de Base / FUNFARME (SJRP)',
    defaultJournal: 'FUNFARME / Europe PMC',
    defaultDesc: 'Estudos clínicos e biomédicos do Hospital de Base / FUNFARME (São José do Rio Preto/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"FUNFARME"`)}`,
  });
}

export async function searchSantaCasaSjrpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/santa_casa_sjrp_epmc',
    idPrefix: 'santa_casa_sjrp_epmc',
    sourceRepo: 'Santa Casa de São José do Rio Preto',
    defaultJournal: 'Santa Casa SJRP / Europe PMC',
    defaultDesc: 'Artigos clínicos da Santa Casa de Misericórdia de São José do Rio Preto (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Santa Casa" AFF:"Rio Preto"`)}`,
  });
}

export async function searchSantaCasaBarretosEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/santa_casa_barretos_epmc',
    idPrefix: 'santa_casa_barretos_epmc',
    sourceRepo: 'Santa Casa de Barretos (Noroeste SP)',
    defaultJournal: 'Santa Casa Barretos / Europe PMC',
    defaultDesc: 'Publicações médicas e clínicas da Santa Casa de Barretos (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Santa Casa" AFF:"Barretos"`)}`,
  });
}

export async function searchAdolfoLutzSjrpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/adolfo_lutz_sjrp_epmc',
    idPrefix: 'adolfo_lutz_sjrp_epmc',
    sourceRepo: 'Instituto Adolfo Lutz — SJRP',
    defaultJournal: 'Adolfo Lutz SJRP / Europe PMC',
    defaultDesc: 'Pesquisas em epidemiologia e saúde pública do Instituto Adolfo Lutz (SJRP/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Adolfo Lutz" AFF:"Rio Preto"`)}`,
  });
}

export async function searchAptaNwspEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/apta_nwsp_epmc',
    idPrefix: 'apta_nwsp_epmc',
    sourceRepo: 'APTA — Polo Regional Noroeste Paulista',
    defaultJournal: 'APTA Noroeste / Europe PMC',
    defaultDesc: 'Pesquisa agropecuária dos polos APTA em Votuporanga, Araçatuba, Colina e Pindorama (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"APTA" AFF:"Votuporanga"`)}`,
  });
}

export async function searchUnorpSjrpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unorp_sjrp_epmc',
    idPrefix: 'unorp_sjrp_epmc',
    sourceRepo: 'UNORP — Norte Paulista (SJRP)',
    defaultJournal: 'UNORP / Europe PMC',
    defaultDesc: 'Artigos científicos afiliados ao Centro Universitário do Norte Paulista (UNORP/SJRP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"UNORP"`)}`,
  });
}

export async function searchUnifunecSfsCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifunec_sfs_crossref',
    idPrefix: 'unifunec_sfs_crossref',
    sourceRepo: 'UNIFUNEC — Santa Fé do Sul',
    defaultJournal: 'UNIFUNEC / Crossref',
    defaultDesc: 'Produção científica afiliada ao Centro Universitário de Santa Fé do Sul (UNIFUNEC/SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Unifunec`)}`,
  });
}

export async function searchFunepePenapolisCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/funepe_penapolis_crossref',
    idPrefix: 'funepe_penapolis_crossref',
    sourceRepo: 'FUNEPE — Penápolis (Noroeste SP)',
    defaultJournal: 'FUNEPE / Crossref',
    defaultDesc: 'Artigos afiliados à Fundação Educacional de Penápolis (FUNEPE/SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Penápolis FUNEPE`)}`,
  });
}

export async function searchAndradinaFeaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/andradina_fea_crossref',
    idPrefix: 'andradina_fea_crossref',
    sourceRepo: 'Polo Acadêmico de Andradina (FEA / UNESP)',
    defaultJournal: 'Andradina / Crossref',
    defaultDesc: 'Artigos científicos com afiliação em Andradina (Noroeste SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Andradina`)}`,
  });
}

export async function searchTaquaritingaFatecCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/taquaritinga_fatec_crossref',
    idPrefix: 'taquaritinga_fatec_crossref',
    sourceRepo: 'FATEC / ITQ — Taquaritinga',
    defaultJournal: 'Taquaritinga / Crossref',
    defaultDesc: 'Publicações tecnológicas e acadêmicas com afiliação em Taquaritinga (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Taquaritinga Fatec`)}`,
  });
}

export async function searchIfspBarretosCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsp_barretos_crossref',
    idPrefix: 'ifsp_barretos_crossref',
    sourceRepo: 'IFSP — Câmpus Barretos',
    defaultJournal: 'IFSP Barretos / Crossref',
    defaultDesc: 'Produção científica e tecnológica do Instituto Federal de SP — Câmpus Barretos.',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} IFSP Barretos`)}`,
  });
}

export async function searchIfspVotuporangaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsp_votuporanga_crossref',
    idPrefix: 'ifsp_votuporanga_crossref',
    sourceRepo: 'IFSP — Câmpus Votuporanga',
    defaultJournal: 'IFSP Votuporanga / Crossref',
    defaultDesc: 'Artigos científicos do Instituto Federal de SP — Câmpus Votuporanga.',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} IFSP Votuporanga`)}`,
  });
}

export async function searchFatecAracatubaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_aracatuba_crossref',
    idPrefix: 'fatec_aracatuba_crossref',
    sourceRepo: 'FATEC Araçatuba (Noroeste SP)',
    defaultJournal: 'FATEC Araçatuba / Crossref',
    defaultDesc: 'Artigos em biocombustíveis, tecnologia e gestão da FATEC Araçatuba (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Araçatuba`)}`,
  });
}

export async function searchFatecJalesCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_jales_crossref',
    idPrefix: 'fatec_jales_crossref',
    sourceRepo: 'FATEC Jales (Noroeste SP)',
    defaultJournal: 'FATEC Jales / Crossref',
    defaultDesc: 'Artigos em sistemas, agronegócio e tecnologia da FATEC Jales (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Jales`)}`,
  });
}

export async function searchFatecRioPretoEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_rio_preto_epmc',
    idPrefix: 'fatec_rio_preto_epmc',
    sourceRepo: 'FATEC São José do Rio Preto',
    defaultJournal: 'FATEC SJRP / Europe PMC',
    defaultDesc: 'Artigos científicos e tecnológicos afiliados à FATEC de São José do Rio Preto (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"FATEC" AFF:"Rio Preto"`)}`,
  });
}

export async function searchSantaCasaVotuporangaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/santa_casa_votuporanga_epmc',
    idPrefix: 'santa_casa_votuporanga_epmc',
    sourceRepo: 'Santa Casa de Votuporanga (Noroeste SP)',
    defaultJournal: 'Santa Casa Votuporanga / Europe PMC',
    defaultDesc: 'Pesquisas médicas e ensino em saúde da Santa Casa de Votuporanga (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Santa Casa" AFF:"Votuporanga"`)}`,
  });
}

export async function searchSantaCasaCatanduvaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/santa_casa_catanduva_epmc',
    idPrefix: 'santa_casa_catanduva_epmc',
    sourceRepo: 'Santa Casa de Catanduva (Noroeste SP)',
    defaultJournal: 'Santa Casa Catanduva / Europe PMC',
    defaultDesc: 'Publicações clínicas e hospitalares da Santa Casa de Catanduva (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Santa Casa" AFF:"Catanduva"`)}`,
  });
}

export async function searchBeneficenciaPortSjrpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/beneficencia_port_sjrp_epmc',
    idPrefix: 'beneficencia_port_sjrp_epmc',
    sourceRepo: 'Beneficência Portuguesa de SJRP',
    defaultJournal: 'Beneficência SJRP / Europe PMC',
    defaultDesc: 'Relatos de caso e estudos médicos da Beneficência Portuguesa de São José do Rio Preto (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Beneficencia Portuguesa" AFF:"Rio Preto"`)}`,
  });
}

export async function searchUnespAraraquaraEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_araraquara_epmc',
    idPrefix: 'unesp_araraquara_epmc',
    sourceRepo: 'UNESP Araraquara (FOAr / FCF / IQ / FCLAr)',
    defaultJournal: 'UNESP Araraquara / Europe PMC',
    defaultDesc: 'Produção científica dos campi da UNESP em Araraquara (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Araraquara" AFF:"UNESP"`)}`,
  });
}

export async function searchImesCatanduvaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/imes_catanduva_crossref',
    idPrefix: 'imes_catanduva_crossref',
    sourceRepo: 'IMES Catanduva (Noroeste SP)',
    defaultJournal: 'IMES Catanduva / Crossref',
    defaultDesc: 'Publicações acadêmicas do Instituto Municipal de Ensino Superior de Catanduva (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} IMES Catanduva`)}`,
  });
}

export async function searchFatecCatanduvaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_catanduva_crossref',
    idPrefix: 'fatec_catanduva_crossref',
    sourceRepo: 'FATEC Catanduva (Noroeste SP)',
    defaultJournal: 'FATEC Catanduva / Crossref',
    defaultDesc: 'Artigos em tecnologia, gestão e automação da FATEC Catanduva (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Catanduva`)}`,
  });
}

export async function searchFatecBebedouroCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_bebedouro_crossref',
    idPrefix: 'fatec_bebedouro_crossref',
    sourceRepo: 'FATEC Bebedouro (Noroeste SP)',
    defaultJournal: 'FATEC Bebedouro / Crossref',
    defaultDesc: 'Produção tecnológica e aplicada da FATEC Bebedouro (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Bebedouro`)}`,
  });
}

export async function searchFatecJaboticabalCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_jaboticabal_crossref',
    idPrefix: 'fatec_jaboticabal_crossref',
    sourceRepo: 'FATEC Jaboticabal (SP)',
    defaultJournal: 'FATEC Jaboticabal / Crossref',
    defaultDesc: 'Artigos em biocombustíveis, agronegócio e tecnologia da FATEC Jaboticabal (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Jaboticabal`)}`,
  });
}

export async function searchFatecMataoCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_matao_crossref',
    idPrefix: 'fatec_matao_crossref',
    sourceRepo: 'FATEC Matão (SP)',
    defaultJournal: 'FATEC Matão / Crossref',
    defaultDesc: 'Publicações em processos químicos, alimentos e tecnologia da FATEC Matão (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Matão`)}`,
  });
}

export async function searchIfspCatanduvaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsp_catanduva_crossref',
    idPrefix: 'ifsp_catanduva_crossref',
    sourceRepo: 'IFSP — Câmpus Catanduva',
    defaultJournal: 'IFSP Catanduva / Crossref',
    defaultDesc: 'Artigos científicos e tecnológicos do Instituto Federal de SP — Câmpus Catanduva.',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} IFSP Catanduva`)}`,
  });
}

export async function searchIfspBiriguiCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsp_birigui_crossref',
    idPrefix: 'ifsp_birigui_crossref',
    sourceRepo: 'IFSP — Câmpus Birigui',
    defaultJournal: 'IFSP Birigui / Crossref',
    defaultDesc: 'Produção científica e tecnológica do Instituto Federal de SP — Câmpus Birigui.',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} IFSP Birigui`)}`,
  });
}

export async function searchAptaColinaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/apta_colina_crossref',
    idPrefix: 'apta_colina_crossref',
    sourceRepo: 'APTA Colina — Polo Regional (Noroeste SP)',
    defaultJournal: 'APTA Colina / Crossref',
    defaultDesc: 'Pesquisa pecuária e agrária do Polo APTA de Colina (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} APTA Colina`)}`,
  });
}

export async function searchAptaPindoramaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/apta_pindorama_crossref',
    idPrefix: 'apta_pindorama_crossref',
    sourceRepo: 'APTA Pindorama — Polo Regional (Noroeste SP)',
    defaultJournal: 'APTA Pindorama / Crossref',
    defaultDesc: 'Pesquisas em solos, citros e agricultura do Polo APTA de Pindorama (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} APTA Pindorama`)}`,
  });
}

export async function searchFaframItuveravaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fafram_ituverava_crossref',
    idPrefix: 'fafram_ituverava_crossref',
    sourceRepo: 'FAFRAM — Ituverava (SP)',
    defaultJournal: 'FAFRAM / Crossref',
    defaultDesc: 'Artigos afiliados à Faculdade Dr. Francisco Maeda (FAFRAM / Ituverava).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} FAFRAM`)}`,
  });
}

export async function searchBebedouroPoloCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/bebedouro_polo_crossref',
    idPrefix: 'bebedouro_polo_crossref',
    sourceRepo: 'Polo Acadêmico de Bebedouro (Noroeste SP)',
    defaultJournal: 'Bebedouro / Crossref',
    defaultDesc: 'Artigos com afiliação em Bebedouro (IMESB, FATEC e faculdades regionais).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Bebedouro`)}`,
  });
}

export async function searchUnespBauruEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_bauru_epmc',
    idPrefix: 'unesp_bauru_epmc',
    sourceRepo: 'UNESP Bauru (FEB / FC / FAAC)',
    defaultJournal: 'UNESP Bauru / Europe PMC',
    defaultDesc: 'Produção científica dos campi da UNESP em Bauru (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Bauru" AFF:"UNESP"`)}`,
  });
}

export async function searchUnespPrudenteEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_prudente_epmc',
    idPrefix: 'unesp_prudente_epmc',
    sourceRepo: 'UNESP Presidente Prudente (FCT)',
    defaultJournal: 'UNESP Prudente / Europe PMC',
    defaultDesc: 'Artigos científicos da FCT / UNESP Presidente Prudente (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Presidente Prudente" AFF:"UNESP"`)}`,
  });
}

export async function searchUnaerpRpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unaerp_rp_epmc',
    idPrefix: 'unaerp_rp_epmc',
    sourceRepo: 'UNAERP — Ribeirão Preto',
    defaultJournal: 'UNAERP / Europe PMC',
    defaultDesc: 'Publicações científicas da Universidade de Ribeirão Preto (UNAERP/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"UNAERP"`)}`,
  });
}

export async function searchUnespAssisEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_assis_epmc',
    idPrefix: 'unesp_assis_epmc',
    sourceRepo: 'UNESP Assis (FCL)',
    defaultJournal: 'UNESP Assis / Europe PMC',
    defaultDesc: 'Pesquisas em biotecnologia, biociências e humanas da UNESP Assis (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Assis" AFF:"UNESP"`)}`,
  });
}

export async function searchLauroSouzaLimaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/lauro_souza_lima_epmc',
    idPrefix: 'lauro_souza_lima_epmc',
    sourceRepo: 'Instituto Lauro de Souza Lima (Bauru)',
    defaultJournal: 'ILSL / Europe PMC',
    defaultDesc: 'Estudos em dermatologia sanitária e saúde pública do ILSL (Bauru/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Lauro de Souza Lima"`)}`,
  });
}

export async function searchFamemaMariliaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/famema_marilia_epmc',
    idPrefix: 'famema_marilia_epmc',
    sourceRepo: 'FAMEMA — Medicina de Marília',
    defaultJournal: 'FAMEMA / Europe PMC',
    defaultDesc: 'Artigos em medicina e enfermagem da Faculdade de Medicina de Marília (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"FAMEMA"`)}`,
  });
}

export async function searchUnespDracenaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_dracena_epmc',
    idPrefix: 'unesp_dracena_epmc',
    sourceRepo: 'UNESP Dracena (FCAT)',
    defaultJournal: 'UNESP Dracena / Europe PMC',
    defaultDesc: 'Publicações em zootecnia, agronomia e ciências agrárias da UNESP Dracena (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Dracena" AFF:"UNESP"`)}`,
  });
}

export async function searchUnespMariliaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_marilia_epmc',
    idPrefix: 'unesp_marilia_epmc',
    sourceRepo: 'UNESP Marília (FFC)',
    defaultJournal: 'UNESP Marília / Europe PMC',
    defaultDesc: 'Pesquisas em saúde, educação e filosofia da UNESP Marília (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Marilia" AFF:"UNESP"`)}`,
  });
}

export async function searchUnespFrancaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_franca_epmc',
    idPrefix: 'unesp_franca_epmc',
    sourceRepo: 'UNESP Franca (FCHS)',
    defaultJournal: 'UNESP Franca / Europe PMC',
    defaultDesc: 'Artigos em saúde coletiva e ciências humanas da UNESP Franca (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"Franca" AFF:"UNESP"`)}`,
  });
}

export async function searchUnicepSaoCarlosEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unicep_sao_carlos_epmc',
    idPrefix: 'unicep_sao_carlos_epmc',
    sourceRepo: 'UNICEP — São Carlos',
    defaultJournal: 'UNICEP / Europe PMC',
    defaultDesc: 'Publicações científicas do Centro Universitário Central Paulista (UNICEP/São Carlos).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"UNICEP"`)}`,
  });
}

export async function searchUnifaiAdamantinaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifai_adamantina_epmc',
    idPrefix: 'unifai_adamantina_epmc',
    sourceRepo: 'UNIFAI — Adamantina',
    defaultJournal: 'UNIFAI / Europe PMC',
    defaultDesc: 'Artigos científicos do Centro Universitário de Adamantina (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"UNIFAI" AFF:"Adamantina"`)}`,
  });
}

export async function searchFemaAssisEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fema_assis_epmc',
    idPrefix: 'fema_assis_epmc',
    sourceRepo: 'FEMA — Assis',
    defaultJournal: 'FEMA Assis / Europe PMC',
    defaultDesc: 'Pesquisas científicas da Fundação Educacional do Município de Assis (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`${q} AFF:"FEMA" AFF:"Assis"`)}`,
  });
}

export async function searchFatecLinsCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_lins_crossref',
    idPrefix: 'fatec_lins_crossref',
    sourceRepo: 'FATEC Lins',
    defaultJournal: 'FATEC Lins / Crossref',
    defaultDesc: 'Artigos em tecnologia, logística e gestão da FATEC Lins (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Lins`)}`,
  });
}

export async function searchFatecBauruCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_bauru_crossref',
    idPrefix: 'fatec_bauru_crossref',
    sourceRepo: 'FATEC Bauru',
    defaultJournal: 'FATEC Bauru / Crossref',
    defaultDesc: 'Publicações em computação, sistemas biomédicos e tecnologia da FATEC Bauru (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Bauru`)}`,
  });
}

export async function searchFatecMariliaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_marilia_crossref',
    idPrefix: 'fatec_marilia_crossref',
    sourceRepo: 'FATEC Marília',
    defaultJournal: 'FATEC Marília / Crossref',
    defaultDesc: 'Artigos em alimentos, gestão e tecnologia da FATEC Marília (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Marília`)}`,
  });
}

export async function searchFatecSertaozinhoCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_sertaozinho_crossref',
    idPrefix: 'fatec_sertaozinho_crossref',
    sourceRepo: 'FATEC Sertãozinho',
    defaultJournal: 'FATEC Sertãozinho / Crossref',
    defaultDesc: 'Produção tecnológica em biocombustíveis e engenharia da FATEC Sertãozinho (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Sertãozinho`)}`,
  });
}

export async function searchIfspAraraquaraCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsp_araraquara_crossref',
    idPrefix: 'ifsp_araraquara_crossref',
    sourceRepo: 'IFSP — Câmpus Araraquara',
    defaultJournal: 'IFSP Araraquara / Crossref',
    defaultDesc: 'Artigos científicos e tecnológicos do Instituto Federal de SP — Câmpus Araraquara.',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} IFSP Araraquara`)}`,
  });
}

export async function searchIfspMataoCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsp_matao_crossref',
    idPrefix: 'ifsp_matao_crossref',
    sourceRepo: 'IFSP — Câmpus Matão',
    defaultJournal: 'IFSP Matão / Crossref',
    defaultDesc: 'Publicações científicas do Instituto Federal de SP — Câmpus Matão.',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} IFSP Matão`)}`,
  });
}

export async function searchFibBauruCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fib_bauru_crossref',
    idPrefix: 'fib_bauru_crossref',
    sourceRepo: 'FIB — Faculdades Integradas de Bauru',
    defaultJournal: 'FIB Bauru / Crossref',
    defaultDesc: 'Produção acadêmica afiliada às Faculdades Integradas de Bauru (FIB/SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} FIB-Bauru`)}`,
  });
}

export async function searchMouraLacerdaRpCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/moura_lacerda_rp_crossref',
    idPrefix: 'moura_lacerda_rp_crossref',
    sourceRepo: 'Moura Lacerda — Ribeirão Preto',
    defaultJournal: 'Moura Lacerda / Crossref',
    defaultDesc: 'Artigos afiliados ao Centro Universitário Moura Lacerda (Ribeirão Preto/SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Moura Lacerda`)}`,
  });
}

// ── WAVE 88: Campi USP Interior, UNESP, FATECs, IFSP & Universidades do Interior/Noroeste SP ──
export async function searchUnespBotucatuEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_botucatu_epmc',
    idPrefix: 'unesp_botucatu_epmc',
    sourceRepo: 'UNESP Botucatu',
    defaultJournal: 'UNESP Botucatu / Europe PMC',
    defaultDesc: 'Produção científica afiliada à UNESP Botucatu (FMB / FMVZ / FCA / IBB).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Botucatu" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUspFobBauruEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usp_fob_bauru_epmc',
    idPrefix: 'usp_fob_bauru_epmc',
    sourceRepo: 'USP FOB Bauru',
    defaultJournal: 'USP FOB / Europe PMC',
    defaultDesc: 'Publicações da Faculdade de Odontologia de Bauru (FOB-USP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FOB-USP" OR AFF:"Bauru School of Dentistry")`)}`,
  });
}

export async function searchUnespRioClaroEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_rio_claro_epmc',
    idPrefix: 'unesp_rio_claro_epmc',
    sourceRepo: 'UNESP Rio Claro',
    defaultJournal: 'UNESP Rio Claro / Europe PMC',
    defaultDesc: 'Artigos afiliados à UNESP Rio Claro (IB / IGCE).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Rio Claro" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUspFfclrpRpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usp_ffclrp_rp_epmc',
    idPrefix: 'usp_ffclrp_rp_epmc',
    sourceRepo: 'USP FFCLRP',
    defaultJournal: 'USP FFCLRP / Europe PMC',
    defaultDesc: 'Produção acadêmica da FFCLRP-USP (Ribeirão Preto).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FFCLRP")`)}`,
  });
}

export async function searchUspFcfrpRpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usp_fcfrp_rp_epmc',
    idPrefix: 'usp_fcfrp_rp_epmc',
    sourceRepo: 'USP FCFRP',
    defaultJournal: 'USP FCFRP / Europe PMC',
    defaultDesc: 'Publicações da Faculdade de Ciências Farmacêuticas de Ribeirão Preto (FCFRP-USP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FCFRP")`)}`,
  });
}

export async function searchUspFmrpRpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usp_fmrp_rp_epmc',
    idPrefix: 'usp_fmrp_rp_epmc',
    sourceRepo: 'USP FMRP',
    defaultJournal: 'USP FMRP / Europe PMC',
    defaultDesc: 'Artigos da Faculdade de Medicina de Ribeirão Preto (FMRP-USP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FMRP" AND AFF:"Ribeirao Preto")`)}`,
  });
}

export async function searchUspHracBauruEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usp_hrac_bauru_epmc',
    idPrefix: 'usp_hrac_bauru_epmc',
    sourceRepo: 'USP HRAC Bauru',
    defaultJournal: 'USP HRAC / Europe PMC',
    defaultDesc: 'Pesquisas do Hospital de Reabilitação de Anomalias Craniofaciais (Centrinho/USP Bauru).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"HRAC" AND AFF:"Bauru")`)}`,
  });
}

export async function searchUnisagradoBauruEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unisagrado_bauru_epmc',
    idPrefix: 'unisagrado_bauru_epmc',
    sourceRepo: 'UNISAGRADO',
    defaultJournal: 'UNISAGRADO / Europe PMC',
    defaultDesc: 'Produção científica do UNISAGRADO (Bauru/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNISAGRADO" OR (AFF:"Sagrado Coracao" AND AFF:"Bauru"))`)}`,
  });
}

export async function searchUnifioOurinhosEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifio_ourinhos_epmc',
    idPrefix: 'unifio_ourinhos_epmc',
    sourceRepo: 'UNIFIO',
    defaultJournal: 'UNIFIO / Europe PMC',
    defaultDesc: 'Artigos afiliados ao Centro Universitário das Faculdades Integradas de Ourinhos (UNIFIO/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNIFIO" OR (AFF:"Ourinhos" AND AFF:"Faculdades Integradas"))`)}`,
  });
}

export async function searchUspIfscSaoCarlosEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usp_ifsc_sao_carlos_epmc',
    idPrefix: 'usp_ifsc_sao_carlos_epmc',
    sourceRepo: 'USP IFSC',
    defaultJournal: 'USP IFSC / Europe PMC',
    defaultDesc: 'Publicações do Instituto de Física de São Carlos (IFSC-USP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"IFSC" AND AFF:"Sao Carlos")`)}`,
  });
}

export async function searchUspForpRpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usp_forp_rp_epmc',
    idPrefix: 'usp_forp_rp_epmc',
    sourceRepo: 'USP FORP',
    defaultJournal: 'USP FORP / Europe PMC',
    defaultDesc: 'Artigos da Faculdade de Odontologia de Ribeirão Preto (FORP-USP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FORP" AND AFF:"Ribeirao Preto")`)}`,
  });
}

export async function searchUspIqscSaoCarlosEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usp_iqsc_sao_carlos_epmc',
    idPrefix: 'usp_iqsc_sao_carlos_epmc',
    sourceRepo: 'USP IQSC',
    defaultJournal: 'USP IQSC / Europe PMC',
    defaultDesc: 'Publicações do Instituto de Química de São Carlos (IQSC-USP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"IQSC" AND AFF:"Sao Carlos")`)}`,
  });
}

export async function searchUnespRosanaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_rosana_epmc',
    idPrefix: 'unesp_rosana_epmc',
    sourceRepo: 'UNESP Rosana',
    defaultJournal: 'UNESP Rosana / Europe PMC',
    defaultDesc: 'Produção acadêmica afiliada à UNESP Câmpus de Rosana (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Rosana" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUnifacefFrancaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifacef_franca_epmc',
    idPrefix: 'unifacef_franca_epmc',
    sourceRepo: 'Uni-FACEF',
    defaultJournal: 'Uni-FACEF / Europe PMC',
    defaultDesc: 'Publicações do Centro Universitário Municipal de Franca (Uni-FACEF/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Uni-FACEF")`)}`,
  });
}

export async function searchFatecGarcaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_garca_crossref',
    idPrefix: 'fatec_garca_crossref',
    sourceRepo: 'FATEC Garça',
    defaultJournal: 'FATEC Garça / Crossref',
    defaultDesc: 'Artigos afiliados à FATEC Garça (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Garça`)}`,
  });
}

export async function searchFatecAdamantinaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_adamantina_crossref',
    idPrefix: 'fatec_adamantina_crossref',
    sourceRepo: 'FATEC Adamantina',
    defaultJournal: 'FATEC Adamantina / Crossref',
    defaultDesc: 'Artigos afiliados à FATEC Adamantina (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Adamantina`)}`,
  });
}

export async function searchFatecJahuCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_jahu_crossref',
    idPrefix: 'fatec_jahu_crossref',
    sourceRepo: 'FATEC Jahu',
    defaultJournal: 'FATEC Jahu / Crossref',
    defaultDesc: 'Artigos afiliados à FATEC Jahu (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Jahu`)}`,
  });
}

export async function searchIfspSertaozinhoCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsp_sertaozinho_crossref',
    idPrefix: 'ifsp_sertaozinho_crossref',
    sourceRepo: 'IFSP Sertãozinho',
    defaultJournal: 'IFSP Sertãozinho / Crossref',
    defaultDesc: 'Produção científica afiliada ao IFSP — Câmpus Sertãozinho (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} IFSP Sertãozinho`)}`,
  });
}

export async function searchFaccatTupaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/faccat_tupa_crossref',
    idPrefix: 'faccat_tupa_crossref',
    sourceRepo: 'FACCAT Tupã',
    defaultJournal: 'FACCAT Tupã / Crossref',
    defaultDesc: 'Artigos afiliados às Faculdades de Tupã (FACCAT/SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} FACCAT Tupã`)}`,
  });
}

export async function searchUnivemMariliaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/univem_marilia_crossref',
    idPrefix: 'univem_marilia_crossref',
    sourceRepo: 'UNIVEM',
    defaultJournal: 'UNIVEM / Crossref',
    defaultDesc: 'Artigos afiliados ao Centro Universitário Eurípides de Marília (UNIVEM/SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} UNIVEM`)}`,
  });
}

// ── WAVE 89: UNIFEV, UNIMAR, UNIFRAN, Santas Casas, Hospitais, FATECs, IFSP & UNESP (Noroeste/Interior SP) ──
export async function searchUnifevVotuporangaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifev_votuporanga_epmc',
    idPrefix: 'unifev_votuporanga_epmc',
    sourceRepo: 'UNIFEV Votuporanga',
    defaultJournal: 'UNIFEV / Europe PMC',
    defaultDesc: 'Produção acadêmica afiliada ao Centro Universitário de Votuporanga (UNIFEV/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNIFEV" OR (AFF:"Votuporanga" AND AFF:"Centro Universitario"))`)}`,
  });
}

export async function searchSantaCasaJalesEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/santa_casa_jales_epmc',
    idPrefix: 'santa_casa_jales_epmc',
    sourceRepo: 'Santa Casa Jales',
    defaultJournal: 'Santa Casa de Jales / Europe PMC',
    defaultDesc: 'Artigos clínicos afiliados à Santa Casa de Jales (Noroeste SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Santa Casa" AND AFF:"Jales")`)}`,
  });
}

export async function searchUnimarMariliaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unimar_marilia_epmc',
    idPrefix: 'unimar_marilia_epmc',
    sourceRepo: 'UNIMAR Marília',
    defaultJournal: 'UNIMAR / Europe PMC',
    defaultDesc: 'Pesquisas afiliadas à Universidade de Marília (UNIMAR/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNIMAR" AND AFF:"Marilia")`)}`,
  });
}

export async function searchUnifranFrancaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifran_franca_epmc',
    idPrefix: 'unifran_franca_epmc',
    sourceRepo: 'UNIFRAN Franca',
    defaultJournal: 'UNIFRAN / Europe PMC',
    defaultDesc: 'Publicações científicas da Universidade de Franca (UNIFRAN/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNIFRAN" OR (AFF:"Franca" AND AFF:"Universidade de Franca"))`)}`,
  });
}

export async function searchBaraoMauaRpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/barao_maua_rp_epmc',
    idPrefix: 'barao_maua_rp_epmc',
    sourceRepo: 'Barão de Mauá',
    defaultJournal: 'Barão de Mauá / Europe PMC',
    defaultDesc: 'Artigos afiliados ao Centro Universitário Barão de Mauá (Ribeirão Preto/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Barao de Maua" AND AFF:"Ribeirao Preto")`)}`,
  });
}

export async function searchHospitalAmaralCarvalhoEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hospital_amaral_carvalho_epmc',
    idPrefix: 'hospital_amaral_carvalho_epmc',
    sourceRepo: 'Amaral Carvalho',
    defaultJournal: 'Hospital Amaral Carvalho / Europe PMC',
    defaultDesc: 'Pesquisas oncológicas e clínicas do Hospital Amaral Carvalho (Jaú/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Amaral Carvalho" AND AFF:"Jau")`)}`,
  });
}

export async function searchSantaCasaAraraquaraEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/santa_casa_araraquara_epmc',
    idPrefix: 'santa_casa_araraquara_epmc',
    sourceRepo: 'Santa Casa Araraquara',
    defaultJournal: 'Santa Casa de Araraquara / Europe PMC',
    defaultDesc: 'Publicações clínicas da Santa Casa de Araraquara (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Santa Casa" AND AFF:"Araraquara")`)}`,
  });
}

export async function searchSantaCasaBauruEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/santa_casa_bauru_epmc',
    idPrefix: 'santa_casa_bauru_epmc',
    sourceRepo: 'Santa Casa Bauru',
    defaultJournal: 'Santa Casa de Bauru / Europe PMC',
    defaultDesc: 'Artigos afiliados à Santa Casa de Bauru (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Santa Casa" AND AFF:"Bauru")`)}`,
  });
}

export async function searchHeBauruEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/he_bauru_epmc',
    idPrefix: 'he_bauru_epmc',
    sourceRepo: 'Hospital Estadual Bauru',
    defaultJournal: 'Hospital Estadual de Bauru / Europe PMC',
    defaultDesc: 'Estudos clínicos afiliados ao Hospital Estadual de Bauru (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Hospital Estadual" AND AFF:"Bauru")`)}`,
  });
}

export async function searchSantaCasaMariliaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/santa_casa_marilia_epmc',
    idPrefix: 'santa_casa_marilia_epmc',
    sourceRepo: 'Santa Casa Marília',
    defaultJournal: 'Santa Casa de Marília / Europe PMC',
    defaultDesc: 'Publicações clínicas afiliadas à Santa Casa de Marília (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Santa Casa" AND AFF:"Marilia")`)}`,
  });
}

export async function searchSantaCasaRpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/santa_casa_rp_epmc',
    idPrefix: 'santa_casa_rp_epmc',
    sourceRepo: 'Santa Casa RP',
    defaultJournal: 'Santa Casa de Ribeirão Preto / Europe PMC',
    defaultDesc: 'Artigos médicos afiliados à Santa Casa de Ribeirão Preto (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Santa Casa" AND AFF:"Ribeirao Preto")`)}`,
  });
}

export async function searchHcrpUspEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hcrp_usp_epmc',
    idPrefix: 'hcrp_usp_epmc',
    sourceRepo: 'HCFMRP USP',
    defaultJournal: 'HC-FMRP-USP / Europe PMC',
    defaultDesc: 'Pesquisas do Hospital das Clínicas de Ribeirão Preto (HC-FMRP-USP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"HCFMRP" OR (AFF:"Hospital das Clinicas" AND AFF:"Ribeirao Preto"))`)}`,
  });
}

export async function searchUnespOurinhosEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_ourinhos_epmc',
    idPrefix: 'unesp_ourinhos_epmc',
    sourceRepo: 'UNESP Ourinhos',
    defaultJournal: 'UNESP Ourinhos / Europe PMC',
    defaultDesc: 'Produção acadêmica afiliada à UNESP Câmpus de Ourinhos (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Ourinhos" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUnipAraraquaraEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unip_araraquara_epmc',
    idPrefix: 'unip_araraquara_epmc',
    sourceRepo: 'UNIP Araraquara',
    defaultJournal: 'UNIP Araraquara / Europe PMC',
    defaultDesc: 'Artigos científicos afiliados à UNIP Câmpus Araraquara (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNIP" AND AFF:"Araraquara")`)}`,
  });
}

export async function searchFatecBarretosCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_barretos_crossref',
    idPrefix: 'fatec_barretos_crossref',
    sourceRepo: 'FATEC Barretos',
    defaultJournal: 'FATEC Barretos / Crossref',
    defaultDesc: 'Produção tecnológica afiliada à FATEC Barretos (Noroeste SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Barretos`)}`,
  });
}

export async function searchFatecAraraquaraCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_araraquara_crossref',
    idPrefix: 'fatec_araraquara_crossref',
    sourceRepo: 'FATEC Araraquara',
    defaultJournal: 'FATEC Araraquara / Crossref',
    defaultDesc: 'Artigos afiliados à FATEC Araraquara (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} Fatec Araraquara`)}`,
  });
}

export async function searchIfspIlhaSolteiraCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsp_ilha_solteira_crossref',
    idPrefix: 'ifsp_ilha_solteira_crossref',
    sourceRepo: 'IFSP Ilha Solteira',
    defaultJournal: 'IFSP Ilha Solteira / Crossref',
    defaultDesc: 'Produção acadêmica afiliada ao IFSP Câmpus Ilha Solteira (Noroeste SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} IFSP Ilha Solteira`)}`,
  });
}

export async function searchIfspEpitacioCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsp_epitacio_crossref',
    idPrefix: 'ifsp_epitacio_crossref',
    sourceRepo: 'IFSP Epitácio',
    defaultJournal: 'IFSP Presidente Epitácio / Crossref',
    defaultDesc: 'Artigos afiliados ao IFSP Câmpus Presidente Epitácio (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} IFSP Presidente Epitácio`)}`,
  });
}

export async function searchIfspBotucatuCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsp_botucatu_crossref',
    idPrefix: 'ifsp_botucatu_crossref',
    sourceRepo: 'IFSP Botucatu',
    defaultJournal: 'IFSP Botucatu / Crossref',
    defaultDesc: 'Publicações afiliadas ao IFSP Câmpus Botucatu (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} IFSP Botucatu`)}`,
  });
}

export async function searchUnespTupaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_tupa_crossref',
    idPrefix: 'unesp_tupa_crossref',
    sourceRepo: 'UNESP Tupã',
    defaultJournal: 'UNESP Tupã / Crossref',
    defaultDesc: 'Artigos afiliados à UNESP Câmpus de Tupã (FCE / Alta Paulista).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} UNESP Tupã`)}`,
  });
}

// ── WAVE 90: USP Interior, UNESP, Hospitais, Embrapa, Santas Casas, IFSP & Faculdades (Interior/Entorno Noroeste SP) ──
export async function searchUspEerpRpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usp_eerp_rp_epmc',
    idPrefix: 'usp_eerp_rp_epmc',
    sourceRepo: 'USP EERP',
    defaultJournal: 'USP EERP / Europe PMC',
    defaultDesc: 'Publicações da Escola de Enfermagem de Ribeirão Preto (EERP-USP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"EERP" AND AFF:"Ribeirao Preto")`)}`,
  });
}

export async function searchUspFearpRpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usp_fearp_rp_epmc',
    idPrefix: 'usp_fearp_rp_epmc',
    sourceRepo: 'USP FEA-RP',
    defaultJournal: 'USP FEA-RP / Europe PMC',
    defaultDesc: 'Artigos da FEA-RP (Economia, Administração e Contabilidade USP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FEA-RP" OR (AFF:"FEARP" AND AFF:"Ribeirao Preto"))`)}`,
  });
}

export async function searchHemocentroRpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hemocentro_rp_epmc',
    idPrefix: 'hemocentro_rp_epmc',
    sourceRepo: 'Hemocentro RP',
    defaultJournal: 'Hemocentro de Ribeirão Preto / Europe PMC',
    defaultDesc: 'Pesquisas em hematologia e terapia celular do Hemocentro de Ribeirão Preto.',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Hemocentro" AND AFF:"Ribeirao Preto")`)}`,
  });
}

export async function searchUspEescSaoCarlosEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usp_eesc_sao_carlos_epmc',
    idPrefix: 'usp_eesc_sao_carlos_epmc',
    sourceRepo: 'USP EESC',
    defaultJournal: 'USP EESC / Europe PMC',
    defaultDesc: 'Produção acadêmica da Escola de Engenharia de São Carlos (EESC-USP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"EESC" AND AFF:"Sao Carlos")`)}`,
  });
}

export async function searchEmbrapaPecSudesteEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/embrapa_pec_sudeste_epmc',
    idPrefix: 'embrapa_pec_sudeste_epmc',
    sourceRepo: 'Embrapa Pecuária Sudeste',
    defaultJournal: 'Embrapa Pecuária Sudeste / Europe PMC',
    defaultDesc: 'Estudos agropecuários da Embrapa Pecuária Sudeste (São Carlos/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Embrapa Pecuaria Sudeste")`)}`,
  });
}

export async function searchSantaCasaFrancaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/santa_casa_franca_epmc',
    idPrefix: 'santa_casa_franca_epmc',
    sourceRepo: 'Santa Casa Franca',
    defaultJournal: 'Santa Casa de Franca / Europe PMC',
    defaultDesc: 'Artigos clínicos afiliados à Santa Casa de Franca (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Santa Casa" AND AFF:"Franca")`)}`,
  });
}

export async function searchAnhangueraRpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/anhanguera_rp_epmc',
    idPrefix: 'anhanguera_rp_epmc',
    sourceRepo: 'Anhanguera RP',
    defaultJournal: 'Anhanguera Ribeirão Preto / Europe PMC',
    defaultDesc: 'Publicações afiliadas à Faculdade Anhanguera (Ribeirão Preto/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Anhanguera" AND AFF:"Ribeirao Preto")`)}`,
  });
}

export async function searchEstacioRpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/estacio_rp_epmc',
    idPrefix: 'estacio_rp_epmc',
    sourceRepo: 'Estácio RP',
    defaultJournal: 'Estácio Ribeirão Preto / Europe PMC',
    defaultDesc: 'Artigos afiliados ao Centro Universitário Estácio (Ribeirão Preto/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Estacio" AND AFF:"Ribeirao Preto")`)}`,
  });
}

export async function searchHcBotucatuEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hc_botucatu_epmc',
    idPrefix: 'hc_botucatu_epmc',
    sourceRepo: 'HC Botucatu',
    defaultJournal: 'HC-FMB-UNESP / Europe PMC',
    defaultDesc: 'Pesquisas do Hospital das Clínicas de Botucatu (UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Hospital das Clinicas" AND AFF:"Botucatu")`)}`,
  });
}

export async function searchHcMariliaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hc_marilia_epmc',
    idPrefix: 'hc_marilia_epmc',
    sourceRepo: 'HC Marília',
    defaultJournal: 'HC-FAMEMA / Europe PMC',
    defaultDesc: 'Estudos clínicos do Hospital das Clínicas de Marília (FAMEMA).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Hospital das Clinicas" AND AFF:"Marilia")`)}`,
  });
}

export async function searchHbBauruEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hb_bauru_epmc',
    idPrefix: 'hb_bauru_epmc',
    sourceRepo: 'Hospital de Base Bauru',
    defaultJournal: 'Hospital de Base de Bauru / Europe PMC',
    defaultDesc: 'Publicações médicas afiliadas ao Hospital de Base de Bauru (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Hospital de Base" AND AFF:"Bauru")`)}`,
  });
}

export async function searchFamespBotucatuEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/famesp_botucatu_epmc',
    idPrefix: 'famesp_botucatu_epmc',
    sourceRepo: 'FAMESP Botucatu',
    defaultJournal: 'FAMESP / Europe PMC',
    defaultDesc: 'Artigos afiliados à FAMESP (Botucatu/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FAMESP" AND AFF:"Botucatu")`)}`,
  });
}

export async function searchUnespSorocabaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_sorocaba_epmc',
    idPrefix: 'unesp_sorocaba_epmc',
    sourceRepo: 'UNESP Sorocaba',
    defaultJournal: 'UNESP Sorocaba / Europe PMC',
    defaultDesc: 'Produção científica da UNESP Câmpus de Sorocaba (ICTS).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Sorocaba" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUnespSjcEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_sjc_epmc',
    idPrefix: 'unesp_sjc_epmc',
    sourceRepo: 'UNESP SJC',
    defaultJournal: 'UNESP ICT SJC / Europe PMC',
    defaultDesc: 'Publicações do Instituto de Ciência e Tecnologia da UNESP (SJC).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Sao Jose dos Campos" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUnespRegistroEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_registro_epmc',
    idPrefix: 'unesp_registro_epmc',
    sourceRepo: 'UNESP Registro',
    defaultJournal: 'UNESP Registro / Europe PMC',
    defaultDesc: 'Artigos afiliados à UNESP Câmpus de Registro (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Registro" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUnespItapevaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_itapeva_epmc',
    idPrefix: 'unesp_itapeva_epmc',
    sourceRepo: 'UNESP Itapeva',
    defaultJournal: 'UNESP Itapeva / Europe PMC',
    defaultDesc: 'Pesquisas afiliadas à UNESP Câmpus de Itapeva (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Itapeva" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUnespGuaratinguetaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_guaratingueta_epmc',
    idPrefix: 'unesp_guaratingueta_epmc',
    sourceRepo: 'UNESP Guaratinguetá',
    defaultJournal: 'UNESP FEG / Europe PMC',
    defaultDesc: 'Artigos da Faculdade de Engenharia de Guaratinguetá (FEG-UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Guaratingueta" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUnifeobSjbgEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifeob_sjbg_epmc',
    idPrefix: 'unifeob_sjbg_epmc',
    sourceRepo: 'UNIFEOB',
    defaultJournal: 'UNIFEOB / Europe PMC',
    defaultDesc: 'Publicações do Centro Universitário Octávio Bastos (UNIFEOB/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNIFEOB")`)}`,
  });
}

export async function searchIfspPiracicabaCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsp_piracicaba_crossref',
    idPrefix: 'ifsp_piracicaba_crossref',
    sourceRepo: 'IFSP Piracicaba',
    defaultJournal: 'IFSP Piracicaba / Crossref',
    defaultDesc: 'Produção acadêmica afiliada ao IFSP Câmpus Piracicaba (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} IFSP Piracicaba`)}`,
  });
}

export async function searchIfspRegistroCrossref(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsp_registro_crossref',
    idPrefix: 'ifsp_registro_crossref',
    sourceRepo: 'IFSP Registro',
    defaultJournal: 'IFSP Registro / Crossref',
    defaultDesc: 'Artigos afiliados ao IFSP Câmpus Registro (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://search.crossref.org/?q=${encodeURIComponent(`${q} IFSP Registro`)}`,
  });
}

// ── WAVE 91: Faculdades UNESP/USP/UNICAMP do Noroeste & Interior SP, Barretos CPOM, Embrapa, ITAL & OASISBR ──
export async function searchHaBarretosIrcEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ha_barretos_irc_epmc',
    idPrefix: 'ha_barretos_irc_epmc',
    sourceRepo: 'CPOM Barretos',
    defaultJournal: 'CPOM Barretos / Europe PMC',
    defaultDesc: 'Pesquisas do Centro de Pesquisa em Oncologia Molecular de Barretos (Noroeste SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Molecular Oncology Research Center" AND AFF:"Barretos")`)}`,
  });
}

export async function searchUnespFeisEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_feis_epmc',
    idPrefix: 'unesp_feis_epmc',
    sourceRepo: 'UNESP FEIS',
    defaultJournal: 'UNESP FEIS / Europe PMC',
    defaultDesc: 'Produção científica da Faculdade de Engenharia de Ilha Solteira (FEIS-UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FEIS" AND AFF:"Ilha Solteira")`)}`,
  });
}

export async function searchUnespFcavEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_fcav_epmc',
    idPrefix: 'unesp_fcav_epmc',
    sourceRepo: 'UNESP FCAV',
    defaultJournal: 'UNESP FCAV / Europe PMC',
    defaultDesc: 'Artigos da Faculdade de Ciências Agrárias e Veterinárias (FCAV-UNESP Jaboticabal).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FCAV" AND AFF:"Jaboticabal")`)}`,
  });
}

export async function searchUnespFclAraraquaraEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_fcl_araraquara_epmc',
    idPrefix: 'unesp_fcl_araraquara_epmc',
    sourceRepo: 'UNESP FCLAr',
    defaultJournal: 'UNESP FCLAr / Europe PMC',
    defaultDesc: 'Publicações da Faculdade de Ciências e Letras de Araraquara (FCLAr-UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Araraquara" AND AFF:"UNESP" AND (AFF:"Letters" OR AFF:"Humanities"))`)}`,
  });
}

export async function searchUnespBauruFcEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_bauru_fc_epmc',
    idPrefix: 'unesp_bauru_fc_epmc',
    sourceRepo: 'UNESP FC Bauru',
    defaultJournal: 'UNESP FC Bauru / Europe PMC',
    defaultDesc: 'Artigos da Faculdade de Ciências de Bauru (FC-UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Faculty of Sciences" AND AFF:"Bauru" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUnespFmvzBotucatuEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_fmvz_botucatu_epmc',
    idPrefix: 'unesp_fmvz_botucatu_epmc',
    sourceRepo: 'UNESP FMVZ',
    defaultJournal: 'UNESP FMVZ / Europe PMC',
    defaultDesc: 'Pesquisas da Faculdade de Medicina Veterinária e Zootecnia (FMVZ-UNESP Botucatu).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FMVZ" AND AFF:"Botucatu")`)}`,
  });
}

export async function searchUnespIbbBotucatuEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_ibb_botucatu_epmc',
    idPrefix: 'unesp_ibb_botucatu_epmc',
    sourceRepo: 'UNESP IBB',
    defaultJournal: 'UNESP IBB / Europe PMC',
    defaultDesc: 'Artigos do Instituto de Biociências de Botucatu (IBB-UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Biosciences" AND AFF:"Botucatu" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUnespFcaBotucatuEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_fca_botucatu_epmc',
    idPrefix: 'unesp_fca_botucatu_epmc',
    sourceRepo: 'UNESP FCA',
    defaultJournal: 'UNESP FCA / Europe PMC',
    defaultDesc: 'Publicações da Faculdade de Ciências Agronômicas (FCA-UNESP Botucatu).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Agronomic Sciences" AND AFF:"Botucatu")`)}`,
  });
}

export async function searchUnespFctEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_fct_epmc',
    idPrefix: 'unesp_fct_epmc',
    sourceRepo: 'UNESP FCT',
    defaultJournal: 'UNESP FCT / Europe PMC',
    defaultDesc: 'Estudos da Faculdade de Ciências e Tecnologia (FCT-UNESP Presidente Prudente).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FCT" AND AFF:"Presidente Prudente")`)}`,
  });
}

export async function searchFatecBotucatuEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_botucatu_epmc',
    idPrefix: 'fatec_botucatu_epmc',
    sourceRepo: 'FATEC Botucatu',
    defaultJournal: 'FATEC Botucatu / Europe PMC',
    defaultDesc: 'Produção tecnológica afiliada à FATEC Botucatu (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FATEC" AND AFF:"Botucatu")`)}`,
  });
}

export async function searchUspEsalqPiracicabaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usp_esalq_piracicaba_epmc',
    idPrefix: 'usp_esalq_piracicaba_epmc',
    sourceRepo: 'USP ESALQ',
    defaultJournal: 'USP ESALQ / Europe PMC',
    defaultDesc: 'Artigos da Escola Superior de Agricultura Luiz de Queiroz (ESALQ-USP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"ESALQ" AND AFF:"Piracicaba")`)}`,
  });
}

export async function searchUspCenaPiracicabaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usp_cena_piracicaba_epmc',
    idPrefix: 'usp_cena_piracicaba_epmc',
    sourceRepo: 'USP CENA',
    defaultJournal: 'USP CENA / Europe PMC',
    defaultDesc: 'Pesquisas do Centro de Energia Nuclear na Agricultura (CENA-USP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"CENA" AND AFF:"Piracicaba")`)}`,
  });
}

export async function searchFopUnicampEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fop_unicamp_epmc',
    idPrefix: 'fop_unicamp_epmc',
    sourceRepo: 'FOP UNICAMP',
    defaultJournal: 'FOP-UNICAMP / Europe PMC',
    defaultDesc: 'Publicações da Faculdade de Odontologia de Piracicaba (FOP-UNICAMP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Piracicaba Dental School" OR AFF:"FOP-UNICAMP")`)}`,
  });
}

export async function searchPuccampEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/puccamp_epmc',
    idPrefix: 'puccamp_epmc',
    sourceRepo: 'PUC-Campinas',
    defaultJournal: 'PUC-Campinas / Europe PMC',
    defaultDesc: 'Artigos afiliados à Pontifícia Universidade Católica de Campinas.',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"PUC-Campinas" OR AFF:"Pontificia Universidade Catolica de Campinas")`)}`,
  });
}

export async function searchUnimepPiracicabaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unimep_piracicaba_epmc',
    idPrefix: 'unimep_piracicaba_epmc',
    sourceRepo: 'UNIMEP',
    defaultJournal: 'UNIMEP / Europe PMC',
    defaultDesc: 'Publicações da Universidade Metodista de Piracicaba (UNIMEP/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNIMEP" OR AFF:"Metodista de Piracicaba")`)}`,
  });
}

export async function searchSlmandicCampinasEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/slmandic_campinas_epmc',
    idPrefix: 'slmandic_campinas_epmc',
    sourceRepo: 'SLMandic',
    defaultJournal: 'São Leopoldo Mandic / Europe PMC',
    defaultDesc: 'Artigos da Faculdade São Leopoldo Mandic (Campinas/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Sao Leopoldo Mandic" AND AFF:"Campinas")`)}`,
  });
}

export async function searchItalCampinasEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ital_campinas_epmc',
    idPrefix: 'ital_campinas_epmc',
    sourceRepo: 'ITAL Campinas',
    defaultJournal: 'ITAL / Europe PMC',
    defaultDesc: 'Pesquisas do Instituto de Tecnologia de Alimentos (ITAL/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Instituto de Tecnologia de Alimentos" AND AFF:"Campinas")`)}`,
  });
}

export async function searchEmbrapaMeioAmbEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/embrapa_meio_amb_epmc',
    idPrefix: 'embrapa_meio_amb_epmc',
    sourceRepo: 'Embrapa Meio Ambiente',
    defaultJournal: 'Embrapa Meio Ambiente / Europe PMC',
    defaultDesc: 'Estudos da Embrapa Meio Ambiente (Jaguariúna/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Embrapa Meio Ambiente")`)}`,
  });
}

export async function searchUsfOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/usf_oasisbr',
    idPrefix: 'usf_oasisbr',
    sourceRepo: 'USF — Universidade São Francisco',
    defaultJournal: 'USF / OASISBR',
    defaultDesc: 'Dissertações, teses e artigos da Universidade São Francisco (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(`${q} institution:"USF"`)}`,
  });
}

export async function searchUnisantosOasisbr(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unisantos_oasisbr',
    idPrefix: 'unisantos_oasisbr',
    sourceRepo: 'UNISANTOS',
    defaultJournal: 'UNISANTOS / OASISBR',
    defaultDesc: 'Produção científica e jurídica da Universidade Católica de Santos (SP).',
    defaultLanguage: 'pt-BR',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://oasisbr.ibict.br/vufind/Search/Results?lookfor=${encodeURIComponent(`${q} institution:"UNISANTOS"`)}`,
  });
}

// ── WAVE 92: Faculdades UNESP (Araraquara/Botucatu/Bauru/Assis/Rio Claro), Noroeste SP via Europe PMC, CNPEM, IAC, FMJ & IFSP Campinas ──
export async function searchUnespFcfarEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_fcfar_epmc',
    idPrefix: 'unesp_fcfar_epmc',
    sourceRepo: 'UNESP FCFAr',
    defaultJournal: 'UNESP FCFAr / Europe PMC',
    defaultDesc: 'Pesquisas da Faculdade de Ciências Farmacêuticas (FCFAr-UNESP Araraquara).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FCFAR" OR (AFF:"Pharmaceutical Sciences" AND AFF:"Araraquara"))`)}`,
  });
}

export async function searchUnespFoarEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_foar_epmc',
    idPrefix: 'unesp_foar_epmc',
    sourceRepo: 'UNESP FOAr',
    defaultJournal: 'UNESP FOAr / Europe PMC',
    defaultDesc: 'Publicações da Faculdade de Odontologia de Araraquara (FOAr-UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FOAr" OR (AFF:"Araraquara School of Dentistry"))`)}`,
  });
}

export async function searchUnespIqAraraquaraEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_iq_araraquara_epmc',
    idPrefix: 'unesp_iq_araraquara_epmc',
    sourceRepo: 'UNESP IQ Araraquara',
    defaultJournal: 'UNESP IQAr / Europe PMC',
    defaultDesc: 'Artigos do Instituto de Química de Araraquara (IQ-UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Institute of Chemistry" AND AFF:"Araraquara")`)}`,
  });
}

export async function searchUnespAraraquaraBioEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_araraquara_bio_epmc',
    idPrefix: 'unesp_araraquara_bio_epmc',
    sourceRepo: 'UNESP Bioquímica',
    defaultJournal: 'UNESP Araraquara / Europe PMC',
    defaultDesc: 'Estudos de bioquímica e biotecnologia da UNESP Araraquara.',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Biochemistry" AND AFF:"Araraquara" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUnespFmbBotucatuEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_fmb_botucatu_epmc',
    idPrefix: 'unesp_fmb_botucatu_epmc',
    sourceRepo: 'UNESP FMB',
    defaultJournal: 'UNESP FMB / Europe PMC',
    defaultDesc: 'Artigos da Faculdade de Medicina de Botucatu (FMB-UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FMB" AND AFF:"Botucatu")`)}`,
  });
}

export async function searchUnespFebBauruEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_feb_bauru_epmc',
    idPrefix: 'unesp_feb_bauru_epmc',
    sourceRepo: 'UNESP FEB',
    defaultJournal: 'UNESP FEB Bauru / Europe PMC',
    defaultDesc: 'Pesquisas da Faculdade de Engenharia de Bauru (FEB-UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FEB" AND AFF:"Bauru" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUnespFclAssisEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_fcl_assis_epmc',
    idPrefix: 'unesp_fcl_assis_epmc',
    sourceRepo: 'UNESP FCL Assis',
    defaultJournal: 'UNESP FCL Assis / Europe PMC',
    defaultDesc: 'Produção científica da Faculdade de Ciências e Letras de Assis (FCL-UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FCL" AND AFF:"Assis" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUnespIbRcEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_ib_rc_epmc',
    idPrefix: 'unesp_ib_rc_epmc',
    sourceRepo: 'UNESP IB Rio Claro',
    defaultJournal: 'UNESP IB Rio Claro / Europe PMC',
    defaultDesc: 'Publicações do Instituto de Biociências de Rio Claro (IB-UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Biosciences" AND AFF:"Rio Claro" AND AFF:"UNESP")`)}`,
  });
}

export async function searchUnespIgceRcEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_igce_rc_epmc',
    idPrefix: 'unesp_igce_rc_epmc',
    sourceRepo: 'UNESP IGCE',
    defaultJournal: 'UNESP IGCE Rio Claro / Europe PMC',
    defaultDesc: 'Artigos do Instituto de Geociências e Ciências Exatas (IGCE-UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"IGCE" AND AFF:"Rio Claro")`)}`,
  });
}

export async function searchFamerpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/famerp_epmc',
    idPrefix: 'famerp_epmc',
    sourceRepo: 'FAMERP SJRP',
    defaultJournal: 'FAMERP / Europe PMC',
    defaultDesc: 'Publicações biomédicas da Faculdade de Medicina de São José do Rio Preto.',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FAMERP" AND AFF:"Rio Preto")`)}`,
  });
}

export async function searchFaceresEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/faceres_epmc',
    idPrefix: 'faceres_epmc',
    sourceRepo: 'FACERES SJRP',
    defaultJournal: 'FACERES / Europe PMC',
    defaultDesc: 'Artigos médicos da Faculdade de Medicina FACERES (SJRP/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FACERES" AND AFF:"Rio Preto")`)}`,
  });
}

export async function searchUnirpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unirp_epmc',
    idPrefix: 'unirp_epmc',
    sourceRepo: 'UNIRP SJRP',
    defaultJournal: 'UNIRP / Europe PMC',
    defaultDesc: 'Produção acadêmica do Centro Universitário de Rio Preto (UNIRP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNIRP" AND AFF:"Rio Preto")`)}`,
  });
}

export async function searchUnifebEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifeb_epmc',
    idPrefix: 'unifeb_epmc',
    sourceRepo: 'UNIFEB Barretos',
    defaultJournal: 'UNIFEB / Europe PMC',
    defaultDesc: 'Publicações científicas do UNIFEB (Barretos/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNIFEB" AND AFF:"Barretos")`)}`,
  });
}

export async function searchUniaraEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/uniara_epmc',
    idPrefix: 'uniara_epmc',
    sourceRepo: 'UNIARA',
    defaultJournal: 'UNIARA / Europe PMC',
    defaultDesc: 'Artigos biomédicos e odontológicos da Universidade de Araraquara.',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNIARA" AND AFF:"Araraquara")`)}`,
  });
}

export async function searchUnifafibeBebEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unifafibe_beb_epmc',
    idPrefix: 'unifafibe_beb_epmc',
    sourceRepo: 'UNIFAFIBE',
    defaultJournal: 'UNIFAFIBE / Europe PMC',
    defaultDesc: 'Pesquisas do Centro Universitário UNIFAFIBE (Bebedouro/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNIFAFIBE" AND AFF:"Bebedouro")`)}`,
  });
}

export async function searchCentroOncoRpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/centro_onco_rp_epmc',
    idPrefix: 'centro_onco_rp_epmc',
    sourceRepo: 'Oncologia RP',
    defaultJournal: 'InORP / Europe PMC',
    defaultDesc: 'Estudos oncológicos afiliados a centros de Ribeirão Preto (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"InORP" OR (AFF:"Oncologia" AND AFF:"Ribeirao Preto"))`)}`,
  });
}

export async function searchCnpemCampinasEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/cnpem_campinas_epmc',
    idPrefix: 'cnpem_campinas_epmc',
    sourceRepo: 'CNPEM Campinas',
    defaultJournal: 'CNPEM / Europe PMC',
    defaultDesc: 'Pesquisas do Centro Nacional de Pesquisa em Energia e Materiais (CNPEM).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"CNPEM" AND AFF:"Campinas")`)}`,
  });
}

export async function searchIacCampinasEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/iac_campinas_epmc',
    idPrefix: 'iac_campinas_epmc',
    sourceRepo: 'IAC Campinas',
    defaultJournal: 'IAC / Europe PMC',
    defaultDesc: 'Publicações agrícolas do Instituto Agronômico de Campinas (IAC/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Instituto Agronomico" AND AFF:"Campinas")`)}`,
  });
}

export async function searchFmjJundiaiEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fmj_jundiai_epmc',
    idPrefix: 'fmj_jundiai_epmc',
    sourceRepo: 'FMJ Jundiaí',
    defaultJournal: 'FMJ / Europe PMC',
    defaultDesc: 'Artigos clínicos da Faculdade de Medicina de Jundiaí (FMJ/SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Faculdade de Medicina de Jundiai")`)}`,
  });
}

export async function searchIfspCampinasEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ifsp_campinas_epmc',
    idPrefix: 'ifsp_campinas_epmc',
    sourceRepo: 'IFSP Campinas',
    defaultJournal: 'IFSP Campinas / Europe PMC',
    defaultDesc: 'Produção científica do IFSP Câmpus Campinas (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"IFSP" AND AFF:"Campinas")`)}`,
  });
}

export async function searchHrPrudenteEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hr_prudente_epmc',
    idPrefix: 'hr_prudente_epmc',
    sourceRepo: 'HRPP Presidente Prudente',
    defaultJournal: 'HRPP Presidente Prudente / Europe PMC',
    defaultDesc: 'Produção clínica e científica do Hospital Regional de Presidente Prudente (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Hospital Regional de Presidente Prudente")`)}`,
  });
}

export async function searchUnipBauruEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unip_bauru_epmc',
    idPrefix: 'unip_bauru_epmc',
    sourceRepo: 'UNIP Bauru',
    defaultJournal: 'UNIP Bauru / Europe PMC',
    defaultDesc: 'Produção científica da Universidade Paulista (UNIP), Câmpus Bauru (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Universidade Paulista" AND AFF:"Bauru")`)}`,
  });
}

export async function searchUnipCampinasEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unip_campinas_epmc',
    idPrefix: 'unip_campinas_epmc',
    sourceRepo: 'UNIP Campinas',
    defaultJournal: 'UNIP Campinas / Europe PMC',
    defaultDesc: 'Produção científica da Universidade Paulista (UNIP), Câmpus Campinas (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNIP" AND AFF:"Campinas")`)}`,
  });
}

export async function searchUnipSorocabaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unip_sorocaba_epmc',
    idPrefix: 'unip_sorocaba_epmc',
    sourceRepo: 'UNIP Sorocaba',
    defaultJournal: 'UNIP Sorocaba / Europe PMC',
    defaultDesc: 'Produção científica da Universidade Paulista (UNIP), Câmpus Sorocaba (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNIP" AND AFF:"Sorocaba")`)}`,
  });
}

export async function searchImesCatanduvaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/imes_catanduva_epmc',
    idPrefix: 'imes_catanduva_epmc',
    sourceRepo: 'IMES Catanduva',
    defaultJournal: 'IMES Catanduva / Europe PMC',
    defaultDesc: 'Produção científica do Instituto Municipal de Ensino Superior de Catanduva (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"IMES" AND AFF:"Catanduva")`)}`,
  });
}

export async function searchBeneficenciaRpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/beneficencia_rp_epmc',
    idPrefix: 'beneficencia_rp_epmc',
    sourceRepo: 'Beneficência Portuguesa RP',
    defaultJournal: 'Beneficência Portuguesa RP / Europe PMC',
    defaultDesc: 'Produção clínica da Beneficência Portuguesa de Ribeirão Preto (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Beneficencia Portuguesa" AND AFF:"Ribeirao Preto")`)}`,
  });
}

export async function searchUnespFoaAracatubaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_foa_aracatuba_epmc',
    idPrefix: 'unesp_foa_aracatuba_epmc',
    sourceRepo: 'UNESP FOA Araçatuba',
    defaultJournal: 'UNESP FOA Araçatuba / Europe PMC',
    defaultDesc: 'Produção odontológica da Faculdade de Odontologia de Araçatuba (UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNESP" AND AFF:"Aracatuba" AND AFF:"Dental")`)}`,
  });
}

export async function searchUnespFmvaAracatubaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_fmva_aracatuba_epmc',
    idPrefix: 'unesp_fmva_aracatuba_epmc',
    sourceRepo: 'UNESP FMVA Araçatuba',
    defaultJournal: 'UNESP FMVA Araçatuba / Europe PMC',
    defaultDesc: 'Produção em medicina veterinária da UNESP Araçatuba (FMVA).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNESP" AND AFF:"Aracatuba" AND AFF:"Veterinary")`)}`,
  });
}

export async function searchUnespFcBauruEfEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_fc_bauru_ef_epmc',
    idPrefix: 'unesp_fc_bauru_ef_epmc',
    sourceRepo: 'UNESP FC Educação Física Bauru',
    defaultJournal: 'UNESP FC Bauru / Europe PMC',
    defaultDesc: 'Produção científica em educação física da Faculdade de Ciências da UNESP Bauru.',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNESP" AND AFF:"Bauru" AND AFF:"Physical Education")`)}`,
  });
}

export async function searchUnespMariliaFfcEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_marilia_ffc_epmc',
    idPrefix: 'unesp_marilia_ffc_epmc',
    sourceRepo: 'UNESP FFC Marília',
    defaultJournal: 'UNESP FFC Marília / Europe PMC',
    defaultDesc: 'Produção científica da Faculdade de Filosofia e Ciências da UNESP Marília.',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNESP" AND AFF:"Marilia" AND AFF:"Philosophy")`)}`,
  });
}

export async function searchUnespIctSjcEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_ict_sjc_epmc',
    idPrefix: 'unesp_ict_sjc_epmc',
    sourceRepo: 'UNESP ICT SJC',
    defaultJournal: 'UNESP ICT SJC / Europe PMC',
    defaultDesc: 'Produção odontológica do Instituto de Ciência e Tecnologia da UNESP São José dos Campos.',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNESP" AND AFF:"Sao Jose dos Campos" AND AFF:"Dental")`)}`,
  });
}

export async function searchUnespIctsSorocabaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unesp_icts_sorocaba_epmc',
    idPrefix: 'unesp_icts_sorocaba_epmc',
    sourceRepo: 'UNESP ICTS Sorocaba',
    defaultJournal: 'UNESP ICTS Sorocaba / Europe PMC',
    defaultDesc: 'Produção científica do Instituto de Ciência e Tecnologia de Sorocaba (UNESP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNESP" AND AFF:"Sorocaba" AND AFF:"ICTS")`)}`,
  });
}

export async function searchUnimedPiracicabaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unimed_piracicaba_epmc',
    idPrefix: 'unimed_piracicaba_epmc',
    sourceRepo: 'Unimed Piracicaba',
    defaultJournal: 'Unimed Piracicaba / Europe PMC',
    defaultDesc: 'Produção clínica do Hospital Unimed Piracicaba (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Unimed" AND AFF:"Piracicaba")`)}`,
  });
}

export async function searchFatecJaboticabalEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/fatec_jaboticabal_epmc',
    idPrefix: 'fatec_jaboticabal_epmc',
    sourceRepo: 'FATEC Jaboticabal',
    defaultJournal: 'FATEC Jaboticabal / Europe PMC',
    defaultDesc: 'Produção científica da FATEC Nilo de Stéfani (Jaboticabal, SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"FATEC" AND AFF:"Jaboticabal")`)}`,
  });
}

export async function searchUfscarSorocabaEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufscar_sorocaba_epmc',
    idPrefix: 'ufscar_sorocaba_epmc',
    sourceRepo: 'UFSCar Sorocaba',
    defaultJournal: 'UFSCar Sorocaba / Europe PMC',
    defaultDesc: 'Produção científica da UFSCar Câmpus Sorocaba (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UFSCar" AND AFF:"Sorocaba")`)}`,
  });
}

export async function searchUfscarArarasEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/ufscar_araras_epmc',
    idPrefix: 'ufscar_araras_epmc',
    sourceRepo: 'UFSCar Araras',
    defaultJournal: 'UFSCar Araras / Europe PMC',
    defaultDesc: 'Produção científica da UFSCar Câmpus Araras (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UFSCar" AND AFF:"Araras")`)}`,
  });
}

export async function searchHemocentroUnicampEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hemocentro_unicamp_epmc',
    idPrefix: 'hemocentro_unicamp_epmc',
    sourceRepo: 'Hemocentro UNICAMP',
    defaultJournal: 'Hemocentro UNICAMP / Europe PMC',
    defaultDesc: 'Produção em hematologia e hemoterapia do Hemocentro da UNICAMP (Campinas, SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Hemocentro" AND AFF:"UNICAMP")`)}`,
  });
}

export async function searchHcUnicampEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/hc_unicamp_epmc',
    idPrefix: 'hc_unicamp_epmc',
    sourceRepo: 'HC UNICAMP',
    defaultJournal: 'HC UNICAMP / Europe PMC',
    defaultDesc: 'Produção clínica do Hospital de Clínicas da UNICAMP (Campinas, SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Hospital de Clinicas" AND AFF:"UNICAMP")`)}`,
  });
}

export async function searchHucPucCampinasEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/huc_puc_campinas_epmc',
    idPrefix: 'huc_puc_campinas_epmc',
    sourceRepo: 'Hospital PUC-Campinas',
    defaultJournal: 'Hospital PUC-Campinas / Europe PMC',
    defaultDesc: 'Produção clínica do Hospital Universitário da PUC-Campinas (SP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"Hospital" AND AFF:"PUC-Campinas")`)}`,
  });
}

export async function searchUnaspSpEpmc(params: RepoSearchParams): Promise<RepoSearchResult> {
  return searchGenericProxyRepo(params, {
    endpoint: '/api/repos/unasp_sp_epmc',
    idPrefix: 'unasp_sp_epmc',
    sourceRepo: 'UNASP',
    defaultJournal: 'UNASP / Europe PMC',
    defaultDesc: 'Produção científica do Centro Universitário Adventista de São Paulo (UNASP).',
    defaultLanguage: 'en',
    defaultType: 'cientifico',
    portalUrlBuilder: (q) => `https://europepmc.org/search?query=${encodeURIComponent(`(${q}) AND (AFF:"UNASP")`)}`,
  });
}

export interface StreamingUnifiedChunk {
  items: Article[];
  totalCount: number;
  completedRepos: string[];
  totalRepos: number;
  done: boolean;
}

/**
 * WAD.08.1AY.01: Real-Time Unified Multi-Repository Streaming Search
 * Queries ALL enabled repository search engines concurrently and emits deduplicated
 * results progressively as each engine finishes.
 */
export async function searchAllActiveReposStreaming(
  params: RepoSearchParams,
  enabledModes: DataSourceMode[],
  onChunk: (chunk: StreamingUnifiedChunk) => void,
  shouldCancel?: () => boolean,
): Promise<StreamingUnifiedChunk> {
  const maxPerRepo = params.perPage || 5;

  const runnerMap: Partial<Record<DataSourceMode, { label: string; fn: () => Promise<RepoSearchResult> }>> = {
    scholar: {
      label: 'Google Acadêmico',
      fn: () => searchGoogleScholarIntegrated({ ...params, page: 1, perPage: maxPerRepo }),
    },
    scielo: {
      label: 'SciELO',
      fn: () => searchScieloArticles({ ...params, page: 1, perPage: maxPerRepo }),
    },
    global: {
      label: 'OpenAlex',
      fn: () => searchGlobalScholarWorks({ ...params, scope: params.scope ?? 'all', page: 1, perPage: maxPerRepo }),
    },
    epmc: {
      label: 'Europe PMC',
      fn: () => searchEuropePmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    doaj: {
      label: 'DOAJ',
      fn: () => searchDoajArticles({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    crossref: {
      label: 'Crossref',
      fn: () => searchCrossrefWorks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    arxiv: {
      label: 'arXiv',
      fn: () => searchArxivPapers({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo: {
      label: 'Zenodo',
      fn: () => searchZenodoRecords({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    plos: {
      label: 'PLOS',
      fn: () => searchPlosArticles({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal: {
      label: 'HAL',
      fn: () => searchHalArchives({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    pubmed: {
      label: 'PubMed',
      fn: () => searchPubMedArticles({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bdtd: {
      label: 'BDTD Brasil',
      fn: () => searchBdtdTheses({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openaire: {
      label: 'OpenAIRE',
      fn: () => searchOpenAirePublications({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    eric: {
      label: 'ERIC',
      fn: () => searchEricArticles({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    datacite: {
      label: 'DataCite',
      fn: () => searchDataciteWorks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    osf: {
      label: 'OSF Preprints',
      fn: () => searchOsfPreprints({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    lareferencia: {
      label: 'LA Referencia',
      fn: () => searchLaReferenciaWorks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    biorxiv: {
      label: 'bioRxiv/medRxiv',
      fn: () => searchBiorxivPreprints({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    elife: {
      label: 'eLife',
      fn: () => searchElifeArticles({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    clinicaltrials: {
      label: 'ClinicalTrials.gov',
      fn: () => searchClinicalTrialsStudies({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa: {
      label: 'NASA NTRS',
      fn: () => searchNasaNtrsWorks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    worldbank: {
      label: 'Banco Mundial',
      fn: () => searchWorldBankPapers({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dryad: {
      label: 'Dryad',
      fn: () => searchDryadDatasets({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    pmc: {
      label: 'PubMed Central',
      fn: () => searchPmcFullText({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ncbibooks: {
      label: 'NCBI Bookshelf',
      fn: () => searchNcbiBookshelf({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    harvard: {
      label: 'Harvard Dataverse',
      fn: () => searchHarvardDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gbif: {
      label: 'GBIF Literature',
      fn: () => searchGbifLiterature({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    chembl: {
      label: 'ChEMBL',
      fn: () => searchChemblDocuments({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    undl: {
      label: 'ONU',
      fn: () => searchUnDigitalLibrary({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    mitdspace: {
      label: 'MIT DSpace',
      fn: () => searchMitDspace({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    osti: {
      label: 'OSTI.gov',
      fn: () => searchOstiRecords({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usgs: {
      label: 'USGS',
      fn: () => searchUsgsPublications({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    biostudies: {
      label: 'BioStudies',
      fn: () => searchBioStudies({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    medlineplus: {
      label: 'MedlinePlus',
      fn: () => searchMedlinePlusTopics({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    crossrefbooks: {
      label: 'Crossref Livros',
      fn: () => searchCrossrefBooks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    inspirehep: {
      label: 'INSPIRE-HEP',
      fn: () => searchInspireHep({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cinii: {
      label: 'CiNii Research',
      fn: () => searchCiniiWorks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    jstage: {
      label: 'J-STAGE',
      fn: () => searchJstageArticles({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cepal: {
      label: 'CEPAL / ONU',
      fn: () => searchCepalWorks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp: {
      label: 'UNESP Repositório',
      fn: () => searchUnespRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nber: {
      label: 'NBER',
      fn: () => searchNberPapers({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    caltechdata: {
      label: 'CaltechDATA',
      fn: () => searchCaltechData({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    b2share: {
      label: 'EUDAT B2SHARE',
      fn: () => searchB2ShareRecords({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufmg: {
      label: 'UFMG Repositório',
      fn: () => searchUfmgRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufba: {
      label: 'UFBA Repositório',
      fn: () => searchUfbaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ipea: {
      label: 'IPEA',
      fn: () => searchIpeaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    conicet: {
      label: 'CONICET Digital',
      fn: () => searchConicetDigital({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    borealis: {
      label: 'Borealis',
      fn: () => searchBorealisDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dataversenl: {
      label: 'DataverseNL',
      fn: () => searchDataverseNl({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    heidata: {
      label: 'heiDATA',
      fn: () => searchHeiData({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    tuwien: {
      label: 'TU Wien Data',
      fn: () => searchTuWienData({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uporto: {
      label: 'UPorto',
      fn: () => searchUportoRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cernopendata: {
      label: 'CERN Open Data',
      fn: () => searchCernOpenData({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufrj: {
      label: 'UFRJ Pantheon',
      fn: () => searchUfrjPantheon({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufu: {
      label: 'UFU Repositório',
      fn: () => searchUfuRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufla: {
      label: 'UFLA Repositório',
      fn: () => searchUflaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufes: {
      label: 'UFES Repositório',
      fn: () => searchUfesRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniandes: {
      label: 'Uniandes Séneca',
      fn: () => searchUniandesRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    pucp: {
      label: 'PUCP Repositório',
      fn: () => searchPucpRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    northwestern: {
      label: 'Northwestern Prism',
      fn: () => searchNorthwesternPrism({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nyu: {
      label: 'NYU UltraViolet',
      fn: () => searchNyuUltraViolet({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ulisboa: {
      label: 'ULisboa',
      fn: () => searchUlisboaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    upv: {
      label: 'UPV RiuNet',
      fn: () => searchUpvRiuNet({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    iscte: {
      label: 'ISCTE-IUL',
      fn: () => searchIscteRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufscar: {
      label: 'UFSCar Repositório',
      fn: () => searchUfscarRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufjf: {
      label: 'UFJF Repositório',
      fn: () => searchUfjfRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udelar: {
      label: 'UdelaR Colibrí',
      fn: () => searchUdelarColibri({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    csuc: {
      label: 'CORA / CSUC',
      fn: () => searchCsucDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    qdr: {
      label: 'QDR Syracuse',
      fn: () => searchQdrSyracuse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    tugraz: {
      label: 'TU Graz',
      fn: () => searchTuGrazRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fau: {
      label: 'FAU OPEN',
      fn: () => searchFauOpenRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufam: {
      label: 'UFAM TEDE',
      fn: () => searchUfamRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufms: {
      label: 'UFMS Repositório',
      fn: () => searchUfmsRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufpa: {
      label: 'UFPA Repositório',
      fn: () => searchUfpaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    furg: {
      label: 'FURG Repositório',
      fn: () => searchFurgRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    darus: {
      label: 'DaRUS',
      fn: () => searchDarusStuttgart({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dataverseno: {
      label: 'DataverseNO',
      fn: () => searchDataverseNo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unimi: {
      label: 'UniMi Dataverse',
      fn: () => searchUnimiDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufv: {
      label: 'UFV Locus',
      fn: () => searchUfvLocus({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    rcaap: {
      label: 'RCAAP Comum',
      fn: () => searchRcaapComum({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uac: {
      label: 'UAc Repositório',
      fn: () => searchUacRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    utad: {
      label: 'UTAD Repositório',
      fn: () => searchUtadRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    osu: {
      label: 'Ohio State Knowledge Bank',
      fn: () => searchOsuKnowledgeBank({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uva: {
      label: 'UVA LibraData',
      fn: () => searchUvaLibraData({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    aussda: {
      label: 'AUSSDA',
      fn: () => searchAussdaArchive({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fzjuelich: {
      label: 'Jülich DATA',
      fn: () => searchFzJuelichData({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    crossda: {
      label: 'CROSSDA',
      fn: () => searchCrossdaArchive({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    pku: {
      label: 'PKU Open Data',
      fn: () => searchPkuOpenData({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifmg: {
      label: 'IFMG Repositório',
      fn: () => searchIfmgRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ipl: {
      label: 'IPL Repositório',
      fn: () => searchIplRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ipb: {
      label: 'IPB Biblioteca Digital',
      fn: () => searchIpbRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    okr: {
      label: 'Open Knowledge Repository',
      fn: () => searchOkrRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uottawa: {
      label: 'uO Research',
      fn: () => searchUottawaResearch({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    auckland: {
      label: 'ResearchSpace Auckland',
      fn: () => searchAucklandResearch({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ub: {
      label: 'Dipòsit UB',
      fn: () => searchUbDiposit({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    us: {
      label: 'idUS Sevilla',
      fn: () => searchUsIdus({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    asu: {
      label: 'ASU Dataverse',
      fn: () => searchAsuDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fiu: {
      label: 'FIU Dataverse',
      fn: () => searchFiuDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    penn: {
      label: 'Penn ScholarlyCommons',
      fn: () => searchPennCommons({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    vt: {
      label: 'VTechWorks',
      fn: () => searchVTechWorks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udel: {
      label: 'UD Dataverse',
      fn: () => searchUdelDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nus: {
      label: 'ScholarBank@NUS',
      fn: () => searchNusScholarBank({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    upza: {
      label: 'UPSpace Pretoria',
      fn: () => searchUpPretoria({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dut: {
      label: 'OpenScholar DUT',
      fn: () => searchDutOpenScholar({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uibadan: {
      label: 'UI Repository',
      fn: () => searchUiIbadan({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifba: {
      label: 'IFBA Repositório',
      fn: () => searchIfbaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufca: {
      label: 'UFCA Repositório',
      fn: () => searchUfcaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ismt: {
      label: 'ISMT Repositório',
      fn: () => searchIsmtRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    yale: {
      label: 'Yale Dataverse',
      fn: () => searchYaleDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dartmouth: {
      label: 'Dartmouth Dataverse',
      fn: () => searchDartmouthDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uoregon: {
      label: 'Scholars\' Bank Oregon',
      fn: () => searchUoregonBank({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unbca: {
      label: 'UNB Dataverse',
      fn: () => searchUnbCaDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gupea: {
      label: 'GUPEA Gothenburg',
      fn: () => searchGupeaGothenburg({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucp: {
      label: 'UCP Repositório',
      fn: () => searchUcpRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ualg: {
      label: 'Sapientia UAlg',
      fn: () => searchUalgSapientia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    utppa: {
      label: 'RIDDA2 UTP',
      fn: () => searchUtpPanama({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unipampa: {
      label: 'UNIPAMPA Repositório',
      fn: () => searchUnipampaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unila: {
      label: 'UNILA DSpace',
      fn: () => searchUnilaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    adelaide: {
      label: 'Adelaide Digital Library',
      fn: () => searchAdelaideLibrary({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    umass: {
      label: 'ScholarWorks@UMass',
      fn: () => searchUmassScholarWorks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    wisc: {
      label: 'MINDS@UW',
      fn: () => searchWisconsinMinds({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucd: {
      label: 'UCD Research Repository',
      fn: () => searchUcdRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucc: {
      label: 'CORA Cork',
      fn: () => searchUccCora({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    manitoba: {
      label: 'MSpace Manitoba',
      fn: () => searchManitobaMspace({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uwc: {
      label: 'UWC ETD',
      fn: () => searchUwcEtd({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uma: {
      label: 'DigitUMa Madeira',
      fn: () => searchUmaDigituma({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ipcb: {
      label: 'IPCB Repositório',
      fn: () => searchIpcbRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifb: {
      label: 'IFB Repositório',
      fn: () => searchIfbRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    umn: {
      label: 'Digital Conservancy Minnesota',
      fn: () => searchUmnConservancy({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    iuindy: {
      label: 'IU Indianapolis ScholarWorks',
      fn: () => searchIuIndyScholarWorks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    comillas: {
      label: 'Comillas Repositório',
      fn: () => searchComillasRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udspace: {
      label: 'UDSpace Delaware',
      fn: () => searchUdSpaceRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    temple: {
      label: 'Temple ScholarShare',
      fn: () => searchTempleScholarShare({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    tudortmund: {
      label: 'Eldorado TU Dortmund',
      fn: () => searchTuDortmundEldorado({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gmu: {
      label: 'Mason Dataverse',
      fn: () => searchGmuDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ipbeja: {
      label: 'IPBeja Repositório',
      fn: () => searchIpbejaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufersa: {
      label: 'UFERSA Repositório',
      fn: () => searchUfersaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uepg: {
      label: 'RI UEPG',
      fn: () => searchUepgRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsc: {
      label: 'IFSC Repositório',
      fn: () => searchIfscRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifce: {
      label: 'IFCE Repositório',
      fn: () => searchIfceRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dansarch: {
      label: 'DANS Archaeology',
      fn: () => searchDansArchaeology({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dansssh: {
      label: 'DANS Social Sciences',
      fn: () => searchDansSsh({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    danslife: {
      label: 'DANS Life Sciences',
      fn: () => searchDansLifeSciences({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dansphys: {
      label: 'DANS Physical & Tech',
      fn: () => searchDansPhysicalTech({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    mainz: {
      label: 'Gutenberg Open Science',
      fn: () => searchMainzOpenScience({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    giessen: {
      label: 'JLUpub Giessen',
      fn: () => searchGiessenJlupub({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ipv: {
      label: 'IPV Repositório',
      fn: () => searchIpvRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    pucpdatos: {
      label: 'PUCP Datos',
      fn: () => searchPucpDatos({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifap: {
      label: 'IFAP Repositório',
      fn: () => searchIfapRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifms: {
      label: 'IFMS Repositório',
      fn: () => searchIfmsRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unibas: {
      label: 'edoc.unibas.ch',
      fn: () => searchUnibasEdoc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    upc: {
      label: 'UPCommons UPC',
      fn: () => searchUpcCommons({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucalgary: {
      label: 'PRISM UCalgary',
      fn: () => searchUcalgaryPrism({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    wits: {
      label: 'WIReDSpace Wits',
      fn: () => searchWitsWiredspace({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dalhousie: {
      label: 'DalSpace Dalhousie',
      fn: () => searchDalhousieDalspace({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    javeriana: {
      label: 'Javeriana Repositório',
      fn: () => searchJaverianaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    upf: {
      label: 'e-Repositori UPF',
      fn: () => searchUpfRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uv: {
      label: 'RODERIC Valencia',
      fn: () => searchUvRoderic({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    aut: {
      label: 'Tuwhera AUT',
      fn: () => searchAutTuwhera({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    mak: {
      label: 'MakIR Makerere',
      fn: () => searchMakIr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    repod: {
      label: 'RepOD ICM',
      fn: () => searchRepodIcm({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fiocruz: {
      label: 'Arca Dados Fiocruz',
      fn: () => searchFiocruzArcaDados({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udea: {
      label: 'Biblioteca Digital UdeA',
      fn: () => searchUdeaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usil: {
      label: 'Repositorio USIL',
      fn: () => searchUsilRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udl: {
      label: 'Repositori UdL',
      fn: () => searchUdlRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    upna: {
      label: 'Academica-e UPNA',
      fn: () => searchUpnaAcademica({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ual: {
      label: 'Repositorio UAL',
      fn: () => searchUalRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ujaen: {
      label: 'RUJA Jaén',
      fn: () => searchUjaenRuja({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifro: {
      label: 'IFRO Repositório',
      fn: () => searchIfroRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ubu: {
      label: 'RIUBU Burgos',
      fn: () => searchUbuRiubu({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifpe: {
      label: 'IFPE Repositório',
      fn: () => searchIfpeRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucla: {
      label: 'UCLA Dataverse',
      fn: () => searchUclaDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    redu: {
      label: 'REDU Unicamp',
      fn: () => searchReduUnicamp({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    icarda: {
      label: 'CGIAR MEL Data',
      fn: () => searchCgiarMelData({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    jagiellonian: {
      label: 'RUJ Jagiellonian',
      fn: () => searchJagiellonianRuj({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uce: {
      label: 'UCE DSpace',
      fn: () => searchUceEcuador({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bu: {
      label: 'OpenBU Boston Univ.',
      fn: () => searchBostonOpenBu({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucuenca: {
      label: 'UCuenca DSpace',
      fn: () => searchUcuencaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    espol: {
      label: 'ESPOL DSpace',
      fn: () => searchEspolRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bilkent: {
      label: 'Bilkent Repository',
      fn: () => searchBilkentRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    konstanz: {
      label: 'KOPS Konstanz',
      fn: () => searchKonstanzKops({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    quqa: {
      label: 'QSpace Qatar Univ.',
      fn: () => searchQatarQspace({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    huberlin: {
      label: 'edoc HU-Berlin',
      fn: () => searchHuBerlinEdoc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    elte: {
      label: 'ELTE EDIT',
      fn: () => searchElteEdit({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hannover: {
      label: 'Hannover Repo',
      fn: () => searchHannoverRepo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    upatras: {
      label: 'Nemertes Patras',
      fn: () => searchUpatrasNemertes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    arizona: {
      label: 'UA Repository',
      fn: () => searchArizonaRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    upc_pe: {
      label: 'UPC Repositório',
      fn: () => searchUpcPeruRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    itu: {
      label: 'POLEN ITU',
      fn: () => searchItuPolen({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unc_ar: {
      label: 'RDU UNC',
      fn: () => searchUncCordobaRdu({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ku_us: {
      label: 'KU ScholarWorks',
      fn: () => searchKuScholarWorks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    aub: {
      label: 'ScholarWorks AUB',
      fn: () => searchAubScholarWorks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unr_ar: {
      label: 'RepHip UNR',
      fn: () => searchUnrRephip({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ukzn: {
      label: 'ResearchSpace UKZN',
      fn: () => searchUkznResearchSpace({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hacettepe: {
      label: 'Hacettepe Open Access',
      fn: () => searchHacettepeOpenAccess({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    knust: {
      label: 'KNUSTSpace',
      fn: () => searchKnustSpace({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unsaac: {
      label: 'UNSAAC Repositório',
      fn: () => searchUnsaacRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    upch: {
      label: 'UPCH Cayetano Heredia',
      fn: () => searchUpchRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    strathke: {
      label: 'SU+ Strathmore',
      fn: () => searchStrathmoreKenya({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifrr: {
      label: 'IFRR Repositório',
      fn: () => searchIfrrRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ntu_dr: {
      label: 'DR-NTU',
      fn: () => searchNtuDrRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    kyoto: {
      label: 'Kyoto KURENAI',
      fn: () => searchKyotoKurenai({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ankara: {
      label: 'Ankara Open Access',
      fn: () => searchAnkaraRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    espe: {
      label: 'ESPE Repositório',
      fn: () => searchEspeRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    sun_za: {
      label: 'SUNScholar',
      fn: () => searchStellenboschSun({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unne: {
      label: 'UNNE Repositório',
      fn: () => searchUnneRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uu_nl: {
      label: 'Utrecht Theses',
      fn: () => searchUtrechtStudentTheses({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ua_es: {
      label: 'RUA Alicante',
      fn: () => searchAlicanteRua({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uib_es: {
      label: 'UIB Repositório',
      fn: () => searchUibRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uva_es: {
      label: 'UVaDOC Valladolid',
      fn: () => searchValladolidUvadoc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    amu_pl: {
      label: 'AMUR Poznań',
      fn: () => searchAmuPoznanAmur({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uni_pe: {
      label: 'UNI Repositório',
      fn: () => searchUniPeruRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ntu_tw: {
      label: 'NTU Scholars',
      fn: () => searchNtuTaiwanScholars({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    mcmaster: {
      label: 'MacSphere',
      fn: () => searchMcMasterMacSphere({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uw_edu: {
      label: 'UW ResearchWorks',
      fn: () => searchUwResearchWorks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    lincoln_nz: {
      label: 'Lincoln Archive',
      fn: () => searchLincolnResearchArchive({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    istanbul_tr: {
      label: 'Istanbul Open Access',
      fn: () => searchIstanbulOpenAccess({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    marmara_tr: {
      label: 'Marmara Open Access',
      fn: () => searchMarmaraOpenAccess({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ul_ie: {
      label: 'UL Limerick',
      fn: () => searchUlLimerickRepo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    selcuk_tr: {
      label: 'Selçuk Open Access',
      fn: () => searchSelcukOpenAccess({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nuig_ie: {
      label: 'Galway Repository',
      fn: () => searchGalwayRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucc_gh: {
      label: 'UCCSpace',
      fn: () => searchUccGhanaSpace({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    tut_za: {
      label: 'TUT Vital',
      fn: () => searchTutVitalRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cut_za: {
      label: 'CUT Repository',
      fn: () => searchCutRepository({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uam_mx: {
      label: 'Zaloamati UAM',
      fn: () => searchUamAzcapotzalco({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uvic_ca: {
      label: 'UVicSpace',
      fn: () => searchUvicSpace({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uis_co: {
      label: 'Noesis UIS',
      fn: () => searchUisNoesis({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udistrital: {
      label: 'RIUD Distrital',
      fn: () => searchUdistritalRiud({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    utn_ar: {
      label: 'RIA UTN',
      fn: () => searchUtnRiaArgentina({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    pucp_tesis: {
      label: 'PUCP Tesis',
      fn: () => searchPucpTesis({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usm_cl: {
      label: 'USM Repositório',
      fn: () => searchUsmChile({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    buap_mx: {
      label: 'BUAP Repositório',
      fn: () => searchBuapMexico({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    reunir: {
      label: 'Re-UNIR',
      fn: () => searchUnirReunir({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    tec_cr: {
      label: 'TEC Repositório',
      fn: () => searchTecCostaRica({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    puce_ec: {
      label: 'PUCE Repositório',
      fn: () => searchPuceEcuador({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    utp_co: {
      label: 'UTP Pereira',
      fn: () => searchUtpColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    tspace_ca: {
      label: 'TSpace Toronto',
      fn: () => searchTorontoTSpace({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    qspace_ca: {
      label: 'QSpace Queen’s',
      fn: () => searchQueensQSpace({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    erepo_uef: {
      label: 'eRepo UEF',
      fn: () => searchUefErepo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    york_ca: {
      label: 'YorkSpace',
      fn: () => searchYorkSpaceCa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cput_za: {
      label: 'CPUT ETD',
      fn: () => searchCputEtd({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unza_zm: {
      label: 'UNZA Repository',
      fn: () => searchUnzaZambia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udp_cl: {
      label: 'UDP Repositório',
      fn: () => searchUdpChile({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unilibre: {
      label: 'Unilibre Repositório',
      fn: () => searchUnilibreColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniminuto: {
      label: 'UNIMINUTO',
      fn: () => searchUniminutoColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unalm_pe: {
      label: 'UNALM La Molina',
      fn: () => searchUnalmPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucsm_pe: {
      label: 'UCSM Santa María',
      fn: () => searchUcsmPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uoc: {
      label: 'O2 UOC',
      fn: () => searchUocOpenAccess({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uni_stuttgart: {
      label: 'ELIB Stuttgart',
      fn: () => searchStuttgartElib({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unipi_gr: {
      label: 'Dione Piraeus',
      fn: () => searchUnipiDione({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uned_cr: {
      label: 'UNED Costa Rica',
      fn: () => searchUnedCostaRica({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    goettingen_dv: {
      label: 'GRO.data Göttingen',
      fn: () => searchGoettingenGroData({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unab_co: {
      label: 'UNAB Bucaramanga',
      fn: () => searchUnabColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unad_co: {
      label: 'UNAD Colômbia',
      fn: () => searchUnadColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    aueb_gr: {
      label: 'PYXIDA AUEB',
      fn: () => searchAuebPyxida({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uncp_pe: {
      label: 'UNCP Huancayo',
      fn: () => searchUncpPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bonn_dv: {
      label: 'bonndata Bonn',
      fn: () => searchBonnData({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    lasalle_co: {
      label: 'Ciencia Unisalle',
      fn: () => searchLasalleColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unco_ar: {
      label: 'RDI UNComa',
      fn: () => searchUncomahueRdi({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    icesi: {
      label: 'Icesi Repositório',
      fn: () => searchIcesiColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    vut_cz: {
      label: 'VUT Brno',
      fn: () => searchVutBrno({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cefetmg: {
      label: 'CEFET-MG',
      fn: () => searchCefetMg({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nottingham: {
      label: 'Nottingham Repository',
      fn: () => searchNottinghamRepo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uandes_cl: {
      label: 'UAndes Repositório',
      fn: () => searchUandesChile({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    pucrs: {
      label: 'TEDE PUCRS',
      fn: () => searchPucrsTede({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucr_cr: {
      label: 'Kérwá UCR',
      fn: () => searchUcrKerwa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    rodbuk: {
      label: 'RODBUK Cracóvia',
      fn: () => searchRodbukPoland({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uba_ar: {
      label: 'UBA FFyL',
      fn: () => searchUbaFilo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    eciencia_dv: {
      label: 'e-CienciaDatos',
      fn: () => searchECienciaDatos({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    esan: {
      label: 'ESAN Repositório',
      fn: () => searchEsanPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    sciencespo: {
      label: 'Sciences Po Data',
      fn: () => searchSciencesPoData({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cuhk_dv: {
      label: 'CUHK Research Data',
      fn: () => searchCuhkResearchData({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cip_dv: {
      label: 'CIP Dataverse',
      fn: () => searchCipDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifal_br: {
      label: 'IFAL Repositório',
      fn: () => searchIfalBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufcspa_br: {
      label: 'UFCSPA Repositório',
      fn: () => searchUfcspaBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cifor_dv: {
      label: 'CIFOR Data',
      fn: () => searchCiforData({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    umk_pl: {
      label: 'UMK Repozytorium',
      fn: () => searchUmkPoland({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    brin_dv: {
      label: 'BRIN Dataverse',
      fn: () => searchBrinDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    enap_br: {
      label: 'ENAP Repositório',
      fn: () => searchEnapBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nycu_dv: {
      label: 'NYCU Dataverse',
      fn: () => searchNycuDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    lida_dv: {
      label: 'LiDA Dataverse',
      fn: () => searchLidaLithuania({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ulpgc_es: {
      label: 'AccedaCRIS ULPGC',
      fn: () => searchUlpgcAcceda({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uw_warsaw: {
      label: 'UW Repozytorium',
      fn: () => searchUwWarsawPoland({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    odissei_dv: {
      label: 'ODISSEI Portal',
      fn: () => searchOdisseiNetherlands({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    vsb_cz: {
      label: 'VSB-TUO Ostrava',
      fn: () => searchVsbOstrava({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    up_cz: {
      label: 'UPCE Pardubice',
      fn: () => searchUpcePardubice({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    tul_cz: {
      label: 'TUL Liberec',
      fn: () => searchTulLiberec({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    iyte_tr: {
      label: 'IYTE Izmir Tech',
      fn: () => searchIyteIzmir({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uludag_tr: {
      label: 'Bursa Uludağ',
      fn: () => searchUludagBursa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    mackenzie_br: {
      label: 'Mackenzie Adelpha',
      fn: () => searchMackenzieBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bau_tr: {
      label: 'Bahçeşehir Univ.',
      fn: () => searchBauIstanbul({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    balikesir_tr: {
      label: 'Balıkesir Univ.',
      fn: () => searchBalikesirTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ur_pl: {
      label: 'UR Rzeszów',
      fn: () => searchUrRzeszowPoland({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    kul_pl: {
      label: 'KUL Lublin',
      fn: () => searchKulLublinPoland({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    p_lodz: {
      label: 'Łódź Univ. of Tech.',
      fn: () => searchLodzTechPoland({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nie_dv: {
      label: 'NIE Data Repository',
      fn: () => searchNieSingapore({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesc_br: {
      label: 'UNESC Repositório',
      fn: () => searchUnescBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ipp_pt: {
      label: 'RECIPP Porto',
      fn: () => searchIppPorto({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    beykoz_tr: {
      label: 'Beykoz Univ.',
      fn: () => searchBeykozTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    kuleuven_be: {
      label: 'Lirias KU Leuven',
      fn: () => searchKuLeuvenBelgium({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uu_repo_nl: {
      label: 'Utrecht Univ. Repo',
      fn: () => searchUtrechtRepoNetherlands({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gtu_tr: {
      label: 'GTU Gebze Tech',
      fn: () => searchGtuGebzeTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dicle_tr: {
      label: 'Dicle Univ.',
      fn: () => searchDicleTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    omu_tr: {
      label: 'OMU Samsun',
      fn: () => searchOmuSamsunTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    comu_tr: {
      label: 'COMU Çanakkale',
      fn: () => searchComuCanakkaleTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    pau_tr: {
      label: 'PAU Pamukkale',
      fn: () => searchPauPamukkaleTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    izu_tr: {
      label: 'IZU Istanbul',
      fn: () => searchIzuIstanbulTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ihu_tr: {
      label: 'IHU Ibn Haldun',
      fn: () => searchIhuIbnHaldunTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ipsantarem_pt: {
      label: 'IPSantarém Repositório',
      fn: () => searchIpSantaremPortugal({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cut_cy: {
      label: 'Ktisis CUT',
      fn: () => searchKtisisCutCyprus({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unlu_ar: {
      label: 'RI UNLu Luján',
      fn: () => searchUnluLujanArgentina({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    btu_tr: {
      label: 'Bursa Tech Univ.',
      fn: () => searchBtuBursaTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bartin_tr: {
      label: 'Bartın Univ.',
      fn: () => searchBartinTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uskudar_tr: {
      label: 'Üsküdar Univ.',
      fn: () => searchUskudarTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usak_tr: {
      label: 'Uşak Univ.',
      fn: () => searchUsakTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    sinop_tr: {
      label: 'Sinop Univ.',
      fn: () => searchSinopTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    erzurum_tr: {
      label: 'Erzurum Tech Univ.',
      fn: () => searchErzurumTechTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ohu_tr: {
      label: 'Ömer Halisdemir Univ.',
      fn: () => searchOhuNigdeTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    adnan_tr: {
      label: 'Aydın Adnan Menderes',
      fn: () => searchAdnanMenderesTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cankiri_tr: {
      label: 'Çankırı Karatekin',
      fn: () => searchCankiriKaratekinTurkey({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    utk_us: {
      label: 'TRACE Tennessee',
      fn: () => searchUtkTraceUsa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unimelb_au: {
      label: 'Minerva Access Melbourne',
      fn: () => searchUnimelbMinervaAustralia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucs_br: {
      label: 'UCS Repositório',
      fn: () => searchUcsBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ibict_br: {
      label: 'RIDI IBICT',
      fn: () => searchIbictRidiBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifrj_br: {
      label: 'IFRJ Repositório',
      fn: () => searchIfrjBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniube_br: {
      label: 'Uniube Repositório',
      fn: () => searchUniubeBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    adattar_hu: {
      label: 'Adattár Debrecen',
      fn: () => searchAdattarDebrecenHungary({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    emu_ee: {
      label: 'EMU DSpace',
      fn: () => searchEmuEstonia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    najah_ps: {
      label: 'An-Najah Repo',
      fn: () => searchAnNajahPalestine({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bracu_bd: {
      label: 'BRAC Univ. Repo',
      fn: () => searchBracUnivBangladesh({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nsu_bd: {
      label: 'North South Univ.',
      fn: () => searchNorthSouthBangladesh({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    univen_za: {
      label: 'UniVen DSpace',
      fn: () => searchUnivenSouthAfrica({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    jpl_dv: {
      label: 'NASA JPL Open Repository',
      fn: () => searchNasaJplDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    whoi_dv: {
      label: 'MBLWHOI Library Dataverse',
      fn: () => searchMblwhoiDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    csda_dv: {
      label: 'CSDA Dataverse',
      fn: () => searchCsdaCzechDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    adp_dv: {
      label: 'ADP Dataverse',
      fn: () => searchAdpSloveniaDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    lv_dv: {
      label: 'DataverseLV',
      fn: () => searchDataverseLatvia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cidacs_dv: {
      label: 'CIDACS Dataverse',
      fn: () => searchCidacsBrazilDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ofd_dv: {
      label: 'Open Forest Data',
      fn: () => searchOpenForestDataPoland({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    issda_dv: {
      label: 'ISSDA Dataverse',
      fn: () => searchIssdaIrelandDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    datadoi_dv: {
      label: 'DATADOI',
      fn: () => searchDataDoiEstonia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ua_dv: {
      label: 'DataverseUA',
      fn: () => searchDataverseUkraine({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hkust_dv: {
      label: 'DataSpace@HKUST',
      fn: () => searchHkustDataSpace({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    iit_dv: {
      label: 'IIT Dataverse',
      fn: () => searchIitItalyDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    vtti_dv: {
      label: 'VTTI Dataverse',
      fn: () => searchVttiUsaDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    rsu_dv: {
      label: 'RSU Dataverse',
      fn: () => searchRsuLatviaDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uwyo_dv: {
      label: 'Wyoming Data Repository',
      fn: () => searchWyomingDataRepo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ipgp_dv: {
      label: 'IPGP Research Collection',
      fn: () => searchIpgpFranceDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bsc_dv: {
      label: 'BSC Dataverse',
      fn: () => searchBscSpainDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    rda_unr_dv: {
      label: 'RDA-UNR Dataverse',
      fn: () => searchRdaUnrArgentinaDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dare_uol_dv: {
      label: 'DARE Oldenburg',
      fn: () => searchDareOldenburgGermany({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    soildata_dv: {
      label: 'SoilData MapBiomas',
      fn: () => searchSoilDataMapBiomasBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    datice_dv: {
      label: 'DATICE',
      fn: () => searchDaticeIcelandDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    datapb_dv: {
      label: 'DataPB UFPB',
      fn: () => searchDataPbUfpbBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    polen_fccn_dv: {
      label: 'POLEN DataHub FCCN',
      fn: () => searchPolenDataHubPortugal({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    resiliencia_cl_dv: {
      label: 'Datos para Resiliencia',
      fn: () => searchResilienciaChileDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    lore_list_dv: {
      label: 'LORE LIST',
      fn: () => searchLoreListLuxembourg({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uw_dane_dv: {
      label: 'Dane Badawcze UW',
      fn: () => searchDaneBadawczeUwPoland({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    datasets_up_dv: {
      label: 'DatasetsUP',
      fn: () => searchDatasetsUpPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    polyu_dv: {
      label: 'PolyU Data',
      fn: () => searchPolyuHongKongDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dados_ipb_dv: {
      label: 'DADOS IPB',
      fn: () => searchDadosIpbPortugal({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fgv_dv: {
      label: 'FGV Dataverse',
      fn: () => searchFgvBrazilDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    deic_dv: {
      label: 'DeiC Dataverse',
      fn: () => searchDeicDenmarkDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifdc_dv: {
      label: 'IFDC Dataverse',
      fn: () => searchIfdcUsaDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    mincultura_dv: {
      label: 'MinCultura Artes',
      fn: () => searchMinCulturaColombiaDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usach_dv: {
      label: 'USACH Datos',
      fn: () => searchUsachChileDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uff_br: {
      label: 'RI UFF',
      fn: () => searchUffBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uneb_br: {
      label: 'Saber Aberto UNEB',
      fn: () => searchUnebBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    stj_br: {
      label: 'BDJur STJ',
      fn: () => searchStjBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniceub_br: {
      label: 'RI UniCEUB',
      fn: () => searchUniceubBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifran_br: {
      label: 'RI UNIFRAN',
      fn: () => searchUnifranBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unit_br: {
      label: 'OpenRIT UNIT',
      fn: () => searchUnitBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    idp_br: {
      label: 'RI IDP',
      fn: () => searchIdpBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    mpeg_br: {
      label: 'RI Museu Goeldi',
      fn: () => searchMuseuGoeldiBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unicap_br: {
      label: 'TEDE UNICAP',
      fn: () => searchUnicapBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    stf_br: {
      label: 'Biblioteca Digital STF',
      fn: () => searchStfBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uvv_br: {
      label: 'RI UVV',
      fn: () => searchUvvBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uern_br: {
      label: 'RI UERN',
      fn: () => searchUernBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    embrapa_redape_dv: {
      label: 'Redape Embrapa',
      fn: () => searchEmbrapaRedapeBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifpr_br: {
      label: 'RI IFPR',
      fn: () => searchIfprBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    mpf_br: {
      label: 'BD MPF',
      fn: () => searchMpfBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    sgb_br: {
      label: 'RIGeo SGB/CPRM',
      fn: () => searchSgbCprmBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uepb_br: {
      label: 'RI UEPB',
      fn: () => searchUepbBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifoa_br: {
      label: 'RI UniFOA',
      fn: () => searchUnifoaBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uergs_br: {
      label: 'RI UERGS',
      fn: () => searchUergsBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cetem_br: {
      label: 'Mineralis CETEM',
      fn: () => searchCetemMineralisBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ibict_repo_br: {
      label: 'RI IBICT',
      fn: () => searchIbictRepoBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    tjmg_br: {
      label: 'BD TJMG',
      fn: () => searchTjmgBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cefetrj_br: {
      label: 'RI CEFET-RJ',
      fn: () => searchCefetRjBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unespar_br: {
      label: 'RI UNESPAR',
      fn: () => searchUnesparBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uenp_br: {
      label: 'RI UENP',
      fn: () => searchUenpBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unimontes_br: {
      label: 'RI Unimontes',
      fn: () => searchUnimontesBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucsal_br: {
      label: 'RI UCSAL',
      fn: () => searchUcsalBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufopa_br: {
      label: 'RI UFOPA',
      fn: () => searchUfopaBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unialfa_br: {
      label: 'RI UNIALFA',
      fn: () => searchUnialfaBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cesupa_br: {
      label: 'RI CESUPA',
      fn: () => searchCesupaBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cetesb_br: {
      label: 'RI CETESB',
      fn: () => searchCetesbBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifev_br: {
      label: 'RI UNIFEV',
      fn: () => searchUnifevBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    metodista_br: {
      label: 'RI Metodista',
      fn: () => searchMetodistaBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    univasf_br: {
      label: 'RI UNIVASF',
      fn: () => searchUnivasfBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unimar_br: {
      label: 'RI UNIMAR',
      fn: () => searchUnimarBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    iz_sp_br: {
      label: 'RI IZ-SP',
      fn: () => searchIzSpBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    iac_br: {
      label: 'RI IAC',
      fn: () => searchIacSpBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uemg_br: {
      label: 'RI UEMG',
      fn: () => searchUemgBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    trt12_br: {
      label: 'BD TRT-12',
      fn: () => searchTrt12Brazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifes_br: {
      label: 'RI IFES',
      fn: () => searchIfesBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uscs_br: {
      label: 'RI USCS',
      fn: () => searchUscsBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    puccamp_br: {
      label: 'RI PUC-Campinas',
      fn: () => searchPucCampinasBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    domhelder_br: {
      label: 'RI Dom Helder',
      fn: () => searchDomHelderBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    tjpa_br: {
      label: 'BD TJPA',
      fn: () => searchTjpaBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    depositadados_dv: {
      label: 'Deposita Dados IBICT',
      fn: () => searchDepositaDadosBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unemat_br: {
      label: 'RI UNEMAT',
      fn: () => searchUnematBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufg_rdp_dv: {
      label: 'RDP UFG',
      fn: () => searchUfgRdpBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    lattesdata_dv: {
      label: 'LattesData CNPq',
      fn: () => searchLattesDataBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifto_br: {
      label: 'RI IFTO',
      fn: () => searchIftoBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    iris_paho: {
      label: 'IRIS OPAS/OMS',
      fn: () => searchIrisPaho({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udesc_br: {
      label: 'RI UDESC',
      fn: () => searchUdescBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    inep_riep_br: {
      label: 'RIEP INEP',
      fn: () => searchInepRiepBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usb_co: {
      label: 'BD USB',
      fn: () => searchUsbColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniatlantico_co: {
      label: 'RI Uniatlántico',
      fn: () => searchUniatlanticoColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ubi_pt: {
      label: 'uBibliorum UBI',
      fn: () => searchUbiPortugal({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ipleiria_pt: {
      label: 'IC-Online IPLeiria',
      fn: () => searchIpleiriaPortugal({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    up_mz: {
      label: 'RI UP Maputo',
      fn: () => searchUpMaputoMozambique({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unbosque_co: {
      label: 'RI Univ. El Bosque',
      fn: () => searchUnBosqueColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unicordoba_co: {
      label: 'RI Univ. de Córdoba',
      fn: () => searchUniCordobaColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ut_co: {
      label: 'RI Univ. del Tolima',
      fn: () => searchUtTolimaColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucn_co: {
      label: 'RI UCN',
      fn: () => searchUcnColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucaldas_co: {
      label: 'RI Univ. de Caldas',
      fn: () => searchUCaldasColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cgu_br: {
      label: 'Base de Conhecimento CGU',
      fn: () => searchCguBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    esp_mg_br: {
      label: 'RI ESP-MG',
      fn: () => searchEspMgBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unfv_pe: {
      label: 'RI UNFV',
      fn: () => searchUnfvPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    upeu_pe: {
      label: 'RI UPeU',
      fn: () => searchUpeuPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unap_pe: {
      label: 'RI UNAP Puno',
      fn: () => searchUnapPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unjbg_pe: {
      label: 'RI UNJBG Tacna',
      fn: () => searchUnjbgPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unc_pe: {
      label: 'RI UNC Cajamarca',
      fn: () => searchUncPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uss_cl: {
      label: 'RI USS',
      fn: () => searchUssChile({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unsch_pe: {
      label: 'RI UNSCH Ayacucho',
      fn: () => searchUnschPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    rpsico_ar: {
      label: 'RPSico UNMdP',
      fn: () => searchRpsicoArgentina({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unamad_pe: {
      label: 'RI UNAMAD',
      fn: () => searchUnamadPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unj_pe: {
      label: 'RI UNJ Jaén',
      fn: () => searchUnjPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    trt3_br: {
      label: 'BD TRT-3',
      fn: () => searchTrt3Brazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    camara_br: {
      label: 'BD Câmara dos Deputados',
      fn: () => searchCamaraDeputadosBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    umng_co: {
      label: 'RI UMNG',
      fn: () => searchUmngColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    iteso_mx: {
      label: 'REI ITESO',
      fn: () => searchItesoMexico({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    utem_cl: {
      label: 'RI UTEM',
      fn: () => searchUtemChile({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unica_pe: {
      label: 'RI UNICA Ica',
      fn: () => searchUnicaPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    elpoli_co: {
      label: 'RI El Poli',
      fn: () => searchElPoliColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udca_co: {
      label: 'RI U.D.C.A',
      fn: () => searchUdcaColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usco_co: {
      label: 'RI USCO',
      fn: () => searchUscoColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unamba_pe: {
      label: 'RI UNAMBA Apurímac',
      fn: () => searchUnambaPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udh_pe: {
      label: 'RI UDH Huánuco',
      fn: () => searchUdhPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unju_ar: {
      label: 'RI UNJu Jujuy',
      fn: () => searchUnjuArgentina({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufam_br: {
      label: 'RIU UFAM',
      fn: () => searchUfamBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uea_br: {
      label: 'RI UEA',
      fn: () => searchUeaBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uemasul_br: {
      label: 'RI UEMASUL',
      fn: () => searchUemasulBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucp_co: {
      label: 'RI UCP Pereira',
      fn: () => searchUcpColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ces_co: {
      label: 'RI CES Medellín',
      fn: () => searchCesColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    umariana_co: {
      label: 'RI Univ. Mariana',
      fn: () => searchUMarianaColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ean_co: {
      label: 'RI Univ. EAN',
      fn: () => searchEanColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniquindio_co: {
      label: 'BD Uniquindío',
      fn: () => searchUniquindioColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unibague_co: {
      label: 'RI Unibagué',
      fn: () => searchUnibagueColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    untumbes_pe: {
      label: 'RI UNTumbes',
      fn: () => searchUntumbesPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucundinamarca_co: {
      label: 'RI UCundinamarca',
      fn: () => searchUcundinamarcaColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uwiener_pe: {
      label: 'RI Univ. Wiener',
      fn: () => searchUwienerPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    pmgo_br: {
      label: 'DSpace PMGO',
      fn: () => searchPmgoBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cmmg_br: {
      label: 'RI CMMG',
      fn: () => searchCmmgBrazil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucacue_ec: {
      label: 'RI UCACUE',
      fn: () => searchUcacueEcuador({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uah_cl: {
      label: 'RI UAH',
      fn: () => searchUahChile({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uabc_mx: {
      label: 'RI UABC',
      fn: () => searchUabcMexico({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    up_mx: {
      label: 'Scripta UP',
      fn: () => searchUpMexico({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uarm_pe: {
      label: 'RI UARM',
      fn: () => searchUarmPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uv_mx: {
      label: 'CDigital UV',
      fn: () => searchUvMexico({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udem_mx: {
      label: 'RI UDEM',
      fn: () => searchUdemMexico({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ibero_mx: {
      label: 'RI IBERO',
      fn: () => searchIberoMexico({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    utn_cr: {
      label: 'RI UTN Costa Rica',
      fn: () => searchUtnCostaRica({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniclaretiana_co: {
      label: 'RI Uniclaretiana',
      fn: () => searchUniclaretianaColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufsj_br: {
      label: 'RI UFSJ',
      fn: () => searchUfsjBrasil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifal_br: {
      label: 'RI UNIFAL-MG',
      fn: () => searchUnifalBrasil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    urosario_co: {
      label: 'RI Univ. del Rosario',
      fn: () => searchUrosarioColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udec_cl: {
      label: 'RI UdeC',
      fn: () => searchUdecChile({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unas_pe: {
      label: 'RI UNAS',
      fn: () => searchUnasPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ujat_mx: {
      label: 'RI UJAT',
      fn: () => searchUjatMexico({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uft_cl: {
      label: 'RI UFT',
      fn: () => searchUftChile({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uvm_cl: {
      label: 'RI UVM',
      fn: () => searchUvmChile({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unlz_ar: {
      label: 'RI UNLZ',
      fn: () => searchUnlzArgentina({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unah_pe: {
      label: 'RI UNAH',
      fn: () => searchUnahPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unse_ar: {
      label: 'RI UNSE',
      fn: () => searchUnseArgentina({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucentral_cl: {
      label: 'RI UCentral',
      fn: () => searchUcentralChile({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uji_es: {
      label: 'Repositori UJI',
      fn: () => searchUjiEspanha({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    upct_es: {
      label: 'RI UPCT',
      fn: () => searchUpctEspanha({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unileon_es: {
      label: 'BULERIA ULE',
      fn: () => searchUnileonEspanha({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uct_pe: {
      label: 'RI UCT',
      fn: () => searchUctPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    umh_es: {
      label: 'RI UMH',
      fn: () => searchUmhEspanha({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zamorano_hn: {
      label: 'BD Zamorano',
      fn: () => searchZamoranoHonduras({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unae_ec: {
      label: 'RI UNAE',
      fn: () => searchUnaeEquador({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uees_ec: {
      label: 'RI UEES',
      fn: () => searchUeesEquador({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ort_uy: {
      label: 'RAD ORT Uruguay',
      fn: () => searchOrtUruguai({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucjc_es: {
      label: 'RI UCJC',
      fn: () => searchUcjcEspanha({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    upec_ec: {
      label: 'RI UPEC',
      fn: () => searchUpecEquador({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unaj_pe: {
      label: 'RI UNAJ',
      fn: () => searchUnajPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    alicia_pe: {
      label: 'ALICIA CONCYTEC Peru',
      fn: () => searchAliciaPeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    rraae_ec: {
      label: 'RRAAE CEDIA Equador',
      fn: () => searchRraaeEquador({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    duzce_tr: {
      label: 'Düzce Open Access',
      fn: () => searchDuzceTurquia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    helsinki_fi: {
      label: 'HELDA Helsinki',
      fn: () => searchHelsinkiFinlandia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gatech_us: {
      label: 'SMARTech Georgia Tech',
      fn: () => searchGeorgiaTechUsa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    suny_us: {
      label: 'SOAR SUNY',
      fn: () => searchSunyUsa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usherbrooke_ca: {
      label: 'Savoirs UdeS',
      fn: () => searchUsherbrookeCanada({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    kastamonu_tr: {
      label: 'Kastamonu Open Access',
      fn: () => searchKastamonuTurquia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    sua_tz: {
      label: 'SUAIRE Tanzania',
      fn: () => searchSuaTanzania({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ege_tr: {
      label: 'Ege Open Access',
      fn: () => searchEgeTurquia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    baskent_tr: {
      label: 'Başkent Open Access',
      fn: () => searchBaskentTurquia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    karabuk_tr: {
      label: 'Karabük Open Access',
      fn: () => searchKarabukTurquia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    up_br: {
      label: 'RI Universidade Positivo',
      fn: () => searchUpPositivoBrasil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cgspace_global: {
      label: 'CGSpace CGIAR',
      fn: () => searchCgspaceCgiar({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    necmettin_tr: {
      label: 'Necmettin Erbakan Open Access',
      fn: () => searchNecmettinTurquia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    une_pe: {
      label: 'RI UNE La Cantuta',
      fn: () => searchUnePeru({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufs_za: {
      label: 'KovsieScholar UFS',
      fn: () => searchUfsAfricaDoSul({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    utadeo_co: {
      label: 'Expeditio UTadeo',
      fn: () => searchUtadeoColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uan_co: {
      label: 'RI UAN',
      fn: () => searchUanColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ugc_co: {
      label: 'RI UGC',
      fn: () => searchUgcColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    poligran_co: {
      label: 'Alejandría PoliGran',
      fn: () => searchPoligranColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    kent_tr: {
      label: 'İstanbul Kent Open Access',
      fn: () => searchKentTurquia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unimayor_co: {
      label: 'RI Unimayor Cauca',
      fn: () => searchUnimayorColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ucn_cl: {
      label: 'RI UCN Chile',
      fn: () => searchUcnChile({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufv_locus_br: {
      label: 'LOCUS UFV',
      fn: () => searchUfvLocusBrasil({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    sibdi_ucr_cr: {
      label: 'SIBDI UCR',
      fn: () => searchSibdiUcrCostaRica({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uja_es: {
      label: 'CREA UJA',
      fn: () => searchUjaEspanha({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nu_kz: {
      label: 'NUR Nazarbayev Univ.',
      fn: () => searchNuCazaquistao({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gelisim_tr: {
      label: 'İstanbul Gelişim Open Access',
      fn: () => searchGelisimTurquia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    umecit_pa: {
      label: 'RI UMECIT',
      fn: () => searchUmecitPanama({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ulacit_cr: {
      label: 'RI ULACIT',
      fn: () => searchUlacitCostaRica({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    lasallista_co: {
      label: 'RI Unilasallista',
      fn: () => searchLasallistaColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udb_sv: {
      label: 'RD UDB',
      fn: () => searchUdbElSalvador({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fenerbahce_tr: {
      label: 'Fenerbahçe Univ. Open Access',
      fn: () => searchFenerbahceTurquia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unac_co: {
      label: 'RI UNAC',
      fn: () => searchUnacColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uamerica_co: {
      label: 'RI UAmérica',
      fn: () => searchUamericaColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    missouri_us: {
      label: 'MOspace Univ. of Missouri',
      fn: () => searchMissouriEua({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    acu_au: {
      label: 'ACU Research Bank',
      fn: () => searchAcuAustralia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    iica_org: {
      label: 'RI IICA',
      fn: () => searchIicaAmericas({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    tu_darmstadt_de: {
      label: 'TUprints TU Darmstadt',
      fn: () => searchTuDarmstadtAlemanha({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    radboud_theses_nl: {
      label: 'Radboud Univ. Theses',
      fn: () => searchRadboudThesesHolanda({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cimmyt_org: {
      label: 'CIMMYT Repository',
      fn: () => searchCimmytInternacional({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    viu_ca: {
      label: 'VIURRSpace',
      fn: () => searchViuCanada({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ouc_cy: {
      label: 'Kypseli OUC',
      fn: () => searchOucChipre({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    lakehead_ca: {
      label: 'Knowledge Commons Lakehead',
      fn: () => searchLakeheadCanada({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uop_gr: {
      label: 'Amitos UoP',
      fn: () => searchUopGrecia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unimeta_co: {
      label: 'RI Unimeta',
      fn: () => searchUnimetaColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    kapadokya_tr: {
      label: 'Kapadokya Open Access',
      fn: () => searchKapadokyaTurquia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ticaret_tr: {
      label: 'İstanbul Ticaret Open Access',
      fn: () => searchTicaretTurquia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uminho_pt_dv: {
      label: 'DataRepositorium UMinho',
      fn: () => searchUminhoPortugalDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epfl_ch: {
      label: 'Infoscience EPFL',
      fn: () => searchEpflSuica({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    aalto_fi: {
      label: 'Aaltodoc Aalto',
      fn: () => searchAaltoFinlandia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    utb_ec: {
      label: 'DSpace UTB',
      fn: () => searchUtbEquador({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    utc_ec: {
      label: 'RI UTC',
      fn: () => searchUtcEquador({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    upse_ec: {
      label: 'RI UPSE',
      fn: () => searchUpseEquador({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uclv_cu: {
      label: 'DSpace UCLV',
      fn: () => searchUclvCuba({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ueb_ec: {
      label: 'DSpace UEB',
      fn: () => searchUebEquador({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unitec_hn: {
      label: 'RI UNITEC',
      fn: () => searchUnitecHonduras({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fuc_co: {
      label: 'RI FUCS',
      fn: () => searchFucColombia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hsu_de: {
      label: 'OpenHSU',
      fn: () => searchHsuAlemanha({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ibict_pesq_br_dv: {
      label: 'IBICT Repositório de Pesquisas',
      fn: () => searchIbictPesquisasBrasilDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    redcol_co_vf: {
      label: 'RedCol Minciencias',
      fn: () => searchRedcolColombiaVufind({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    arp_hu_dv: {
      label: 'ARP Research Data',
      fn: () => searchArpHungriaDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    caltech_authors_us_inv: {
      label: 'CaltechAUTHORS',
      fn: () => searchCaltechAuthorsInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uchicago_us_inv: {
      label: 'Knowledge@UChicago',
      fn: () => searchUchicagoInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    tudodata_de_dv: {
      label: 'TUDOdata TU Dortmund',
      fn: () => searchTudodataDortmundDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    berkeley_us_dv: {
      label: 'UC Berkeley Library Dataverse',
      fn: () => searchBerkeleyDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    trr170_de_dv: {
      label: 'TRR170-DB Planetary Data',
      fn: () => searchTrr170PlanetaryDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uliege_be_dv: {
      label: 'ULiège Open Data',
      fn: () => searchUliegeDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    muenster_de_inv: {
      label: 'DataStore Münster',
      fn: () => searchMuensterInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unive_it_dv: {
      label: 'Ca’ Foscari Venezia Datarepository',
      fn: () => searchUniveVeneziaDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cesa_co_dv: {
      label: 'CESA Datos Académicos',
      fn: () => searchCesaColombiaDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    oasisbr_vf: {
      label: 'Oasisbr IBICT',
      fn: () => searchOasisbrBrasilVufind({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    rogue_scholar_inv: {
      label: 'Rogue Scholar',
      fn: () => searchRogueScholarInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cern_repo_inv: {
      label: 'CERN Scientific Repository',
      fn: () => searchCernRepositoryInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    icimod_himaldoc_inv: {
      label: 'HIMALDOC ICIMOD',
      fn: () => searchIcimodHimaldocInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hcommons_works_inv: {
      label: 'Knowledge Commons Works',
      fn: () => searchHcommonsWorksInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesco_openscience_inv: {
      label: 'UNESCO Open Science',
      fn: () => searchUnescoOpenScienceInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    materialscloud_ch_inv: {
      label: 'Materials Cloud Archive',
      fn: () => searchMaterialsCloudInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    taltech_ee_inv: {
      label: 'TalTech Data Repository',
      fn: () => searchTaltechEstoniaInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bollandianum_be_inv: {
      label: 'Museum Bollandianum',
      fn: () => searchBollandianumBelgicaInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    msdlive_us_inv: {
      label: 'MSD-LIVE DOE',
      fn: () => searchMsdliveDoeInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bamberg_de_inv: {
      label: 'FD-Repo Uni Bamberg',
      fn: () => searchBambergAlemanhaInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    kth_se_inv: {
      label: 'KTH Data Repository',
      fn: () => searchKthSueciaInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    griffith_au: {
      label: 'Griffith Research Repository',
      fn: () => searchGriffithAustralia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    aperta_tr_inv: {
      label: 'Aperta Turkey Open Archive',
      fn: () => searchApertaTurquiaInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    loar_dk: {
      label: 'LOAR Royal Danish Library',
      fn: () => searchLoarDinamarca({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    iochem_es: {
      label: 'ioChem-BD',
      fn: () => searchIochemBdEspanha({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    berd_nfdi_de_inv: {
      label: 'BERD@NFDI Data Portal',
      fn: () => searchBerdNfdiAlemanhaInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebp_inp_pl: {
      label: 'e-Biblioteka Prawnicza PAN',
      fn: () => searchEbpInpPolonia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    eosc_cz_inv: {
      label: 'EOSC CZ Data Repository',
      fn: () => searchEoscCzInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uibk_at_inv: {
      label: 'Universität Innsbruck Research Data',
      fn: () => searchUibkAustriaInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usm_data_my: {
      label: 'OpenData@USM',
      fn: () => searchOpenDataUsmMalasia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    clarin_pl_ds: {
      label: 'CLARIN-PL Repository',
      fn: () => searchClarinPolonia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uvci_ci_inv: {
      label: 'UVCI Côte d’Ivoire',
      fn: () => searchUvciCostaMarfimInvenio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uist_mk_ds: {
      label: 'UIST Digital Repository',
      fn: () => searchUistMacedonia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    clarin_it_ds: {
      label: 'ILC-CNR CLARIN-IT',
      fn: () => searchClarinItalia({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hhu_data_de_ds: {
      label: 'HHU ResearchData',
      fn: () => searchHhuResearchData({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    oedatarep_it_inv: {
      label: 'OEDataRep INGV',
      fn: () => searchOeDataRepIngv({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    freidata_de_inv: {
      label: 'FreiData Uni Freiburg',
      fn: () => searchFreiDataFreiburg({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    clarin_lt_ds: {
      label: 'CLARIN-LT',
      fn: () => searchClarinLituania({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nurdata_kz_ds: {
      label: 'NU Research Data Repository',
      fn: () => searchNuResearchDataKz({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nfdi4plants_de_inv: {
      label: 'ARChive NFDI4Plants',
      fn: () => searchNfdi4PlantsArchive({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udec_cl_dv: {
      label: 'UdeC Datos Investigación',
      fn: () => searchUdecChileDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usc_us_dv: {
      label: 'USC Dataverse',
      fn: () => searchUscDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    javeriana_co_dv: {
      label: 'Javeriana Datos Investigación',
      fn: () => searchJaverianaDatosDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    clarin_dk_ds: {
      label: 'CLARIN-DK-UCPH Repository',
      fn: () => searchClarinDinamarca({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    udistrital_co_dv: {
      label: 'UDistrital Datos Investigación',
      fn: () => searchUdistritalDatosDataverse({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    istex_fr: {
      label: 'ISTEX CNRS',
      fn: () => searchIstexCnrs({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    obis_marine: {
      label: 'OBIS (UNESCO/IOC)',
      fn: () => searchObisMarine({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nih_reporter_us: {
      label: 'NIH RePORTER',
      fn: () => searchNihReporter({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    reactome_pw: {
      label: 'Reactome Pathway Database',
      fn: () => searchReactomePathways({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    europe_pmc_ppr: {
      label: 'Europe PMC Preprints',
      fn: () => searchEuropePmcPreprints({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    data_europa_eu: {
      label: 'data.europa.eu',
      fn: () => searchDataEuropaEu({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openreview_ml: {
      label: 'OpenReview',
      fn: () => searchOpenReviewMl({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hf_papers_ai: {
      label: 'Hugging Face Papers',
      fn: () => searchHuggingFacePapers({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nsf_awards_us: {
      label: 'NSF Awards',
      fn: () => searchNsfAwards({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniprot_lit_eu: {
      label: 'UniProt Literature',
      fn: () => searchUniprotLiterature({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    rcsb_pdb: {
      label: 'RCSB PDB',
      fn: () => searchRcsbPdb({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gutendex_books: {
      label: 'Project Gutenberg (Gutendex)',
      fn: () => searchGutendexBooks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_pride: {
      label: 'PRIDE Proteomics Archive (EMBL-EBI)',
      fn: () => searchEbiPride({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_ols4: {
      label: 'EMBL-EBI OLS4',
      fn: () => searchEbiOls4({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_interpro: {
      label: 'InterPro (EMBL-EBI)',
      fn: () => searchEbiInterpro({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    europe_pmc_pat: {
      label: 'Europe PMC Patents',
      fn: () => searchEuropePmcPatents({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniprot_kb: {
      label: 'UniProtKB',
      fn: () => searchUniprotKb({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    doaj_journals: {
      label: 'DOAJ Journals',
      fn: () => searchDoajJournals({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ror_orgs: {
      label: 'ROR Registry',
      fn: () => searchRorOrgs({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    pubchem_ncbi: {
      label: 'PubChem (NCBI)',
      fn: () => searchPubchemNcbi({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    checklistbank_col: {
      label: 'Catalogue of Life',
      fn: () => searchChecklistbankCol({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    inaturalist_taxa: {
      label: 'iNaturalist Taxa',
      fn: () => searchInaturalistTaxa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    worms_marine: {
      label: 'WoRMS Marine Species',
      fn: () => searchWormsMarine({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    re3data_repos: {
      label: 're3data.org',
      fn: () => searchRe3dataRepos({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    orcid_researchers: {
      label: 'ORCID Registry',
      fn: () => searchOrcidResearchers({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    crossref_journals: {
      label: 'Crossref Journals',
      fn: () => searchCrossrefJournals({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    crossref_funders: {
      label: 'Crossref Funders',
      fn: () => searchCrossrefFunders({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    osf_registrations: {
      label: 'OSF Preregistrations',
      fn: () => searchOsfRegistrations({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    osf_projects: {
      label: 'OSF Projects',
      fn: () => searchOsfProjects({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gbif_datasets: {
      label: 'GBIF Datasets',
      fn: () => searchGbifDatasets({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_cmr: {
      label: 'NASA Earthdata CMR',
      fn: () => searchNasaCmr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_images: {
      label: 'NASA Images',
      fn: () => searchNasaImages({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    europe_pmc_agr: {
      label: 'Europe PMC Agricola',
      fn: () => searchEuropePmcAgricola({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_drugs: {
      label: 'openFDA Drug Labels',
      fn: () => searchOpenfdaDrugs({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    who_gho: {
      label: 'WHO GHO (OMS)',
      fn: () => searchWhoGho({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniprot_diseases: {
      label: 'UniProt Diseases',
      fn: () => searchUniprotDiseases({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    europe_pmc_eth: {
      label: 'Europe PMC Theses',
      fn: () => searchEuropePmcTheses({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nobel_laureates: {
      label: 'Nobel Prize Laureates',
      fn: () => searchNobelLaureates({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_biostudies: {
      label: 'EMBL-EBI BioStudies',
      fn: () => searchEbiBiostudies({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_metabolights: {
      label: 'EMBL-EBI MetaboLights',
      fn: () => searchEbiMetabolights({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_rnacentral: {
      label: 'EMBL-EBI RNAcentral',
      fn: () => searchEbiRnacentral({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_biosamples: {
      label: 'EMBL-EBI BioSamples',
      fn: () => searchEbiBiosamples({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniprot_proteomes: {
      label: 'UniProt Proteomes',
      fn: () => searchUniprotProteomes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniprot_taxonomy: {
      label: 'UniProt Taxonomy',
      fn: () => searchUniprotTaxonomy({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniprot_keywords: {
      label: 'UniProt Keywords',
      fn: () => searchUniprotKeywords({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gbif_species: {
      label: 'GBIF Species Backbone',
      fn: () => searchGbifSpecies({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openlibrary_authors: {
      label: 'Open Library Authors',
      fn: () => searchOpenlibraryAuthors({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_devices: {
      label: 'openFDA Devices',
      fn: () => searchOpenfdaDevices({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ena_portal_studies: {
      label: 'ENA Sequencing Studies',
      fn: () => searchEnaPortalStudies({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    europe_pmc_ctx: {
      label: 'Europe PMC CiteXplore',
      fn: () => searchEuropePmcCtx({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    europe_pmc_hir: {
      label: 'Europe PMC NHS Evidence',
      fn: () => searchEuropePmcHir({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_biomodels: {
      label: 'EMBL-EBI BioModels',
      fn: () => searchEbiBiomodels({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_atlas: {
      label: 'EMBL-EBI Expression Atlas',
      fn: () => searchEbiAtlas({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_eva: {
      label: 'EMBL-EBI EVA',
      fn: () => searchEbiEva({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_intact: {
      label: 'EMBL-EBI IntAct',
      fn: () => searchEbiIntact({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniprot_subcell: {
      label: 'UniProt Locations',
      fn: () => searchUniprotSubcell({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniprot_databases: {
      label: 'UniProt Databases',
      fn: () => searchUniprotDatabases({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gbif_orgs: {
      label: 'GBIF Organizations',
      fn: () => searchGbifOrgs({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_food_recalls: {
      label: 'openFDA Food Safety',
      fn: () => searchOpenfdaFoodRecalls({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    artic_artworks: {
      label: 'Art Institute of Chicago',
      fn: () => searchArticArtworks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    wellcome_works: {
      label: 'Wellcome Collection',
      fn: () => searchWellcomeWorks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    smithsonian_open: {
      label: 'Smithsonian Open Access',
      fn: () => searchSmithsonianOpen({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cleveland_art: {
      label: 'Cleveland Museum of Art',
      fn: () => searchClevelandArt({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usda_fdc: {
      label: 'USDA FoodData Central',
      fn: () => searchUsdaFdc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_omim: {
      label: 'OMIM (via EMBL-EBI)',
      fn: () => searchEbiOmim({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_chebi: {
      label: 'EMBL-EBI ChEBI',
      fn: () => searchEbiChebi({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_go: {
      label: 'Gene Ontology (EBI)',
      fn: () => searchEbiGo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_emdb: {
      label: 'EMBL-EBI EMDB',
      fn: () => searchEbiEmdb({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_efo: {
      label: 'EMBL-EBI EFO',
      fn: () => searchEbiEfo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_pdbe: {
      label: 'PDBe (EMBL-EBI)',
      fn: () => searchEbiPdbe({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_drug_recalls: {
      label: 'openFDA Drug Enforcement',
      fn: () => searchOpenfdaDrugRecalls({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_device_510k: {
      label: 'openFDA 510(k)',
      fn: () => searchOpenfdaDevice510k({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    federal_register: {
      label: 'U.S. Federal Register',
      fn: () => searchFederalRegister({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_mesh: {
      label: 'MeSH (EMBL-EBI)',
      fn: () => searchEbiMesh({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_pfam: {
      label: 'EMBL-EBI Pfam',
      fn: () => searchEbiPfam({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_rfam: {
      label: 'EMBL-EBI Rfam',
      fn: () => searchEbiRfam({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_metabolomics_wb: {
      label: 'Metabolomics Workbench',
      fn: () => searchEbiMetabolomicsWb({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_ensembl_genomes: {
      label: 'Ensembl Genomes',
      fn: () => searchEbiEnsemblGenomes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_taxonomy: {
      label: 'EMBL-EBI Taxonomy',
      fn: () => searchEbiTaxonomy({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gbif_collections: {
      label: 'GBIF GRSciColl Collections',
      fn: () => searchGbifCollections({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gbif_institutions: {
      label: 'GBIF GRSciColl Institutions',
      fn: () => searchGbifInstitutions({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openlibrary_subjects: {
      label: 'Open Library Subjects',
      fn: () => searchOpenlibrarySubjects({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_drug_ndc: {
      label: 'openFDA Drug NDC',
      fn: () => searchOpenfdaDrugNdc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_device_recalls: {
      label: 'openFDA Device Enforcement',
      fn: () => searchOpenfdaDeviceRecalls({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_drug_events: {
      label: 'openFDA FAERS',
      fn: () => searchOpenfdaDrugEvents({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_animal_events: {
      label: 'openFDA Animal Events',
      fn: () => searchOpenfdaAnimalEvents({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_device_pma: {
      label: 'openFDA Device PMA',
      fn: () => searchOpenfdaDevicePma({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_food_event: {
      label: 'openFDA Food Events (CAERS)',
      fn: () => searchOpenfdaFoodEvent({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_device_udi: {
      label: 'openFDA Device UDI',
      fn: () => searchOpenfdaDeviceUdi({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_cosmetic_event: {
      label: 'openFDA Cosmetic Events',
      fn: () => searchOpenfdaCosmeticEvent({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_neo: {
      label: 'NASA NeoWs',
      fn: () => searchNasaNeo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usgs_earthquakes: {
      label: 'USGS Earthquakes',
      fn: () => searchUsgsEarthquakes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    worldbank_indicators: {
      label: 'World Bank Indicators',
      fn: () => searchWorldbankIndicators({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_merops: {
      label: 'EMBL-EBI MEROPS',
      fn: () => searchEbiMerops({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_uniref100: {
      label: 'EMBL-EBI UniRef100',
      fn: () => searchEbiUniref100({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_chembl_assay: {
      label: 'EMBL-EBI ChEMBL Bioassays',
      fn: () => searchEbiChemblAssay({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nobel_prizes: {
      label: 'Nobel Prize Awards',
      fn: () => searchNobelPrizes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    worldbank_countries: {
      label: 'World Bank Countries',
      fn: () => searchWorldbankCountries({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gbif_occurrences: {
      label: 'GBIF Occurrences',
      fn: () => searchGbifOccurrences({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_donki_cme: {
      label: 'NASA DONKI CME',
      fn: () => searchNasaDonkiCme({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_donki_gst: {
      label: 'NASA DONKI GST',
      fn: () => searchNasaDonkiGst({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_drugsfda: {
      label: 'openFDA Drugs@FDA',
      fn: () => searchOpenfdaDrugsfda({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_device_reg: {
      label: 'openFDA Device Registrations',
      fn: () => searchOpenfdaDeviceReg({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_sra_study: {
      label: 'EMBL-EBI SRA Study',
      fn: () => searchEbiSraStudy({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_rhea: {
      label: 'EMBL-EBI Rhea',
      fn: () => searchEbiRhea({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_uniref90: {
      label: 'EMBL-EBI UniRef90',
      fn: () => searchEbiUniref90({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_uniref50: {
      label: 'EMBL-EBI UniRef50',
      fn: () => searchEbiUniref50({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_chembl_target: {
      label: 'EMBL-EBI ChEMBL Targets',
      fn: () => searchEbiChemblTarget({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_icd10: {
      label: 'NLM ICD-10-CM',
      fn: () => searchNlmIcd10({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_conditions: {
      label: 'NLM Conditions',
      fn: () => searchNlmConditions({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_rxterms: {
      label: 'NLM RxTerms',
      fn: () => searchNlmRxterms({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_genes: {
      label: 'NLM NCBI Genes',
      fn: () => searchNlmGenes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_hpo: {
      label: 'NLM HPO Ontology',
      fn: () => searchNlmHpo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_loinc: {
      label: 'NLM LOINC',
      fn: () => searchNlmLoinc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_donki_flr: {
      label: 'NASA DONKI FLR',
      fn: () => searchNasaDonkiFlr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_donki_sep: {
      label: 'NASA DONKI SEP',
      fn: () => searchNasaDonkiSep({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_donki_ips: {
      label: 'NASA DONKI IPS',
      fn: () => searchNasaDonkiIps({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_swpc_alerts: {
      label: 'NOAA SWPC Alerts',
      fn: () => searchNoaaSwpcAlerts({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_solar_cycle: {
      label: 'NOAA Solar Cycle',
      fn: () => searchNoaaSolarCycle({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_alphafold: {
      label: 'AlphaFold DB',
      fn: () => searchEbiAlphafold({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openlibrary_books: {
      label: 'Open Library Books',
      fn: () => searchOpenlibraryBooks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_exoplanets: {
      label: 'NASA Exoplanets',
      fn: () => searchNasaExoplanets({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_eonet: {
      label: 'NASA EONET',
      fn: () => searchNasaEonet({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_drug_shortages: {
      label: 'openFDA Shortages',
      fn: () => searchOpenfdaDrugShortages({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_kp_index: {
      label: 'NOAA Kp Index',
      fn: () => searchNoaaKpIndex({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    rxnav_drugs: {
      label: 'NIH RxNav Drugs',
      fn: () => searchRxnavDrugs({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_icd11: {
      label: 'WHO ICD-11',
      fn: () => searchNlmIcd11({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_snps: {
      label: 'NCBI dbSNP',
      fn: () => searchNlmSnps({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_diseases: {
      label: 'NLM Diseases',
      fn: () => searchNlmDiseases({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_icd9dx: {
      label: 'NLM ICD-9-CM Dx',
      fn: () => searchNlmIcd9dx({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_icd9sg: {
      label: 'NLM ICD-9-CM Proc',
      fn: () => searchNlmIcd9sg({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_ucum: {
      label: 'NLM UCUM Units',
      fn: () => searchNlmUcum({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    datacite_clients: {
      label: 'DataCite Repositories',
      fn: () => searchDataciteClients({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    wb_sources: {
      label: 'World Bank Sources',
      fn: () => searchWbSources({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    wb_topics: {
      label: 'World Bank Topics',
      fn: () => searchWbTopics({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nih_rxclass: {
      label: 'NIH RxClass',
      fn: () => searchNihRxclass({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_cosmic: {
      label: 'COSMIC Mutations',
      fn: () => searchNlmCosmic({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_refseqs: {
      label: 'NCBI RefSeqs',
      fn: () => searchNlmRefseqs({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_hcpcs: {
      label: 'NLM HCPCS',
      fn: () => searchNlmHcpcs({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_procedures: {
      label: 'NLM Procedures',
      fn: () => searchNlmProcedures({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_cyto: {
      label: 'NLM Cytogenetics',
      fn: () => searchNlmCyto({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_tobacco_problem: {
      label: 'openFDA Tobacco',
      fn: () => searchOpenfdaTobaccoProblem({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_goes_xray: {
      label: 'NOAA GOES X-ray',
      fn: () => searchNoaaGoesXray({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_donki_hss: {
      label: 'NASA DONKI HSS',
      fn: () => searchNasaDonkiHss({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_goes_protons: {
      label: 'NOAA GOES Protons',
      fn: () => searchNoaaGoesProtons({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gdc_projects: {
      label: 'NCI GDC Projects',
      fn: () => searchGdcProjects({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cbioportal_studies: {
      label: 'cBioPortal Studies',
      fn: () => searchCbioportalStudies({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    jpl_cad: {
      label: 'NASA JPL CAD',
      fn: () => searchJplCad({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    jpl_fireball: {
      label: 'NASA JPL Fireball',
      fn: () => searchJplFireball({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    jpl_sentry: {
      label: 'NASA JPL Sentry',
      fn: () => searchJplSentry({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ll2_launches: {
      label: 'Launch Library 2',
      fn: () => searchLl2Launches({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    vam_objects: {
      label: 'V&A Museum',
      fn: () => searchVamObjects({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_dev_recall: {
      label: 'openFDA Device Recall',
      fn: () => searchOpenfdaDevRecall({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_nsde: {
      label: 'openFDA NSDE',
      fn: () => searchOpenfdaNsde({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_historical: {
      label: 'openFDA Historical',
      fn: () => searchOpenfdaHistorical({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_goes_flares: {
      label: 'NOAA GOES Flares',
      fn: () => searchNoaaGoesFlares({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_donki_wsa: {
      label: 'NASA DONKI WSA-Enlil',
      fn: () => searchNasaDonkiWsa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_donki_notif: {
      label: 'NASA DONKI Notifications',
      fn: () => searchNasaDonkiNotif({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openfda_device_event: {
      label: 'openFDA MAUDE',
      fn: () => searchOpenfdaDeviceEvent({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gdc_genes: {
      label: 'NCI GDC Genes',
      fn: () => searchGdcGenes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cbioportal_cancertypes: {
      label: 'cBioPortal Cancer Types',
      fn: () => searchCbioportalCancertypes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_npi_org: {
      label: 'NLM NPI Organizations',
      fn: () => searchNlmNpiOrg({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_npi_idv: {
      label: 'NLM NPI Providers',
      fn: () => searchNlmNpiIdv({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    wb_regions: {
      label: 'World Bank Regions',
      fn: () => searchWbRegions({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    wb_income: {
      label: 'World Bank Income Levels',
      fn: () => searchWbIncome({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_goes_mag: {
      label: 'NOAA GOES Magnetometer',
      fn: () => searchNoaaGoesMag({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_goes_electrons: {
      label: 'NOAA GOES Electrons',
      fn: () => searchNoaaGoesElectrons({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_swpc_kp1m: {
      label: 'NOAA SWPC Kp (1-Min)',
      fn: () => searchNoaaSwpcKp1m({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gdc_cases: {
      label: 'NCI GDC Cancer Cases',
      fn: () => searchGdcCases({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gdc_files: {
      label: 'NCI GDC Genomic Files',
      fn: () => searchGdcFiles({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cbioportal_gene_panels: {
      label: 'cBioPortal Gene Panels',
      fn: () => searchCbioportalGenePanels({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    datacite_prefixes: {
      label: 'DataCite DOI Prefixes',
      fn: () => searchDatacitePrefixes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    crossref_types: {
      label: 'Crossref Publication Types',
      fn: () => searchCrossrefTypes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gbif_networks: {
      label: 'GBIF Biodiversity Networks',
      fn: () => searchGbifNetworks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gbif_nodes: {
      label: 'GBIF Country & Regional Nodes',
      fn: () => searchGbifNodes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    obis_institutes: {
      label: 'OBIS Marine Research Institutes',
      fn: () => searchObisInstitutes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    obis_nodes: {
      label: 'OBIS Regional Nodes (UNESCO/IOC)',
      fn: () => searchObisNodes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_swpc_dst: {
      label: 'NOAA SWPC Kyoto Dst Index',
      fn: () => searchNoaaSwpcDst({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_swpc_f107: {
      label: 'NOAA SWPC Solar F10.7 cm Flux',
      fn: () => searchNoaaSwpcF107({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_swpc_sunspots: {
      label: 'NOAA SWPC Sunspot Cycle History',
      fn: () => searchNoaaSwpcSunspots({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    spaceflight_news_articles: {
      label: 'Spaceflight News Science Articles',
      fn: () => searchSpaceflightNewsArticles({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    spaceflight_news_reports: {
      label: 'Spaceflight News Mission Reports',
      fn: () => searchSpaceflightNewsReports({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    spaceflight_news_blogs: {
      label: 'Spaceflight News Research Blogs',
      fn: () => searchSpaceflightNewsBlogs({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    reactome_top_pathways: {
      label: 'Reactome Human Top Pathways',
      fn: () => searchReactomeTopPathways({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    reactome_species: {
      label: 'Reactome Model Species',
      fn: () => searchReactomeSpecies({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ensembl_species: {
      label: 'Ensembl Genome Species',
      fn: () => searchEnsemblSpecies({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gdc_annotations: {
      label: 'NCI GDC Genomic Annotations',
      fn: () => searchGdcAnnotations({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cbioportal_genes: {
      label: 'cBioPortal Oncology Genes',
      fn: () => searchCbioportalGenes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    obis_countries: {
      label: 'OBIS Marine Biodiversity Countries',
      fn: () => searchObisCountries({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    obis_areas: {
      label: 'OBIS Marine Biodiversity Areas',
      fn: () => searchObisAreas({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_swpc_regions: {
      label: 'NOAA SWPC Active Solar Regions',
      fn: () => searchNoaaSwpcRegions({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_swpc_kp_forecast: {
      label: 'NOAA SWPC Planetary K-index Forecast',
      fn: () => searchNoaaSwpcKpForecast({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_osd: {
      label: 'NASA OSDR',
      fn: () => searchNasaOsd({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ibge_pesquisas: {
      label: 'IBGE Pesquisas Oficiais',
      fn: () => searchIbgePesquisas({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ibge_noticias: {
      label: 'Agência IBGE Notícias',
      fn: () => searchIbgeNoticias({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bdmep_stations: {
      label: 'INMET Estações Meteorológicas',
      fn: () => searchBdmepStations({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_swpc_scales: {
      label: 'NOAA SWPC Scales (R/S/G)',
      fn: () => searchNoaaSwpcScales({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_donki_rbe: {
      label: 'NASA DONKI RBE',
      fn: () => searchNasaDonkiRbe({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nasa_donki_mpc: {
      label: 'NASA DONKI MPC',
      fn: () => searchNasaDonkiMpc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_swpc_predicted_sc: {
      label: 'NOAA SWPC Predicted Solar Cycle',
      fn: () => searchNoaaSwpcPredictedSc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ensembl_compara: {
      label: 'Ensembl Compara',
      fn: () => searchEnsemblCompara({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    wb_lending: {
      label: 'World Bank Lending Types',
      fn: () => searchWbLending({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    open_meteo_geo: {
      label: 'Open-Meteo Geocoding',
      fn: () => searchOpenMeteoGeo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    gbif_installations: {
      label: 'GBIF Hosting Installations',
      fn: () => searchGbifInstallations({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ibge_metadados: {
      label: 'IBGE Agregados & Séries Estatísticas',
      fn: () => searchIbgeMetadados({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ibge_paises: {
      label: 'IBGE Países & Indicadores',
      fn: () => searchIbgePaises({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ibge_estados: {
      label: 'IBGE Estados do Brasil',
      fn: () => searchIbgeEstados({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    camara_proposicoes: {
      label: 'Câmara dos Deputados — Proposições',
      fn: () => searchCamaraProposicoes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    camara_eventos: {
      label: 'Câmara dos Deputados — Eventos',
      fn: () => searchCamaraEventos({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bcb_sgs_selic: {
      label: 'Banco Central (SGS) — Selic',
      fn: () => searchBcbSgsSelic({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bcb_sgs_ipca: {
      label: 'Banco Central (SGS) — IPCA',
      fn: () => searchBcbSgsIpca({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bcb_sgs_pib: {
      label: 'Banco Central (SGS) — PIB Mensal',
      fn: () => searchBcbSgsPib({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bcb_sgs_cambio: {
      label: 'Banco Central (SGS) — Câmbio USD/BRL',
      fn: () => searchBcbSgsCambio({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fiocruz_dengue: {
      label: 'Fiocruz InfoDengue',
      fn: () => searchFiocruzDengue({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ebi_ols_ontologies: {
      label: 'EMBL-EBI OLS4 Ontologies',
      fn: () => searchEbiOlsOntologies({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usgs_m45_week: {
      label: 'USGS Earthquakes M4.5+ (7d)',
      fn: () => searchUsgsM45Week({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usgs_significant_month: {
      label: 'USGS Significant Earthquakes (30d)',
      fn: () => searchUsgsSignificantMonth({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usgs_all_day: {
      label: 'USGS Earthquakes (24h)',
      fn: () => searchUsgsAllDay({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    noaa_swpc_solar_prob: {
      label: 'NOAA SWPC Solar Probabilities',
      fn: () => searchNoaaSwpcSolarProb({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    inmet_estacoes_m: {
      label: 'INMET Estações Convencionais',
      fn: () => searchInmetEstacoesM({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    clinicaltrials_fields: {
      label: 'ClinicalTrials.gov Schema',
      fn: () => searchClinicaltrialsFields({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ibge_mesorregioes: {
      label: 'IBGE Mesorregiões',
      fn: () => searchIbgeMesorregioes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ibge_municipios: {
      label: 'IBGE Municípios',
      fn: () => searchIbgeMunicipios({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    camara_orgaos: {
      label: 'Câmara dos Deputados — Órgãos',
      fn: () => searchCamaraOrgaos({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    camara_frentes: {
      label: 'Câmara dos Deputados — Frentes',
      fn: () => searchCamaraFrentes({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bcb_sgs_cdi: {
      label: 'Banco Central (SGS) — CDI',
      fn: () => searchBcbSgsCdi({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bcb_sgs_igpm: {
      label: 'Banco Central (SGS) — IGP-M',
      fn: () => searchBcbSgsIgpm({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fiocruz_chikungunya: {
      label: 'Fiocruz Chikungunya',
      fn: () => searchFiocruzChikungunya({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dicionario_aberto: {
      label: 'Dicionário Aberto (PT)',
      fn: () => searchDicionarioAberto({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dicionario_aberto_prefix: {
      label: 'Dicionário Aberto (PT) — Prefixo',
      fn: () => searchDicionarioAbertoPrefix({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dicionario_aberto_infix: {
      label: 'Dicionário Aberto (PT) — Termo Interno',
      fn: () => searchDicionarioAbertoInfix({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dicionario_pt_free: {
      label: 'Free Dictionary API (PT)',
      fn: () => searchDicionarioPtFree({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    medlineplus_cid10: {
      label: 'MedlinePlus Connect (CID-10)',
      fn: () => searchMedlineplusCid10({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    medlineplus_cid10_es: {
      label: 'MedlinePlus Connect ES (CID-10)',
      fn: () => searchMedlineplusCid10Es({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    mydisease_info: {
      label: 'MyDisease.info (Doenças & CID)',
      fn: () => searchMydiseaseInfo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    open_targets_diseases: {
      label: 'Open Targets (Doenças)',
      fn: () => searchOpenTargetsDiseases({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ols4_doid: {
      label: 'Human Disease Ontology (DOID)',
      fn: () => searchOls4Doid({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ols4_mondo: {
      label: 'Mondo Disease Ontology',
      fn: () => searchOls4Mondo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ols4_ordo: {
      label: 'Orphanet Rare Disease (ORDO)',
      fn: () => searchOls4Ordo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    orphadata_cid: {
      label: 'Orphadata (Doenças Raras & CID)',
      fn: () => searchOrphadataCid({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    opencitations_index: {
      label: 'OpenCitations Index v2',
      fn: () => searchOpencitationsIndex({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    dicionario_aberto_suffix: {
      label: 'Dicionário Aberto (PT) — Sufixo',
      fn: () => searchDicionarioAbertoSuffix({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    freedict_en: {
      label: 'Free Dictionary API (EN)',
      fn: () => searchFreedictEn({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    freedict_es: {
      label: 'Free Dictionary API (ES)',
      fn: () => searchFreedictEs({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    datamuse_lexicon: {
      label: 'Datamuse Lexicon',
      fn: () => searchDatamuseLexicon({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    mygene_info: {
      label: 'MyGene.info',
      fn: () => searchMygeneInfo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    open_targets_targets: {
      label: 'Open Targets (Genes)',
      fn: () => searchOpenTargetsTargets({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    open_targets_drugs: {
      label: 'Open Targets (Fármacos)',
      fn: () => searchOpenTargetsDrugs({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ols4_ncit: {
      label: 'NCI Thesaurus (NCIT)',
      fn: () => searchOls4Ncit({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ols4_hp: {
      label: 'Human Phenotype Ontology (HPO)',
      fn: () => searchOls4Hp({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ols4_so: {
      label: 'Sequence Ontology (SO)',
      fn: () => searchOls4So({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    disease_sh_countries: {
      label: 'Disease.sh (COVID-19)',
      fn: () => searchDiseaseShCountries({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    brasilapi_isbn: {
      label: 'BrasilAPI / CBL (ISBN)',
      fn: () => searchBrasilApiIsbn({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openlibrary_isbn: {
      label: 'Open Library (ISBN)',
      fn: () => searchOpenLibraryIsbn({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    crossref_isbn: {
      label: 'Crossref Works (ISBN)',
      fn: () => searchCrossrefIsbn({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hathitrust_isbn: {
      label: 'HathiTrust (ISBN)',
      fn: () => searchHathiTrustIsbn({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    inventaire_isbn: {
      label: 'Inventaire (ISBN)',
      fn: () => searchInventaireIsbn({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openbd_isbn: {
      label: 'OpenBD ONIX (ISBN)',
      fn: () => searchOpenBdIsbn({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    loc_books_isbn: {
      label: 'Library of Congress (ISBN)',
      fn: () => searchLocBooksIsbn({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    crossref_issn: {
      label: 'Crossref Journals (ISSN)',
      fn: () => searchCrossrefIssn({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    crossref_issn_works: {
      label: 'Crossref Works (ISSN)',
      fn: () => searchCrossrefIssnWorks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    doaj_issn: {
      label: 'DOAJ Periódicos (ISSN)',
      fn: () => searchDoajIssn({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    doaj_articles_issn: {
      label: 'DOAJ Artigos (ISSN)',
      fn: () => searchDoajArticlesIssn({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hathitrust_issn: {
      label: 'HathiTrust (ISSN)',
      fn: () => searchHathiTrustIssn({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    nlm_catalog_issn: {
      label: 'NLM Catalog NCBI (ISSN)',
      fn: () => searchNlmCatalogIssn({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    europepmc_issn: {
      label: 'Europe PMC (ISSN)',
      fn: () => searchEuropePmcIssn({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openaire_graph_v2: {
      label: 'OpenAIRE Graph v2',
      fn: () => searchOpenAireGraphV2({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    joss_papers: {
      label: 'JOSS (Software Científico)',
      fn: () => searchJossPapers({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    scipost_pubs: {
      label: 'SciPost (Diamond OA)',
      fn: () => searchSciPostPubs({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_theses: {
      label: 'HAL — Teses',
      fn: () => searchHalTheses({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_comm: {
      label: 'HAL — Conferências',
      fn: () => searchHalComm({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_report: {
      label: 'HAL — Relatórios Técnicos',
      fn: () => searchHalReport({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_preprints: {
      label: 'Europe PMC — Preprints',
      fn: () => searchEpmcPreprints({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_reviews: {
      label: 'Europe PMC — Revisões',
      fn: () => searchEpmcReviews({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_clinical: {
      label: 'Europe PMC — Ensaios Clínicos',
      fn: () => searchEpmcClinical({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    opencitations_refs: {
      label: 'OpenCitations v2 (Referências)',
      fn: () => searchOpenCitationsRefs({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    opencitations_meta: {
      label: 'OpenCitations Meta v1',
      fn: () => searchOpenCitationsMeta({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    orcid_public: {
      label: 'ORCID — Pesquisadores',
      fn: () => searchOrcidPublic({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    datacite_dissertations: {
      label: 'DataCite — Teses & Dissertações',
      fn: () => searchDataciteDissertations({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    datacite_conference: {
      label: 'DataCite — Conferências',
      fn: () => searchDataciteConference({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_software: {
      label: 'Zenodo — Software',
      fn: () => searchZenodoSoftware({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_presentations: {
      label: 'Zenodo — Apresentações',
      fn: () => searchZenodoPresentations({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_posters: {
      label: 'Zenodo — Pôsteres',
      fn: () => searchZenodoPosters({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_datasets: {
      label: 'Zenodo — Datasets',
      fn: () => searchZenodoDatasets({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_hdr: {
      label: 'HAL — Teses HDR',
      fn: () => searchHalHdr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_book: {
      label: 'HAL — Livros Acadêmicos',
      fn: () => searchHalBook({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_chapter: {
      label: 'HAL — Capítulos de Livros',
      fn: () => searchHalChapter({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_preprint: {
      label: 'HAL — Preprints',
      fn: () => searchHalPreprint({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_meta: {
      label: 'Europe PMC — Meta-Análises',
      fn: () => searchEpmcMeta({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_systematic: {
      label: 'Europe PMC — Revisões Sistemáticas',
      fn: () => searchEpmcSystematic({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_cases: {
      label: 'Europe PMC — Relatos de Caso',
      fn: () => searchEpmcCases({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_haspdf: {
      label: 'Europe PMC — Open Access PDF',
      fn: () => searchEpmcHasPdf({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_openaccess: {
      label: 'Europe PMC — Open Access',
      fn: () => searchEpmcOpenAccess({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cordis_projects: {
      label: 'CORDIS / UE — Projetos',
      fn: () => searchCordisProjects({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cordis_results: {
      label: 'CORDIS / UE — Resultados',
      fn: () => searchCordisResults({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    loc_subjects: {
      label: 'Library of Congress — LCSH',
      fn: () => searchLocSubjects({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    loc_names: {
      label: 'Library of Congress — LCNAF',
      fn: () => searchLocNames({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    viaf_authorities: {
      label: 'VIAF / OCLC',
      fn: () => searchViafAuthorities({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openaire_datasets: {
      label: 'OpenAIRE — Datasets',
      fn: () => searchOpenaireDatasets({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openaire_software: {
      label: 'OpenAIRE — Software',
      fn: () => searchOpenaireSoftware({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openaire_other: {
      label: 'OpenAIRE — Outros Produtos',
      fn: () => searchOpenaireOther({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_software: {
      label: 'HAL — Software',
      fn: () => searchHalSoftware({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_poster: {
      label: 'HAL — Pôsteres',
      fn: () => searchHalPoster({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_lecture: {
      label: 'HAL — Aulas & Cursos',
      fn: () => searchHalLecture({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_mem: {
      label: 'HAL — Dissertações & Memórias',
      fn: () => searchHalMem({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_patent: {
      label: 'HAL — Patentes',
      fn: () => searchHalPatent({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_images: {
      label: 'Zenodo — Figuras & Imagens',
      fn: () => searchZenodoImages({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_videos: {
      label: 'Zenodo — Vídeos & Palestras',
      fn: () => searchZenodoVideos({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_lessons: {
      label: 'Zenodo — Materiais Didáticos',
      fn: () => searchZenodoLessons({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_workflow: {
      label: 'Zenodo — Workflows',
      fn: () => searchZenodoWorkflow({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_rct: {
      label: 'Europe PMC — Ensaios Randomizados',
      fn: () => searchEpmcRct({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_guideline: {
      label: 'Europe PMC — Diretrizes Clínicas',
      fn: () => searchEpmcGuideline({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_comparative: {
      label: 'Europe PMC — Estudos Comparativos',
      fn: () => searchEpmcComparative({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_multicenter: {
      label: 'Europe PMC — Estudos Multicêntricos',
      fn: () => searchEpmcMulticenter({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_observational: {
      label: 'Europe PMC — Estudos Observacionais',
      fn: () => searchEpmcObservational({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_validation: {
      label: 'Europe PMC — Estudos de Validação',
      fn: () => searchEpmcValidation({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openaire_oa_pubs: {
      label: 'OpenAIRE — Publicações OA',
      fn: () => searchOpenaireOaPubs({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_article: {
      label: 'Zenodo — Artigos',
      fn: () => searchZenodoArticle({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_preprint: {
      label: 'Zenodo — Preprints',
      fn: () => searchZenodoPreprint({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_report: {
      label: 'Zenodo — Relatórios',
      fn: () => searchZenodoReport({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_confpaper: {
      label: 'Zenodo — Conferências',
      fn: () => searchZenodoConfpaper({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_workingpaper: {
      label: 'Zenodo — Working Papers',
      fn: () => searchZenodoWorkingpaper({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_art: {
      label: 'HAL — Artigos',
      fn: () => searchHalArt({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_proceedings: {
      label: 'HAL — Anais',
      fn: () => searchHalProceedings({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_issue: {
      label: 'HAL — Números Especiais',
      fn: () => searchHalIssue({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_blog: {
      label: 'HAL — Blogs Científicos',
      fn: () => searchHalBlog({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_img: {
      label: 'HAL — Imagens Científicas',
      fn: () => searchHalImg({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_map: {
      label: 'HAL — Mapas Cartográficos',
      fn: () => searchHalMap({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_video: {
      label: 'HAL — Vídeos Científicos',
      fn: () => searchHalVideo({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_son: {
      label: 'HAL — Áudios Acadêmicos',
      fn: () => searchHalSon({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_editorial: {
      label: 'Europe PMC — Editoriais',
      fn: () => searchEpmcEditorial({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_letter: {
      label: 'Europe PMC — Cartas',
      fn: () => searchEpmcLetter({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_evaluation: {
      label: 'Europe PMC — Estudos de Avaliação',
      fn: () => searchEpmcEvaluation({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_pragmatic: {
      label: 'Europe PMC — Ensaios Pragmáticos',
      fn: () => searchEpmcPragmatic({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_phase1: {
      label: 'Europe PMC — Fase I',
      fn: () => searchEpmcPhase1({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_phase2: {
      label: 'Europe PMC — Fase II',
      fn: () => searchEpmcPhase2({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_phase3: {
      label: 'Europe PMC — Fase III',
      fn: () => searchEpmcPhase3({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_historical: {
      label: 'Europe PMC — Artigos Históricos',
      fn: () => searchEpmcHistorical({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_techreport: {
      label: 'Europe PMC — Relatórios Técnicos',
      fn: () => searchEpmcTechreport({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_consensus: {
      label: 'Europe PMC — Consensos Clínicos',
      fn: () => searchEpmcConsensus({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    idref_sudoc: {
      label: 'IdRef / ABES — Autoridades Acadêmicas',
      fn: () => searchIdrefSudoc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    data_gouv_fr: {
      label: 'data.gouv.fr — Datasets Públicos',
      fn: () => searchDataGouvFr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uk_data_gov: {
      label: 'data.gov.uk — Dados Abertos',
      fn: () => searchUkDataGov({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ca_open_gov: {
      label: 'Open Government Canada — Dados Científicos',
      fn: () => searchCaOpenGov({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_datamanagementplan: {
      label: 'Zenodo — Planos de Gestão de Dados',
      fn: () => searchZenodoDatamanagementplan({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_proposal: {
      label: 'Zenodo — Propostas de Pesquisa',
      fn: () => searchZenodoProposal({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_softwaredoc: {
      label: 'Zenodo — Documentação de Software',
      fn: () => searchZenodoSoftwaredoc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_taxonomictreatment: {
      label: 'Zenodo — Tratamentos Taxonômicos',
      fn: () => searchZenodoTaxonomictreatment({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_book_section: {
      label: 'Zenodo — Capítulos de Livro',
      fn: () => searchZenodoBookSection({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_deliverable: {
      label: 'Zenodo — Entregáveis de Projeto',
      fn: () => searchZenodoDeliverable({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_annotation: {
      label: 'Zenodo — Coleções de Anotações',
      fn: () => searchZenodoAnnotation({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_diagram: {
      label: 'Zenodo — Diagramas Científicos',
      fn: () => searchZenodoDiagram({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_photo: {
      label: 'Zenodo — Fotografias Científicas',
      fn: () => searchZenodoPhoto({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_plot: {
      label: 'Zenodo — Gráficos & Plots',
      fn: () => searchZenodoPlot({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    zenodo_other: {
      label: 'Zenodo — Outros Recursos Científicos',
      fn: () => searchZenodoOther({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_notice: {
      label: 'HAL Science Ouverte — Registros Bibliográficos',
      fn: () => searchHalNotice({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_other: {
      label: 'HAL Science Ouverte — Outras Publicações',
      fn: () => searchHalOther({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hal_trad: {
      label: 'HAL Science Ouverte — Traduções Acadêmicas',
      fn: () => searchHalTrad({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_comment: {
      label: 'Europe PMC — Comentários Científicos',
      fn: () => searchEpmcComment({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_erratum: {
      label: 'Europe PMC — Erratas Publicadas',
      fn: () => searchEpmcErratum({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_phase4: {
      label: 'Europe PMC — Ensaios Clínicos Fase IV',
      fn: () => searchEpmcPhase4({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_controlled_trial: {
      label: 'Europe PMC — Ensaios Clínicos Controlados',
      fn: () => searchEpmcControlledTrial({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_biography: {
      label: 'Europe PMC — Biografias Científicas',
      fn: () => searchEpmcBiography({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_retracted: {
      label: 'Europe PMC — Publicações Retratadas',
      fn: () => searchEpmcRetracted({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_meta_oa: {
      label: 'Europe PMC — Meta-Análises Open Access',
      fn: () => searchEpmcMetaOa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_twin_study: {
      label: 'Europe PMC — Estudos com Gêmeos',
      fn: () => searchEpmcTwinStudy({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_equivalence_trial: {
      label: 'Europe PMC — Ensaios de Equivalência',
      fn: () => searchEpmcEquivalenceTrial({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_clinical_study: {
      label: 'Europe PMC — Estudos Clínicos',
      fn: () => searchEpmcClinicalStudy({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_dataset: {
      label: 'Europe PMC — Conjuntos de Dados',
      fn: () => searchEpmcDataset({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_systematic_oa: {
      label: 'Europe PMC — Revisões Sistemáticas OA',
      fn: () => searchEpmcSystematicOa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_case_oa: {
      label: 'Europe PMC — Relatos de Caso Open Access',
      fn: () => searchEpmcCaseOa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hf_datasets: {
      label: 'Hugging Face — Datasets Científicos & IA',
      fn: () => searchHfDatasets({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hf_models: {
      label: 'Hugging Face — Modelos Científicos & Biomédicos',
      fn: () => searchHfModels({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hf_spaces: {
      label: 'Hugging Face — Spaces & Demos Científicas',
      fn: () => searchHfSpaces({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openml_datasets: {
      label: 'OpenML — Datasets de Machine Learning',
      fn: () => searchOpenmlDatasets({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openml_tasks: {
      label: 'OpenML — Tarefas & Benchmarks ML',
      fn: () => searchOpenmlTasks({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openml_flows: {
      label: 'OpenML — Algoritmos & Pipelines (Flows)',
      fn: () => searchOpenmlFlows({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    github_sci_repos: {
      label: 'GitHub — Repositórios de Computação Científica',
      fn: () => searchGithubSciRepos({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    crates_sci: {
      label: 'crates.io — Bibliotecas Científicas Rust',
      fn: () => searchCratesSci({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openaire_oa_datasets: {
      label: 'OpenAIRE Graph v2 — Datasets Open Access',
      fn: () => searchOpenaireOaDatasets({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    openaire_oa_software: {
      label: 'OpenAIRE Graph v2 — Software Open Access',
      fn: () => searchOpenaireOaSoftware({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    plos_biology: {
      label: 'PLOS Biology',
      fn: () => searchPlosBiology({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    plos_medicine: {
      label: 'PLOS Medicine',
      fn: () => searchPlosMedicine({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    plos_genetics: {
      label: 'PLOS Genetics',
      fn: () => searchPlosGenetics({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    plos_pathogens: {
      label: 'PLOS Pathogens',
      fn: () => searchPlosPathogens({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    plos_compbiol: {
      label: 'PLOS Computational Biology',
      fn: () => searchPlosCompbiol({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    plos_ntd: {
      label: 'PLOS Neglected Tropical Diseases',
      fn: () => searchPlosNtd({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    plos_one_oa: {
      label: 'PLOS ONE (Acesso Aberto)',
      fn: () => searchPlosOneOa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    plos_research_articles: {
      label: 'PLOS — Artigos de Pesquisa',
      fn: () => searchPlosResearchArticles({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    plos_reviews: {
      label: 'PLOS — Artigos de Revisão',
      fn: () => searchPlosReviews({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_clinical_conf: {
      label: 'Europe PMC — Conferências Clínicas',
      fn: () => searchEpmcClinicalConf({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_guideline_oa: {
      label: 'Europe PMC — Diretrizes Clínicas OA',
      fn: () => searchEpmcGuidelineOa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_rct_oa: {
      label: 'Europe PMC — Ensaios Randomizados OA',
      fn: () => searchEpmcRctOa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_review_oa: {
      label: 'Europe PMC — Revisões Open Access',
      fn: () => searchEpmcReviewOa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_clinical_oa: {
      label: 'Europe PMC — Ensaios Clínicos OA',
      fn: () => searchEpmcClinicalOa({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_nonus_funded: {
      label: 'Europe PMC — Financiamento Internacional',
      fn: () => searchEpmcNonusFunded({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_nih_funded: {
      label: 'Europe PMC — Financiamento NIH Extramural',
      fn: () => searchEpmcNihFunded({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_news: {
      label: 'Europe PMC — Notícias Científicas',
      fn: () => searchEpmcNews({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_lecture: {
      label: 'Europe PMC — Aulas & Palestras',
      fn: () => searchEpmcLecture({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    epmc_intro_journal: {
      label: 'Europe PMC — Artigos Introdutórios',
      fn: () => searchEpmcIntroJournal({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fgv_sp_dspace: {
      label: 'FGV Repositório Digital (SP)',
      fn: () => searchFgvSpDspace({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usp_oasisbr: {
      label: 'USP — Universidade de São Paulo',
      fn: () => searchUspOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unicamp_oasisbr: {
      label: 'Unicamp — Univ. Estadual de Campinas',
      fn: () => searchUnicampOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_oasisbr: {
      label: 'UNESP — Produção & Teses (SP)',
      fn: () => searchUnespOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    pucsp_oasisbr: {
      label: 'PUC-SP — Pontifícia Univ. Católica de SP',
      fn: () => searchPucspOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufscar_oasisbr: {
      label: 'UFSCar — Produção Científica (SP)',
      fn: () => searchUfscarOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ipen_sp_oasisbr: {
      label: 'IPEN/USP — Energia e Tecnologia Nuclear',
      fn: () => searchIpenSpOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsp_oasisbr: {
      label: 'IFSP — Instituto Federal de São Paulo',
      fn: () => searchIfspOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unoeste_sp_oasisbr: {
      label: 'UNOESTE — Univ. do Oeste Paulista',
      fn: () => searchUnoesteSpOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unitau_sp_oasisbr: {
      label: 'UNITAU — Universidade de Taubaté',
      fn: () => searchUnitauSpOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    famerp_sp_oasisbr: {
      label: 'FAMERP — Fac. de Medicina de SJRP',
      fn: () => searchFamerpSpOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniso_sp_oasisbr: {
      label: 'UNISO — Universidade de Sorocaba',
      fn: () => searchUnisoSpOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifesp_epmc: {
      label: 'UNIFESP — Univ. Federal de São Paulo',
      fn: () => searchUnifespEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufabc_epmc: {
      label: 'UFABC — Univ. Federal do ABC',
      fn: () => searchUfabcEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    butantan_epmc: {
      label: 'Instituto Butantan (SP)',
      fn: () => searchButantanEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    einstein_sp_epmc: {
      label: 'Hospital Israelita Albert Einstein (SP)',
      fn: () => searchEinsteinSpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ita_sp_crossref: {
      label: 'ITA — Inst. Tecnológico de Aeronáutica',
      fn: () => searchItaSpCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    inpe_sp_crossref: {
      label: 'INPE — Pesquisas Espaciais (SP)',
      fn: () => searchInpeSpCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    insper_sp_crossref: {
      label: 'Insper — Ensino e Pesquisa (SP)',
      fn: () => searchInsperSpCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unip_sp_crossref: {
      label: 'UNIP — Universidade Paulista',
      fn: () => searchUnipSpCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifafibe_nwsp_oasisbr: {
      label: 'UNIFAFIBE — Bebedouro (Noroeste SP)',
      fn: () => searchUnifafibeNwspOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    faceres_nwsp_oasisbr: {
      label: 'FACERES — Medicina SJRP',
      fn: () => searchFaceresNwspOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_nwsp_oasisbr: {
      label: 'FATEC / CPS — Tecnologia SP (Noroeste)',
      fn: () => searchFatecNwspOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hospital_amor_barretos_epmc: {
      label: 'Hospital de Amor / Barretos',
      fn: () => searchHospitalAmorBarretosEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_ibilce_epmc: {
      label: 'UNESP IBILCE — São José do Rio Preto',
      fn: () => searchUnespIbilceEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_ilha_solteira_epmc: {
      label: 'UNESP FEIS — Ilha Solteira',
      fn: () => searchUnespIlhaSolteiraEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    facisb_barretos_epmc: {
      label: 'FACISB — Ciências da Saúde de Barretos',
      fn: () => searchFacisbBarretosEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifipa_catanduva_epmc: {
      label: 'UNIFIPA / FAMECA — Catanduva',
      fn: () => searchUnifipaCatanduvaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unilago_sjrp_epmc: {
      label: 'UNILAGO — Grandes Lagos (SJRP)',
      fn: () => searchUnilagoSjrpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_aracatuba_crossref: {
      label: 'UNESP Araçatuba (FOA / FMVA)',
      fn: () => searchUnespAracatubaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unirp_sjrp_crossref: {
      label: 'UNIRP — Rio Preto (Noroeste SP)',
      fn: () => searchUnirpSjrpCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifeb_barretos_crossref: {
      label: 'UNIFEB — Barretos (Noroeste SP)',
      fn: () => searchUnifebBarretosCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unisalesiano_aracatuba_crossref: {
      label: 'UniSALESIANO — Araçatuba e Região',
      fn: () => searchUnisalesianoAracatubaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unitoledo_aracatuba_crossref: {
      label: 'UniToledo — Araçatuba',
      fn: () => searchUnitoledoAracatubaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    univ_brasil_fernandopolis_crossref: {
      label: 'Universidade Brasil — Fernandópolis',
      fn: () => searchUnivBrasilFernandopolisCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unijales_nwsp_crossref: {
      label: 'Polo Acadêmico de Jales (Noroeste SP)',
      fn: () => searchUnijalesNwspCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    catanduva_nwsp_crossref: {
      label: 'Polo Acadêmico de Catanduva',
      fn: () => searchCatanduvaNwspCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    birigui_nwsp_crossref: {
      label: 'Polo Acadêmico de Birigui',
      fn: () => searchBiriguiNwspCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniara_nwsp_oasisbr: {
      label: 'UNIARA — Universidade de Araraquara',
      fn: () => searchUniaraNwspOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_jaboticabal_epmc: {
      label: 'UNESP FCAV — Jaboticabal',
      fn: () => searchUnespJaboticabalEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    funfarme_hb_sjrp_epmc: {
      label: 'Hospital de Base / FUNFARME (SJRP)',
      fn: () => searchFunfarmeHbSjrpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    santa_casa_sjrp_epmc: {
      label: 'Santa Casa de São José do Rio Preto',
      fn: () => searchSantaCasaSjrpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    santa_casa_barretos_epmc: {
      label: 'Santa Casa de Barretos (Noroeste SP)',
      fn: () => searchSantaCasaBarretosEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    adolfo_lutz_sjrp_epmc: {
      label: 'Instituto Adolfo Lutz — SJRP',
      fn: () => searchAdolfoLutzSjrpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    apta_nwsp_epmc: {
      label: 'APTA — Polo Regional Noroeste Paulista',
      fn: () => searchAptaNwspEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unorp_sjrp_epmc: {
      label: 'UNORP — Norte Paulista (SJRP)',
      fn: () => searchUnorpSjrpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifunec_sfs_crossref: {
      label: 'UNIFUNEC — Santa Fé do Sul',
      fn: () => searchUnifunecSfsCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    funepe_penapolis_crossref: {
      label: 'FUNEPE — Penápolis',
      fn: () => searchFunepePenapolisCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    andradina_fea_crossref: {
      label: 'Polo Acadêmico de Andradina',
      fn: () => searchAndradinaFeaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    taquaritinga_fatec_crossref: {
      label: 'FATEC / ITQ — Taquaritinga',
      fn: () => searchTaquaritingaFatecCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsp_barretos_crossref: {
      label: 'IFSP — Câmpus Barretos',
      fn: () => searchIfspBarretosCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsp_votuporanga_crossref: {
      label: 'IFSP — Câmpus Votuporanga',
      fn: () => searchIfspVotuporangaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_aracatuba_crossref: {
      label: 'FATEC Araçatuba',
      fn: () => searchFatecAracatubaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_jales_crossref: {
      label: 'FATEC Jales',
      fn: () => searchFatecJalesCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_rio_preto_epmc: {
      label: 'FATEC São José do Rio Preto',
      fn: () => searchFatecRioPretoEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    santa_casa_votuporanga_epmc: {
      label: 'Santa Casa de Votuporanga',
      fn: () => searchSantaCasaVotuporangaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    santa_casa_catanduva_epmc: {
      label: 'Santa Casa de Catanduva',
      fn: () => searchSantaCasaCatanduvaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    beneficencia_port_sjrp_epmc: {
      label: 'Beneficência Portuguesa de SJRP',
      fn: () => searchBeneficenciaPortSjrpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_araraquara_epmc: {
      label: 'UNESP Araraquara (FOAr/FCF/IQ/FCLAr)',
      fn: () => searchUnespAraraquaraEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    imes_catanduva_crossref: {
      label: 'IMES Catanduva',
      fn: () => searchImesCatanduvaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_catanduva_crossref: {
      label: 'FATEC Catanduva',
      fn: () => searchFatecCatanduvaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_bebedouro_crossref: {
      label: 'FATEC Bebedouro',
      fn: () => searchFatecBebedouroCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_jaboticabal_crossref: {
      label: 'FATEC Jaboticabal',
      fn: () => searchFatecJaboticabalCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_matao_crossref: {
      label: 'FATEC Matão',
      fn: () => searchFatecMataoCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsp_catanduva_crossref: {
      label: 'IFSP — Câmpus Catanduva',
      fn: () => searchIfspCatanduvaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsp_birigui_crossref: {
      label: 'IFSP — Câmpus Birigui',
      fn: () => searchIfspBiriguiCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    apta_colina_crossref: {
      label: 'APTA Colina — Polo Regional',
      fn: () => searchAptaColinaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    apta_pindorama_crossref: {
      label: 'APTA Pindorama — Polo Regional',
      fn: () => searchAptaPindoramaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fafram_ituverava_crossref: {
      label: 'FAFRAM — Ituverava',
      fn: () => searchFaframItuveravaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    bebedouro_polo_crossref: {
      label: 'Polo Acadêmico de Bebedouro',
      fn: () => searchBebedouroPoloCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_bauru_epmc: {
      label: 'UNESP Bauru (FEB / FC / FAAC)',
      fn: () => searchUnespBauruEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_prudente_epmc: {
      label: 'UNESP Presidente Prudente (FCT)',
      fn: () => searchUnespPrudenteEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unaerp_rp_epmc: {
      label: 'UNAERP — Ribeirão Preto',
      fn: () => searchUnaerpRpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_assis_epmc: {
      label: 'UNESP Assis (FCL)',
      fn: () => searchUnespAssisEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    lauro_souza_lima_epmc: {
      label: 'Instituto Lauro de Souza Lima (Bauru)',
      fn: () => searchLauroSouzaLimaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    famema_marilia_epmc: {
      label: 'FAMEMA — Medicina de Marília',
      fn: () => searchFamemaMariliaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_dracena_epmc: {
      label: 'UNESP Dracena (FCAT)',
      fn: () => searchUnespDracenaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_marilia_epmc: {
      label: 'UNESP Marília (FFC)',
      fn: () => searchUnespMariliaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_franca_epmc: {
      label: 'UNESP Franca (FCHS)',
      fn: () => searchUnespFrancaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unicep_sao_carlos_epmc: {
      label: 'UNICEP — São Carlos',
      fn: () => searchUnicepSaoCarlosEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifai_adamantina_epmc: {
      label: 'UNIFAI — Adamantina',
      fn: () => searchUnifaiAdamantinaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fema_assis_epmc: {
      label: 'FEMA — Assis',
      fn: () => searchFemaAssisEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_lins_crossref: {
      label: 'FATEC Lins',
      fn: () => searchFatecLinsCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_bauru_crossref: {
      label: 'FATEC Bauru',
      fn: () => searchFatecBauruCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_marilia_crossref: {
      label: 'FATEC Marília',
      fn: () => searchFatecMariliaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_sertaozinho_crossref: {
      label: 'FATEC Sertãozinho',
      fn: () => searchFatecSertaozinhoCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsp_araraquara_crossref: {
      label: 'IFSP — Câmpus Araraquara',
      fn: () => searchIfspAraraquaraCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsp_matao_crossref: {
      label: 'IFSP — Câmpus Matão',
      fn: () => searchIfspMataoCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fib_bauru_crossref: {
      label: 'FIB — Faculdades Integradas de Bauru',
      fn: () => searchFibBauruCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    moura_lacerda_rp_crossref: {
      label: 'Moura Lacerda — Ribeirão Preto',
      fn: () => searchMouraLacerdaRpCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_botucatu_epmc: {
      label: 'UNESP Botucatu (FMB / FMVZ / FCA / IBB)',
      fn: () => searchUnespBotucatuEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usp_fob_bauru_epmc: {
      label: 'USP FOB — Odontologia de Bauru',
      fn: () => searchUspFobBauruEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_rio_claro_epmc: {
      label: 'UNESP Rio Claro (IB / IGCE)',
      fn: () => searchUnespRioClaroEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usp_ffclrp_rp_epmc: {
      label: 'USP FFCLRP — Ribeirão Preto',
      fn: () => searchUspFfclrpRpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usp_fcfrp_rp_epmc: {
      label: 'USP FCFRP — Farmácia de Ribeirão Preto',
      fn: () => searchUspFcfrpRpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usp_fmrp_rp_epmc: {
      label: 'USP FMRP — Medicina de Ribeirão Preto',
      fn: () => searchUspFmrpRpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usp_hrac_bauru_epmc: {
      label: 'USP HRAC — Centrinho de Bauru',
      fn: () => searchUspHracBauruEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unisagrado_bauru_epmc: {
      label: 'UNISAGRADO — Bauru (SP)',
      fn: () => searchUnisagradoBauruEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifio_ourinhos_epmc: {
      label: 'UNIFIO — Ourinhos (SP)',
      fn: () => searchUnifioOurinhosEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usp_ifsc_sao_carlos_epmc: {
      label: 'USP IFSC — Física de São Carlos',
      fn: () => searchUspIfscSaoCarlosEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usp_forp_rp_epmc: {
      label: 'USP FORP — Odontologia de Ribeirão Preto',
      fn: () => searchUspForpRpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usp_iqsc_sao_carlos_epmc: {
      label: 'USP IQSC — Química de São Carlos',
      fn: () => searchUspIqscSaoCarlosEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_rosana_epmc: {
      label: 'UNESP Rosana (Engenharia e Turismo)',
      fn: () => searchUnespRosanaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifacef_franca_epmc: {
      label: 'Uni-FACEF — Franca (SP)',
      fn: () => searchUnifacefFrancaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_garca_crossref: {
      label: 'FATEC Garça (SP)',
      fn: () => searchFatecGarcaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_adamantina_crossref: {
      label: 'FATEC Adamantina (SP)',
      fn: () => searchFatecAdamantinaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_jahu_crossref: {
      label: 'FATEC Jahu (SP)',
      fn: () => searchFatecJahuCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsp_sertaozinho_crossref: {
      label: 'IFSP — Câmpus Sertãozinho',
      fn: () => searchIfspSertaozinhoCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    faccat_tupa_crossref: {
      label: 'FACCAT — Faculdades de Tupã (SP)',
      fn: () => searchFaccatTupaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    univem_marilia_crossref: {
      label: 'UNIVEM — Centro Univ. de Marília (SP)',
      fn: () => searchUnivemMariliaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifev_votuporanga_epmc: {
      label: 'UNIFEV — Centro Univ. de Votuporanga (SP)',
      fn: () => searchUnifevVotuporangaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    santa_casa_jales_epmc: {
      label: 'Santa Casa de Jales (Noroeste SP)',
      fn: () => searchSantaCasaJalesEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unimar_marilia_epmc: {
      label: 'UNIMAR — Universidade de Marília (SP)',
      fn: () => searchUnimarMariliaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifran_franca_epmc: {
      label: 'UNIFRAN — Universidade de Franca (SP)',
      fn: () => searchUnifranFrancaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    barao_maua_rp_epmc: {
      label: 'Centro Univ. Barão de Mauá (Ribeirão Preto)',
      fn: () => searchBaraoMauaRpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hospital_amaral_carvalho_epmc: {
      label: 'Hospital Amaral Carvalho — Jaú (SP)',
      fn: () => searchHospitalAmaralCarvalhoEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    santa_casa_araraquara_epmc: {
      label: 'Santa Casa de Araraquara (SP)',
      fn: () => searchSantaCasaAraraquaraEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    santa_casa_bauru_epmc: {
      label: 'Santa Casa de Bauru (SP)',
      fn: () => searchSantaCasaBauruEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    he_bauru_epmc: {
      label: 'Hospital Estadual de Bauru (SP)',
      fn: () => searchHeBauruEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    santa_casa_marilia_epmc: {
      label: 'Santa Casa de Marília (SP)',
      fn: () => searchSantaCasaMariliaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    santa_casa_rp_epmc: {
      label: 'Santa Casa de Ribeirão Preto (SP)',
      fn: () => searchSantaCasaRpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hcrp_usp_epmc: {
      label: 'HC-FMRP-USP — Hospital das Clínicas de Ribeirão Preto',
      fn: () => searchHcrpUspEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_ourinhos_epmc: {
      label: 'UNESP — Câmpus de Ourinhos (SP)',
      fn: () => searchUnespOurinhosEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unip_araraquara_epmc: {
      label: 'UNIP — Câmpus Araraquara (SP)',
      fn: () => searchUnipAraraquaraEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_barretos_crossref: {
      label: 'FATEC Barretos (Noroeste SP)',
      fn: () => searchFatecBarretosCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_araraquara_crossref: {
      label: 'FATEC Araraquara (SP)',
      fn: () => searchFatecAraraquaraCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsp_ilha_solteira_crossref: {
      label: 'IFSP — Câmpus Ilha Solteira (Noroeste SP)',
      fn: () => searchIfspIlhaSolteiraCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsp_epitacio_crossref: {
      label: 'IFSP — Câmpus Presidente Epitácio (SP)',
      fn: () => searchIfspEpitacioCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsp_botucatu_crossref: {
      label: 'IFSP — Câmpus Botucatu (SP)',
      fn: () => searchIfspBotucatuCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_tupa_crossref: {
      label: 'UNESP — Câmpus de Tupã (FCE / Alta Paulista)',
      fn: () => searchUnespTupaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usp_eerp_rp_epmc: {
      label: 'USP EERP — Escola de Enfermagem de Ribeirão Preto',
      fn: () => searchUspEerpRpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usp_fearp_rp_epmc: {
      label: 'USP FEA-RP — Economia e Administração (Ribeirão Preto)',
      fn: () => searchUspFearpRpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hemocentro_rp_epmc: {
      label: 'Hemocentro de Ribeirão Preto (SP)',
      fn: () => searchHemocentroRpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usp_eesc_sao_carlos_epmc: {
      label: 'USP EESC — Engenharia de São Carlos',
      fn: () => searchUspEescSaoCarlosEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    embrapa_pec_sudeste_epmc: {
      label: 'Embrapa Pecuária Sudeste — São Carlos (SP)',
      fn: () => searchEmbrapaPecSudesteEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    santa_casa_franca_epmc: {
      label: 'Santa Casa de Franca (SP)',
      fn: () => searchSantaCasaFrancaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    anhanguera_rp_epmc: {
      label: 'Anhanguera — Ribeirão Preto (SP)',
      fn: () => searchAnhangueraRpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    estacio_rp_epmc: {
      label: 'Estácio — Ribeirão Preto (SP)',
      fn: () => searchEstacioRpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hc_botucatu_epmc: {
      label: 'HC-FMB-UNESP — Hospital das Clínicas de Botucatu',
      fn: () => searchHcBotucatuEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hc_marilia_epmc: {
      label: 'HC-FAMEMA — Hospital das Clínicas de Marília',
      fn: () => searchHcMariliaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hb_bauru_epmc: {
      label: 'Hospital de Base de Bauru (SP)',
      fn: () => searchHbBauruEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    famesp_botucatu_epmc: {
      label: 'FAMESP — Botucatu (SP)',
      fn: () => searchFamespBotucatuEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_sorocaba_epmc: {
      label: 'UNESP — Câmpus de Sorocaba (ICTS)',
      fn: () => searchUnespSorocabaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_sjc_epmc: {
      label: 'UNESP — Câmpus de São José dos Campos (ICT)',
      fn: () => searchUnespSjcEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_registro_epmc: {
      label: 'UNESP — Câmpus de Registro (SP)',
      fn: () => searchUnespRegistroEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_itapeva_epmc: {
      label: 'UNESP — Câmpus de Itapeva (SP)',
      fn: () => searchUnespItapevaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_guaratingueta_epmc: {
      label: 'UNESP — Câmpus de Guaratinguetá (FEG)',
      fn: () => searchUnespGuaratinguetaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifeob_sjbg_epmc: {
      label: 'UNIFEOB — São João da Boa Vista (SP)',
      fn: () => searchUnifeobSjbgEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsp_piracicaba_crossref: {
      label: 'IFSP — Câmpus Piracicaba (SP)',
      fn: () => searchIfspPiracicabaCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsp_registro_crossref: {
      label: 'IFSP — Câmpus Registro (SP)',
      fn: () => searchIfspRegistroCrossref({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ha_barretos_irc_epmc: {
      label: 'CPOM Barretos — Oncologia Molecular (Noroeste SP)',
      fn: () => searchHaBarretosIrcEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_feis_epmc: {
      label: 'UNESP FEIS — Engenharia de Ilha Solteira (Noroeste SP)',
      fn: () => searchUnespFeisEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_fcav_epmc: {
      label: 'UNESP FCAV — Agrárias e Veterinária (Jaboticabal)',
      fn: () => searchUnespFcavEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_fcl_araraquara_epmc: {
      label: 'UNESP FCLAr — Ciências e Letras (Araraquara)',
      fn: () => searchUnespFclAraraquaraEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_bauru_fc_epmc: {
      label: 'UNESP FC — Faculdade de Ciências de Bauru',
      fn: () => searchUnespBauruFcEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_fmvz_botucatu_epmc: {
      label: 'UNESP FMVZ — Veterinária e Zootecnia (Botucatu)',
      fn: () => searchUnespFmvzBotucatuEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_ibb_botucatu_epmc: {
      label: 'UNESP IBB — Instituto de Biociências (Botucatu)',
      fn: () => searchUnespIbbBotucatuEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_fca_botucatu_epmc: {
      label: 'UNESP FCA — Ciências Agronômicas (Botucatu)',
      fn: () => searchUnespFcaBotucatuEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_fct_epmc: {
      label: 'UNESP FCT — Ciência e Tecnologia (Presidente Prudente)',
      fn: () => searchUnespFctEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_botucatu_epmc: {
      label: 'FATEC Botucatu (SP)',
      fn: () => searchFatecBotucatuEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usp_esalq_piracicaba_epmc: {
      label: 'USP ESALQ — Agricultura Luiz de Queiroz (Piracicaba)',
      fn: () => searchUspEsalqPiracicabaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usp_cena_piracicaba_epmc: {
      label: 'USP CENA — Energia Nuclear na Agricultura (Piracicaba)',
      fn: () => searchUspCenaPiracicabaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fop_unicamp_epmc: {
      label: 'UNICAMP FOP — Odontologia de Piracicaba',
      fn: () => searchFopUnicampEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    puccamp_epmc: {
      label: 'PUC-Campinas — Pontifícia Univ. Católica de Campinas',
      fn: () => searchPuccampEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unimep_piracicaba_epmc: {
      label: 'UNIMEP — Universidade Metodista de Piracicaba',
      fn: () => searchUnimepPiracicabaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    slmandic_campinas_epmc: {
      label: 'São Leopoldo Mandic — Campinas (SP)',
      fn: () => searchSlmandicCampinasEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ital_campinas_epmc: {
      label: 'ITAL — Instituto de Tecnologia de Alimentos (Campinas)',
      fn: () => searchItalCampinasEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    embrapa_meio_amb_epmc: {
      label: 'Embrapa Meio Ambiente — Jaguariúna (SP)',
      fn: () => searchEmbrapaMeioAmbEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    usf_oasisbr: {
      label: 'USF — Universidade São Francisco (SP)',
      fn: () => searchUsfOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unisantos_oasisbr: {
      label: 'UNISANTOS — Univ. Católica de Santos (SP)',
      fn: () => searchUnisantosOasisbr({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_fcfar_epmc: {
      label: 'UNESP FCFAr — Farmácia de Araraquara',
      fn: () => searchUnespFcfarEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_foar_epmc: {
      label: 'UNESP FOAr — Odontologia de Araraquara',
      fn: () => searchUnespFoarEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_iq_araraquara_epmc: {
      label: 'UNESP IQ — Química de Araraquara',
      fn: () => searchUnespIqAraraquaraEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_araraquara_bio_epmc: {
      label: 'UNESP Araraquara — Bioquímica e Biotecnologia',
      fn: () => searchUnespAraraquaraBioEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_fmb_botucatu_epmc: {
      label: 'UNESP FMB — Faculdade de Medicina de Botucatu',
      fn: () => searchUnespFmbBotucatuEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_feb_bauru_epmc: {
      label: 'UNESP FEB — Engenharia de Bauru',
      fn: () => searchUnespFebBauruEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_fcl_assis_epmc: {
      label: 'UNESP FCL — Ciências e Letras de Assis',
      fn: () => searchUnespFclAssisEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_ib_rc_epmc: {
      label: 'UNESP IB — Instituto de Biociências de Rio Claro',
      fn: () => searchUnespIbRcEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_igce_rc_epmc: {
      label: 'UNESP IGCE — Geociências e Exatas (Rio Claro)',
      fn: () => searchUnespIgceRcEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    famerp_epmc: {
      label: 'FAMERP — Medicina de SJRP (Europe PMC)',
      fn: () => searchFamerpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    faceres_epmc: {
      label: 'FACERES — Medicina de SJRP (Europe PMC)',
      fn: () => searchFaceresEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unirp_epmc: {
      label: 'UNIRP — Centro Univ. de Rio Preto (Europe PMC)',
      fn: () => searchUnirpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifeb_epmc: {
      label: 'UNIFEB — Barretos (Europe PMC)',
      fn: () => searchUnifebEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    uniara_epmc: {
      label: 'UNIARA — Araraquara (Europe PMC)',
      fn: () => searchUniaraEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unifafibe_beb_epmc: {
      label: 'UNIFAFIBE — Bebedouro (Europe PMC)',
      fn: () => searchUnifafibeBebEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    centro_onco_rp_epmc: {
      label: 'InORP / Oncologia Ribeirão Preto (SP)',
      fn: () => searchCentroOncoRpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    cnpem_campinas_epmc: {
      label: 'CNPEM — Energia e Materiais (Campinas)',
      fn: () => searchCnpemCampinasEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    iac_campinas_epmc: {
      label: 'IAC — Instituto Agronômico de Campinas',
      fn: () => searchIacCampinasEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fmj_jundiai_epmc: {
      label: 'FMJ — Faculdade de Medicina de Jundiaí',
      fn: () => searchFmjJundiaiEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ifsp_campinas_epmc: {
      label: 'IFSP — Câmpus Campinas (Europe PMC)',
      fn: () => searchIfspCampinasEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hr_prudente_epmc: {
      label: 'HRPP — Hospital Regional de Presidente Prudente',
      fn: () => searchHrPrudenteEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unip_bauru_epmc: {
      label: 'UNIP — Câmpus Bauru (Europe PMC)',
      fn: () => searchUnipBauruEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unip_campinas_epmc: {
      label: 'UNIP — Câmpus Campinas (Europe PMC)',
      fn: () => searchUnipCampinasEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unip_sorocaba_epmc: {
      label: 'UNIP — Câmpus Sorocaba (Europe PMC)',
      fn: () => searchUnipSorocabaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    imes_catanduva_epmc: {
      label: 'IMES — Catanduva (Europe PMC)',
      fn: () => searchImesCatanduvaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    beneficencia_rp_epmc: {
      label: 'Beneficência Portuguesa — Ribeirão Preto',
      fn: () => searchBeneficenciaRpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_foa_aracatuba_epmc: {
      label: 'UNESP FOA — Odontologia (Araçatuba)',
      fn: () => searchUnespFoaAracatubaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_fmva_aracatuba_epmc: {
      label: 'UNESP FMVA — Medicina Veterinária (Araçatuba)',
      fn: () => searchUnespFmvaAracatubaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_fc_bauru_ef_epmc: {
      label: 'UNESP FC — Educação Física (Bauru)',
      fn: () => searchUnespFcBauruEfEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_marilia_ffc_epmc: {
      label: 'UNESP FFC — Filosofia e Ciências (Marília)',
      fn: () => searchUnespMariliaFfcEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_ict_sjc_epmc: {
      label: 'UNESP ICT — Odontologia (São José dos Campos)',
      fn: () => searchUnespIctSjcEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unesp_icts_sorocaba_epmc: {
      label: 'UNESP ICTS — Ciência e Tecnologia (Sorocaba)',
      fn: () => searchUnespIctsSorocabaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unimed_piracicaba_epmc: {
      label: 'Hospital Unimed Piracicaba (Europe PMC)',
      fn: () => searchUnimedPiracicabaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    fatec_jaboticabal_epmc: {
      label: 'FATEC Jaboticabal — Nilo de Stéfani',
      fn: () => searchFatecJaboticabalEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufscar_sorocaba_epmc: {
      label: 'UFSCar — Câmpus Sorocaba (Europe PMC)',
      fn: () => searchUfscarSorocabaEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    ufscar_araras_epmc: {
      label: 'UFSCar — Câmpus Araras (Europe PMC)',
      fn: () => searchUfscarArarasEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hemocentro_unicamp_epmc: {
      label: 'Hemocentro UNICAMP (Campinas)',
      fn: () => searchHemocentroUnicampEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    hc_unicamp_epmc: {
      label: 'HC UNICAMP — Hospital de Clínicas (Campinas)',
      fn: () => searchHcUnicampEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    huc_puc_campinas_epmc: {
      label: 'Hospital Universitário PUC-Campinas',
      fn: () => searchHucPucCampinasEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
    unasp_sp_epmc: {
      label: 'UNASP — Centro Universitário Adventista de SP',
      fn: () => searchUnaspSpEpmc({ ...params, page: 1, perPage: Math.min(maxPerRepo, 4) }),
    },
  };

  const backendAvailable = await hasBackendProxy();

  const activeTasks = enabledModes
    .filter((m) => backendAvailable || DIRECT_BROWSER_MODES.has(m) || STATIC_FALLBACK_MODE_IDS.has(m))
    .map((m) => {
      const entry = runnerMap[m];
      return entry ? { id: m, ...entry } : null;
    })
    .filter(
      (entry): entry is { id: DataSourceMode; label: string; fn: () => Promise<RepoSearchResult> } =>
        Boolean(entry),
    );

  if (activeTasks.length === 0) {
    const empty: StreamingUnifiedChunk = {
      items: [],
      totalCount: 0,
      completedRepos: [],
      totalRepos: 0,
      done: true,
    };
    onChunk(empty);
    return empty;
  }

  let accumulated: Article[] = [];
  let totalCount = 0;
  const completedRepos: string[] = [];

  await Promise.all(
    activeTasks.map(async (task) => {
      const startedAt = Date.now();
      try {
        const res = await task.fn();
        if (shouldCancel?.()) return;
        totalCount += res.totalCount || 0;
        const { uniqueItems } = deduplicateArticleBatch([...accumulated, ...res.items]);
        accumulated = uniqueItems;
      } catch (err) {
        if (!shouldCancel?.() && backendAvailable) {
          void reportClientRepoError({
            repoId: task.id,
            repoLabel: task.label,
            queryText: params.queryText,
            scope: params.scope,
            page: params.page,
            durationMs: Date.now() - startedAt,
            error: err,
            method: 'unified-stream',
          });
        }
      } finally {
        completedRepos.push(task.label);
        if (!shouldCancel?.()) {
          onChunk({
            items: accumulated,
            totalCount,
            completedRepos: [...completedRepos],
            totalRepos: activeTasks.length,
            done: completedRepos.length >= activeTasks.length,
          });
        }
      }
    }),
  );

  return {
    items: accumulated,
    totalCount,
    completedRepos,
    totalRepos: activeTasks.length,
    done: true,
  };
}


