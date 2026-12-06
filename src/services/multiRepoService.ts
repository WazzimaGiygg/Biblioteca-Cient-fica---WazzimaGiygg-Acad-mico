import type { Article, SearchField, SortOrder } from '../types/academico';
import { parseScholarQuery } from '../utils/scholarQuery';
import { stripHtml } from '../utils/formatters';

export interface RepoSearchParams {
  queryText: string;
  scope?: SearchField;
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
