import type { Article, DataSourceMode, SearchField, SortOrder } from '../types/academico';
import { parseScholarQuery } from '../utils/scholarQuery';
import { generateUID, stripHtml } from '../utils/formatters';
import { deduplicateArticleBatch } from '../utils/duplicateChecker';
import { searchGlobalScholarWorks } from './scholarApiService';

export interface RepoSearchParams {
  queryText: string;
  scope?: SearchField;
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

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`Crossref API error (${res.status})`);

  const data = (await res.json()) as {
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
  };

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

  const res = await fetch(
    `https://api.crossref.org/works/${encodeURIComponent(clean)}?mailto=academico@wazzimagiygg.org`,
  );
  if (!res.ok) return [];

  const data = (await res.json()) as {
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
  };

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

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`SciELO Index error (${res.status})`);

  const data = (await res.json()) as {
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
  };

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

  // 1. Try direct server-side Google Scholar fetch
  try {
    const resp = await fetch('/api/scholar/search', {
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
    });

    if (resp.ok) {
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
  const resp = await fetch('/api/repos/arxiv', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      queryText: q,
      scope,
      sortBy: sortBy === 'recent' ? 'recent' : 'relevance',
      page,
      perPage,
    }),
  });
  if (!resp.ok) throw new Error(`arXiv error (${resp.status})`);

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

  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`HAL API error (${res.status})`);

  const data = (await res.json()) as {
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
  };

  const activeTasks = enabledModes
    .map((m) => runnerMap[m])
    .filter((entry): entry is { label: string; fn: () => Promise<RepoSearchResult> } => Boolean(entry));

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
      try {
        const res = await task.fn();
        if (shouldCancel?.()) return;
        totalCount += res.totalCount || 0;
        const { uniqueItems } = deduplicateArticleBatch([...accumulated, ...res.items]);
        accumulated = uniqueItems;
      } catch {
        // Ignore single repo transient failure so remaining search engines keep streaming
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


