import type {
  Article,
  ResearchAlert,
  ScholarAuthorProfile,
  ScholarVenueMetric,
  SearchField,
  SortOrder,
} from '../types/academico';
import { parseScholarQuery } from '../utils/scholarQuery';

const OPENALEX_BASE = 'https://api.openalex.org';
const MAILTO_PARAM = 'mailto=academico@wazzimagiygg.org';

interface OpenAlexWorkRaw {
  id: string;
  doi?: string | null;
  title?: string | null;
  display_name?: string | null;
  publication_year?: number | null;
  publication_date?: string | null;
  language?: string | null;
  type?: string | null;
  cited_by_count?: number;
  referenced_works_count?: number;
  related_works?: string[];
  abstract_inverted_index?: Record<string, number[]> | null;
  open_access?: {
    is_oa?: boolean;
    oa_url?: string | null;
  };
  primary_location?: {
    landing_page_url?: string | null;
    pdf_url?: string | null;
    source?: {
      display_name?: string | null;
    } | null;
  } | null;
  biblio?: {
    volume?: string | null;
    issue?: string | null;
    first_page?: string | null;
    last_page?: string | null;
  } | null;
  authorships?: Array<{
    author?: {
      id?: string;
      display_name?: string;
    };
  }>;
  concepts?: Array<{
    display_name?: string;
  }>;
  topics?: Array<{
    display_name?: string;
  }>;
}

function reconstructAbstract(inverted?: Record<string, number[]> | null): string {
  if (!inverted || typeof inverted !== 'object') return '';
  const wordsByIndex: string[] = [];
  for (const [word, positions] of Object.entries(inverted)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      wordsByIndex[pos] = word;
    }
  }
  return wordsByIndex.filter(Boolean).join(' ').trim();
}

function mapOpenAlexType(oaType?: string | null): string {
  switch (oaType) {
    case 'review':
      return 'revisao';
    case 'dissertation':
      return 'tese';
    case 'book-chapter':
    case 'book':
      return 'monografia';
    case 'editorial':
      return 'editorial';
    default:
      return 'cientifico';
  }
}

function mapOpenAlexLang(lang?: string | null): string {
  if (!lang) return 'en-US';
  if (lang.startsWith('pt')) return 'pt-BR';
  if (lang.startsWith('es')) return 'es-ES';
  return 'en-US';
}

function normalizeOpenAlexId(idUrl: string): string {
  return idUrl.replace(/^https?:\/\/openalex\.org\//i, '').trim();
}

export function mapOpenAlexWorkToArticle(work: OpenAlexWorkRaw): Article {
  const shortId = normalizeOpenAlexId(work.id || `oa-${Math.random().toString(36).slice(2, 9)}`);
  const title = (work.display_name || work.title || 'Untitled Scholarly Work').trim();
  const description = reconstructAbstract(work.abstract_inverted_index);
  const pubDate = work.publication_date
    ? new Date(work.publication_date)
    : work.publication_year
      ? new Date(`${work.publication_year}-01-01`)
      : new Date();
  const authors = (work.authorships || [])
    .map((a) => a.author?.display_name?.trim() || '')
    .filter(Boolean);

  const cleanDoi = work.doi ? work.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : undefined;
  const oaPdfUrl =
    work.open_access?.oa_url || work.primary_location?.pdf_url || undefined;
  const landingUrl =
    work.primary_location?.landing_page_url ||
    (cleanDoi ? `https://doi.org/${cleanDoi}` : undefined) ||
    oaPdfUrl ||
    work.id;

  const pages =
    work.biblio?.first_page && work.biblio?.last_page
      ? `${work.biblio.first_page}-${work.biblio.last_page}`
      : work.biblio?.first_page || undefined;

  const topics = (work.topics || work.concepts || [])
    .map((c) => c.display_name || '')
    .filter(Boolean)
    .slice(0, 6);

  const journal = work.primary_location?.source?.display_name || undefined;

  return {
    id: `oa:${shortId}`,
    uid: `oa:${shortId}`,
    title,
    description,
    content: description ? `<p>${description}</p>` : '',
    formattedContent: description ? `<p>${description}</p>` : '',
    originalUrl: landingUrl,
    oaPdfUrl,
    authors,
    students: [],
    type: mapOpenAlexType(work.type),
    language: mapOpenAlexLang(work.language),
    status: 'published',
    views: 0,
    shares: 0,
    citation: '',
    createdAt: pubDate,
    lastModified: pubDate,
    timestamp: pubDate,
    sources: [],
    keywords: topics,
    doi: cleanDoi,
    journal,
    volume: work.biblio?.volume || undefined,
    issue: work.biblio?.issue || undefined,
    pages,
    citedByCount: typeof work.cited_by_count === 'number' ? work.cited_by_count : 0,
    openAlexId: shortId,
    isExternal: true,
    sourceRepo: 'OpenAlex',
    referencedWorksCount: work.referenced_works_count,
    relatedOpenAlexIds: (work.related_works || []).map(normalizeOpenAlexId).slice(0, 8),
  };
}

export interface GlobalSearchParams {
  queryText: string;
  scope: SearchField;
  languageFilter?: string;
  yearStart?: string;
  yearEnd?: string;
  openAccessOnly?: boolean;
  sortBy?: SortOrder;
  page?: number;
  perPage?: number;
  citedByOpenAlexId?: string;
  relatedToOpenAlexId?: string;
}

export interface GlobalSearchResult {
  items: Article[];
  totalCount: number;
}

export async function searchGlobalScholarWorks(
  params: GlobalSearchParams,
): Promise<GlobalSearchResult> {
  const {
    queryText,
    scope,
    languageFilter = 'all',
    yearStart = '',
    yearEnd = '',
    openAccessOnly = false,
    sortBy = 'relevance',
    page = 1,
    perPage = 10,
    citedByOpenAlexId,
    relatedToOpenAlexId,
  } = params;

  const url = new URL(`${OPENALEX_BASE}/works`);
  url.searchParams.set('per-page', String(perPage));
  url.searchParams.set('page', String(page));
  url.searchParams.set('mailto', 'academico@wazzimagiygg.org');

  const filters: string[] = [];

  if (citedByOpenAlexId) {
    filters.push(`cites:${normalizeOpenAlexId(citedByOpenAlexId)}`);
  } else if (relatedToOpenAlexId) {
    filters.push(`related_to:${normalizeOpenAlexId(relatedToOpenAlexId)}`);
  }

  const parsed = parseScholarQuery(queryText);

  if (yearStart && yearEnd) {
    filters.push(`publication_year:${yearStart}-${yearEnd}`);
  } else if (yearStart) {
    filters.push(`publication_year:>=${yearStart}`);
  } else if (yearEnd) {
    filters.push(`publication_year:<=${yearEnd}`);
  }

  if (languageFilter !== 'all') {
    const langCode = languageFilter.split('-')[0];
    if (langCode) filters.push(`language:${langCode}`);
  }

  if (openAccessOnly) {
    filters.push('is_oa:true');
  }

  const searchTerms = parsed.cleanFreeText || parsed.raw;
  if (searchTerms && !citedByOpenAlexId && !relatedToOpenAlexId) {
    if (scope === 'title' || parsed.titleTerms.length > 0) {
      const titleQuery = parsed.titleTerms.join(' ') || searchTerms;
      filters.push(`title.search:${titleQuery}`);
    } else if (scope === 'author' || parsed.authorTerms.length > 0) {
      const authorQuery = parsed.authorTerms.join(' ') || searchTerms;
      filters.push(`raw_author_name.search:${authorQuery}`);
    } else if (scope === 'abstract') {
      filters.push(`abstract.search:${searchTerms}`);
    } else {
      url.searchParams.set('search', searchTerms);
    }
  } else if (!citedByOpenAlexId && !relatedToOpenAlexId) {
    // Default global feed shows highly cited recent papers
    filters.push('cited_by_count:>10');
  }

  if (filters.length > 0) {
    url.searchParams.set('filter', filters.join(','));
  }

  if (sortBy === 'recent') {
    url.searchParams.set('sort', 'publication_date:desc');
  } else if (sortBy === 'oldest') {
    url.searchParams.set('sort', 'publication_date:asc');
  } else if (sortBy === 'citations') {
    url.searchParams.set('sort', 'cited_by_count:desc');
  } else if (searchTerms) {
    url.searchParams.set('sort', 'relevance_score:desc');
  } else {
    url.searchParams.set('sort', 'cited_by_count:desc');
  }

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`OpenAlex API error (${response.status})`);
  }
  const data = (await response.json()) as {
    meta?: { count?: number };
    results?: OpenAlexWorkRaw[];
  };

  return {
    items: (data.results || []).map(mapOpenAlexWorkToArticle),
    totalCount: data.meta?.count || 0,
  };
}

export async function fetchGlobalScholarSuggestions(queryText: string): Promise<string[]> {
  const clean = queryText.trim();
  if (clean.length < 3) return [];
  try {
    const res = await fetch(
      `${OPENALEX_BASE}/autocomplete?q=${encodeURIComponent(clean)}&${MAILTO_PARAM}`,
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{ display_name?: string }>;
    };
    return (data.results || [])
      .map((r) => r.display_name?.trim() || '')
      .filter(Boolean)
      .slice(0, 6);
  } catch {
    return [];
  }
}

export async function fetchAuthorBibliometricProfile(
  authorName: string,
  localPool: Article[],
): Promise<ScholarAuthorProfile> {
  const normalizedTarget = authorName.trim().toLowerCase();
  const localWorks = localPool.filter(
    (art) =>
      art.status !== 'draft' &&
      art.authors.some((a) => a.trim().toLowerCase() === normalizedTarget),
  );

  // Coauthors from local pool
  const coauthorSet = new Set<string>();
  for (const w of localWorks) {
    for (const a of w.authors) {
      if (a.trim() && a.trim().toLowerCase() !== normalizedTarget) {
        coauthorSet.add(a.trim());
      }
    }
  }

  try {
    const authorRes = await fetch(
      `${OPENALEX_BASE}/authors?search=${encodeURIComponent(authorName)}&per-page=1&${MAILTO_PARAM}`,
    );
    if (!authorRes.ok) {
      throw new Error('Author lookup unavailable');
    }
    const authorData = (await authorRes.json()) as {
      results?: Array<{
        id: string;
        orcid?: string | null;
        display_name?: string;
        works_count?: number;
        cited_by_count?: number;
        summary_stats?: {
          h_index?: number;
          i10_index?: number;
          '2yr_mean_citedness'?: number;
        };
        last_known_institutions?: Array<{
          display_name?: string;
          country_code?: string;
        }>;
        topics?: Array<{ display_name?: string; count?: number }>;
        counts_by_year?: Array<{
          year: number;
          works_count: number;
          cited_by_count: number;
        }>;
      }>;
    };

    const topAuthor = authorData.results?.[0];
    if (!topAuthor) {
      return buildLocalFallbackProfile(authorName, localWorks, Array.from(coauthorSet));
    }

    const shortAuthorId = normalizeOpenAlexId(topAuthor.id);
    const worksRes = await fetch(
      `${OPENALEX_BASE}/works?filter=author.id:${encodeURIComponent(shortAuthorId)}&sort=cited_by_count:desc&per-page=15&${MAILTO_PARAM}`,
    );
    const worksData = worksRes.ok
      ? ((await worksRes.json()) as { results?: OpenAlexWorkRaw[] })
      : { results: [] };

    const globalWorks = (worksData.results || []).map(mapOpenAlexWorkToArticle);
    for (const gw of globalWorks) {
      for (const a of gw.authors) {
        if (a.trim() && a.trim().toLowerCase() !== normalizedTarget) {
          coauthorSet.add(a.trim());
        }
      }
    }

    const countsByYear = [...(topAuthor.counts_by_year || [])]
      .sort((a, b) => a.year - b.year)
      .slice(-8)
      .map((row) => ({
        year: row.year,
        worksCount: row.works_count || 0,
        citedByCount: row.cited_by_count || 0,
      }));

    return {
      name: topAuthor.display_name || authorName,
      openAlexId: shortAuthorId,
      orcid: topAuthor.orcid || undefined,
      affiliation: topAuthor.last_known_institutions?.[0]?.display_name || undefined,
      countryCode: topAuthor.last_known_institutions?.[0]?.country_code || undefined,
      worksCount: (topAuthor.works_count || 0) + localWorks.length,
      citedByCount: topAuthor.cited_by_count || 0,
      hIndex: topAuthor.summary_stats?.h_index || 0,
      i10Index: topAuthor.summary_stats?.i10_index || 0,
      topics: (topAuthor.topics || [])
        .map((t) => ({ name: t.display_name || '', count: t.count }))
        .filter((t) => t.name)
        .slice(0, 6),
      countsByYear,
      localWorks,
      globalWorks,
      coauthors: Array.from(coauthorSet).slice(0, 12),
    };
  } catch {
    return buildLocalFallbackProfile(authorName, localWorks, Array.from(coauthorSet));
  }
}

function buildLocalFallbackProfile(
  authorName: string,
  localWorks: Article[],
  coauthors: string[],
): ScholarAuthorProfile {
  const yearMap = new Map<number, { worksCount: number; citedByCount: number }>();
  for (const w of localWorks) {
    const yr = (w.lastModified || w.createdAt || new Date()).getFullYear();
    const cur = yearMap.get(yr) || { worksCount: 0, citedByCount: 0 };
    cur.worksCount += 1;
    cur.citedByCount += w.views || 0;
    yearMap.set(yr, cur);
  }
  const sortedYears = Array.from(yearMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, val]) => ({ year, ...val }));

  // Compute local reading-based h-index proxy over local works
  const viewCounts = localWorks.map((w) => w.views || 0).sort((a, b) => b - a);
  let h = 0;
  for (let i = 0; i < viewCounts.length; i += 1) {
    if (viewCounts[i] >= i + 1) h = i + 1;
  }

  return {
    name: authorName,
    worksCount: localWorks.length,
    citedByCount: localWorks.reduce((acc, w) => acc + (w.citedByCount || 0), 0),
    hIndex: h,
    i10Index: localWorks.filter((w) => (w.views || 0) >= 10).length,
    topics: [],
    countsByYear: sortedYears,
    localWorks,
    globalWorks: [],
    coauthors: coauthors.slice(0, 12),
  };
}

export async function fetchTopScholarVenues(
  searchQuery = '',
  countryFilter: 'all' | 'BR' = 'all',
): Promise<ScholarVenueMetric[]> {
  const url = new URL(`${OPENALEX_BASE}/sources`);
  url.searchParams.set('per-page', '20');
  url.searchParams.set('sort', 'cited_by_count:desc');
  url.searchParams.set('mailto', 'academico@wazzimagiygg.org');

  const filters: string[] = ['type:journal'];
  if (countryFilter === 'BR') {
    filters.push('country_code:BR');
  }
  url.searchParams.set('filter', filters.join(','));
  if (searchQuery.trim()) {
    url.searchParams.set('search', searchQuery.trim());
  }

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Erro ao carregar métricas de periódicos (${res.status})`);
  }

  const data = (await res.json()) as {
    results?: Array<{
      id: string;
      display_name?: string;
      host_organization_name?: string | null;
      issn_l?: string | null;
      country_code?: string | null;
      homepage_url?: string | null;
      is_oa?: boolean;
      works_count?: number;
      cited_by_count?: number;
      summary_stats?: {
        h_index?: number;
        i10_index?: number;
        '2yr_mean_citedness'?: number;
      };
    }>;
  };

  return (data.results || []).map((s) => ({
    id: normalizeOpenAlexId(s.id),
    displayName: s.display_name || 'Periódico',
    publisher: s.host_organization_name || 'Editora acadêmica',
    issn: s.issn_l || undefined,
    countryCode: s.country_code || undefined,
    homepageUrl: s.homepage_url || undefined,
    isOa: Boolean(s.is_oa),
    worksCount: s.works_count || 0,
    citedByCount: s.cited_by_count || 0,
    hIndex: s.summary_stats?.h_index || 0,
    i10Index: s.summary_stats?.i10_index || 0,
    impactFactor2yr: Number((s.summary_stats?.['2yr_mean_citedness'] || 0).toFixed(2)),
  }));
}

export async function checkAlertMatches(
  alert: ResearchAlert,
  localArticles: Article[],
): Promise<number> {
  const sinceDate = alert.createdAt.slice(0, 10);
  const localMatches = localArticles.filter((art) => {
    const dt = (art.lastModified || art.createdAt || new Date(0)).toISOString().slice(0, 10);
    if (dt < sinceDate) return false;
    const text = `${art.title} ${art.authors.join(' ')} ${art.description}`.toLowerCase();
    return text.includes(alert.query.toLowerCase());
  }).length;

  try {
    const globalRes = await searchGlobalScholarWorks({
      queryText: alert.query,
      scope: alert.scope,
      yearStart: sinceDate.slice(0, 4),
      perPage: 1,
    });
    return localMatches + globalRes.totalCount;
  } catch {
    return localMatches;
  }
}

export interface CoreScholarPack {
  id: string;
  label: string;
  description: string;
  query: string;
  languageFilter: string;
}

export const CORE_SCHOLAR_PACKS: CoreScholarPack[] = [
  {
    id: 'brasil-scielo',
    label: 'Acervo Científico Lusófono (Português / Brasil)',
    description: 'Artigos científicos altamente citados em língua portuguesa com acesso aberto.',
    query: 'ciência pesquisa metodologia brasil',
    languageFilter: 'pt-BR',
  },
  {
    id: 'ai-computing',
    label: 'Inteligência Artificial & Ciência da Computação',
    description: 'Artigos seminais de Machine Learning, Deep Learning e Transformers.',
    query: 'deep learning neural networks transformer attention',
    languageFilter: 'all',
  },
  {
    id: 'medicine-health',
    label: 'Ciências da Saúde & Medicina',
    description: 'Revisões sistemáticas, epidemiologia clínica e saúde pública.',
    query: 'systematic review clinical epidemiology public health',
    languageFilter: 'all',
  },
  {
    id: 'education-humanities',
    label: 'Educação, Metodologia Científica & Humanidades',
    description: 'Estudos sobre metodologia científica, pedagogia e educação aberta.',
    query: 'educação metodologia científica ensino superior',
    languageFilter: 'pt-BR',
  },
  {
    id: 'physics-math',
    label: 'Física, Matemática & Engenharias',
    description: 'Obras de alto impacto em modelagem computacional, energia e física aplicada.',
    query: 'quantum computing mathematical modeling optimization',
    languageFilter: 'all',
  },
];

export async function fetchCorePackWorks(
  pack: CoreScholarPack,
  count = 15,
): Promise<Article[]> {
  const result = await searchGlobalScholarWorks({
    queryText: pack.query,
    scope: 'all',
    languageFilter: pack.languageFilter,
    openAccessOnly: true,
    sortBy: 'citations',
    page: 1,
    perPage: count,
  });
  return result.items;
}

export async function lookupScholarWorkByDoiOrTitle(input: string): Promise<Article | null> {
  const clean = input.trim();
  if (!clean) return null;

  // Check if DOI pattern (starts with 10. or doi.org/)
  const doiMatch = clean.match(/(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)/i);
  if (doiMatch) {
    try {
      const doiUrl = `https://doi.org/${doiMatch[1]}`;
      const res = await fetch(
        `${OPENALEX_BASE}/works/${encodeURIComponent(doiUrl)}?${MAILTO_PARAM}`,
      );
      if (res.ok) {
        const work = (await res.json()) as OpenAlexWorkRaw;
        return mapOpenAlexWorkToArticle(work);
      }
    } catch {
      // Fallback to title search below
    }
  }

  const searchRes = await searchGlobalScholarWorks({
    queryText: clean,
    scope: 'title',
    sortBy: 'relevance',
    perPage: 1,
  });
  return searchRes.items[0] || null;
}

