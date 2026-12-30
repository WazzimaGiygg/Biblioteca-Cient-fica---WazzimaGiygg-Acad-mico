import type { Article } from '../types/academico';
import { generateUID, stripHtml } from '../utils/formatters';
import { deduplicateArticleBatch } from '../utils/duplicateChecker';
import { searchGlobalScholarWorks } from './scholarApiService';
import { apiUrl, hasBackendProxy, isMissingBackendResponse } from './backendAvailability';
import {
  searchCrossrefWorks,
  searchDoajArticles,
  searchEuropePmc,
} from './multiRepoService';
import {
  WIKIMEDIA_RESTRICTED_MESSAGE,
  isWikimediaRestrictionActive,
  isWikimediaUrl,
} from '../utils/contentProtection';

export type DetectedInputKind =
  | 'scholar-url'
  | 'article-url'
  | 'bibtex'
  | 'ris'
  | 'csv'
  | 'doi'
  | 'arxiv'
  | 'citation-text';

export interface ScholarDetectionResult {
  kind: DetectedInputKind;
  summary: string;
  items: Article[];
  fallbackUsed?: boolean;
}

const DOI_REGEX = /\b(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)\b/i;
const ARXIV_REGEX = /\b(?:arxiv:|arxiv\.org\/(?:abs|pdf)\/)(\d{4}\.\d{4,5}(?:v\d+)?)/i;

function normalizeDetectedLang(raw?: string): 'pt-BR' | 'en-US' | 'es-ES' {
  const lower = (raw || '').trim().toLowerCase();
  if (lower.startsWith('pt') || lower.includes('portug')) return 'pt-BR';
  if (lower.startsWith('es') || lower.includes('span')) return 'es-ES';
  return 'en-US';
}

function makeDateFromYear(yearRaw?: string): Date {
  const match = /\b(18\d{2}|19\d{2}|20\d{2})\b/.exec(yearRaw || '');
  if (match) {
    return new Date(`${match[1]}-01-01`);
  }
  return new Date();
}

export function classifyScholarInput(rawInput: string): DetectedInputKind {
  const trimmed = rawInput.trim();
  if (!trimmed) return 'citation-text';

  if (/^@\w+\s*[{(]/m.test(trimmed)) return 'bibtex';
  if (/^TY\s{1,3}-\s/m.test(trimmed) && /^(?:TI|T1|AU|ER)\s{1,3}-/m.test(trimmed)) return 'ris';
  if (/^"?Authors"?\s*,\s*"?Title"?/im.test(trimmed)) return 'csv';

  if (/^https?:\/\/[^\s]*scholar\.google\.[^/\s]+/i.test(trimmed)) return 'scholar-url';
  if (/^https?:\/\//i.test(trimmed)) return 'article-url';

  if (/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?10\.\d{4,9}\//i.test(trimmed)) return 'doi';
  if (ARXIV_REGEX.test(trimmed)) return 'arxiv';

  return 'citation-text';
}

function stripOuterBracesAndQuotes(val: string): string {
  let out = val.trim();
  if ((out.startsWith('{') && out.endsWith('}')) || (out.startsWith('"') && out.endsWith('"'))) {
    out = out.slice(1, -1).trim();
  }
  return out
    .replace(/\\&/g, '&')
    .replace(/\\_/g, '_')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses BibTeX exports directly copied or downloaded from Google Scholar ("Citar -> BibTeX" or Library Export)
 */
export function parseBibtexEntries(raw: string): Article[] {
  const entries: Article[] = [];
  const parts = raw.split(/(?=@[a-zA-Z]+\s*[{(])/g);

  for (const part of parts) {
    const headerMatch = /^@([a-zA-Z]+)\s*[{(]\s*([^,]*),([\s\S]*)[})]\s*$/.exec(part.trim());
    if (!headerMatch) continue;

    const entryType = headerMatch[1].toLowerCase();
    const citeKey = headerMatch[2].trim();
    const body = headerMatch[3];

    const fields: Record<string, string> = {};
    const fieldRegex = /([a-zA-Z0-9_-]+)\s*=\s*/g;
    let match: RegExpExecArray | null;

    while ((match = fieldRegex.exec(body)) !== null) {
      const key = match[1].toLowerCase();
      let idx = fieldRegex.lastIndex;
      while (idx < body.length && /\s/.test(body[idx])) idx += 1;
      if (idx >= body.length) break;

      let value = '';
      if (body[idx] === '{') {
        let depth = 0;
        const start = idx;
        while (idx < body.length) {
          if (body[idx] === '{') depth += 1;
          else if (body[idx] === '}') {
            depth -= 1;
            if (depth === 0) {
              idx += 1;
              break;
            }
          }
          idx += 1;
        }
        value = body.slice(start, idx);
      } else if (body[idx] === '"') {
        const start = idx;
        idx += 1;
        while (idx < body.length) {
          if (body[idx] === '"' && body[idx - 1] !== '\\') {
            idx += 1;
            break;
          }
          idx += 1;
        }
        value = body.slice(start, idx);
      } else {
        const start = idx;
        while (idx < body.length && body[idx] !== ',' && body[idx] !== '\n') idx += 1;
        value = body.slice(start, idx);
      }

      fields[key] = stripOuterBracesAndQuotes(value);
      fieldRegex.lastIndex = idx;
    }

    const title = fields.title;
    if (!title) continue;

    const authors = fields.author
      ? fields.author
          .split(/\s+and\s+/i)
          .map((a) => {
            const clean = a.trim();
            if (clean.includes(',')) {
              const [last, first] = clean.split(',').map((p) => p.trim());
              return first ? `${first} ${last}` : last;
            }
            return clean;
          })
          .filter(Boolean)
      : [];

    const pubDate = makeDateFromYear(fields.year);
    const cleanDoi = fields.doi?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim() || undefined;
    const url = fields.url || (cleanDoi ? `https://doi.org/${cleanDoi}` : '');
    const mappedType =
      entryType === 'phdthesis'
        ? 'tese'
        : entryType === 'mastersthesis'
          ? 'dissertacao'
          : entryType === 'book'
            ? 'monografia'
            : 'cientifico';

    const uid = generateUID(title);
    const abstractText = fields.abstract || '';

    entries.push({
      id: `gs-bib-${uid}`,
      uid,
      title,
      description: abstractText,
      content: abstractText ? `<p>${abstractText}</p>` : '',
      formattedContent: abstractText ? `<p>${abstractText}</p>` : '',
      originalUrl: url,
      oaPdfUrl: url.toLowerCase().includes('.pdf') ? url : undefined,
      authors,
      students: [],
      type: mappedType,
      language: normalizeDetectedLang(fields.language),
      status: 'published',
      views: 0,
      shares: 0,
      citation: citeKey ? `@${entryType}{${citeKey}}` : '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: fields.keywords
        ? fields.keywords
            .split(/[,;]/)
            .map((k) => k.trim())
            .filter(Boolean)
            .slice(0, 8)
        : undefined,
      doi: cleanDoi,
      journal: fields.journal || fields.booktitle || fields.publisher || 'Google Acadêmico',
      volume: fields.volume,
      issue: fields.number,
      pages: fields.pages?.replace(/--/g, '-'),
      isExternal: false,
      sourceRepo: 'Google Acadêmico (BibTeX)',
    });
  }

  return entries;
}

/**
 * Parses RIS / RefMan exports from Google Scholar
 */
export function parseRisEntries(raw: string): Article[] {
  const blocks = raw.split(/^ER\s{1,3}-.*$/m);
  const items: Article[] = [];

  for (const block of blocks) {
    if (!block.trim()) continue;
    const lines = block.split(/\r?\n/);
    let title = '';
    const authors: string[] = [];
    let journal = '';
    let year = '';
    let volume = '';
    let issue = '';
    let startPage = '';
    let endPage = '';
    let doi = '';
    let url = '';
    let abstractText = '';
    const keywords: string[] = [];
    let risType = 'JOUR';

    for (const line of lines) {
      const m = /^([A-Z0-9]{2})\s{1,3}-\s*(.*)$/.exec(line.trim());
      if (!m) continue;
      const tag = m[1];
      const val = m[2].trim();
      if (!val) continue;

      if (tag === 'TY') risType = val.toUpperCase();
      else if ((tag === 'TI' || tag === 'T1') && !title) title = val;
      else if (tag === 'AU' || tag === 'A1') authors.push(val);
      else if ((tag === 'JO' || tag === 'JF' || tag === 'T2') && !journal) journal = val;
      else if ((tag === 'PY' || tag === 'Y1') && !year) year = val;
      else if (tag === 'VL') volume = val;
      else if (tag === 'IS') issue = val;
      else if (tag === 'SP') startPage = val;
      else if (tag === 'EP') endPage = val;
      else if (tag === 'DO') doi = val.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
      else if (tag === 'UR' && !url) url = val;
      else if ((tag === 'AB' || tag === 'N2') && !abstractText) abstractText = val;
      else if (tag === 'KW') keywords.push(val);
    }

    if (!title) continue;
    const pubDate = makeDateFromYear(year);
    const uid = generateUID(title);
    const pages = startPage && endPage ? `${startPage}-${endPage}` : startPage || undefined;

    items.push({
      id: `gs-ris-${uid}`,
      uid,
      title,
      description: abstractText,
      content: abstractText ? `<p>${abstractText}</p>` : '',
      formattedContent: abstractText ? `<p>${abstractText}</p>` : '',
      originalUrl: url || (doi ? `https://doi.org/${doi}` : ''),
      authors,
      students: [],
      type: risType === 'THES' ? 'tese' : risType === 'BOOK' ? 'monografia' : 'cientifico',
      language: 'pt-BR',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: keywords.slice(0, 8),
      doi: doi || undefined,
      journal: journal || 'Google Acadêmico',
      volume: volume || undefined,
      issue: issue || undefined,
      pages,
      isExternal: false,
      sourceRepo: 'Google Acadêmico (RIS)',
    });
  }

  return items;
}

function splitCsvLine(line: string): string[] {
  const cols: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cols.push(current.trim());
  return cols;
}

/**
 * Parses CSV exported from Google Scholar Library ("Export -> CSV")
 */
export function parseScholarCsvEntries(raw: string): Article[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idxAuthors = headers.findIndex((h) => h.includes('author'));
  const idxTitle = headers.findIndex((h) => h.includes('title'));
  const idxPub = headers.findIndex((h) => h.includes('publication') || h.includes('journal'));
  const idxVol = headers.findIndex((h) => h.includes('volume'));
  const idxNum = headers.findIndex((h) => h.includes('number') || h.includes('issue'));
  const idxPages = headers.findIndex((h) => h.includes('pages'));
  const idxYear = headers.findIndex((h) => h.includes('year'));
  const idxDoi = headers.findIndex((h) => h.includes('doi'));
  const idxUrl = headers.findIndex((h) => h.includes('url'));

  if (idxTitle === -1) return [];

  const items: Article[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const title = cols[idxTitle];
    if (!title) continue;

    const authorsRaw = idxAuthors >= 0 ? cols[idxAuthors] || '' : '';
    const authors = authorsRaw
      .split(/[;]/)
      .map((a) => a.trim())
      .filter(Boolean);
    const pubDate = makeDateFromYear(idxYear >= 0 ? cols[idxYear] : '');
    const doi = idxDoi >= 0 ? cols[idxDoi]?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : undefined;
    const uid = generateUID(title);

    items.push({
      id: `gs-csv-${uid}`,
      uid,
      title,
      description: '',
      content: '',
      formattedContent: '',
      originalUrl: (idxUrl >= 0 ? cols[idxUrl] : '') || (doi ? `https://doi.org/${doi}` : ''),
      authors,
      students: [],
      type: 'cientifico',
      language: 'pt-BR',
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      doi: doi || undefined,
      journal: (idxPub >= 0 ? cols[idxPub] : '') || 'Google Acadêmico',
      volume: idxVol >= 0 ? cols[idxVol] || undefined : undefined,
      issue: idxNum >= 0 ? cols[idxNum] || undefined : undefined,
      pages: idxPages >= 0 ? cols[idxPages] || undefined : undefined,
      isExternal: false,
      sourceRepo: 'Google Acadêmico (CSV)',
    });
  }
  return items;
}

/**
 * Fetches complete metadata for a DOI from Crossref and OpenAlex
 */
export async function resolveArticleByDoi(rawDoi: string): Promise<Article | null> {
  const cleanDoi = rawDoi
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
  if (!cleanDoi) return null;

  const [crossrefRes, openAlexRes] = await Promise.allSettled([
    fetch(`https://api.crossref.org/works/${encodeURIComponent(cleanDoi)}?mailto=academico@wazzimagiygg.org`).then((r) =>
      r.ok ? r.json() : null,
    ),
    fetch(
      `https://api.openalex.org/works/https://doi.org/${encodeURIComponent(cleanDoi)}?mailto=academico@wazzimagiygg.org`,
    ).then((r) => (r.ok ? r.json() : null)),
  ]);

  const oaData = openAlexRes.status === 'fulfilled' ? (openAlexRes.value as Record<string, unknown> | null) : null;
  const crMsg =
    crossrefRes.status === 'fulfilled'
      ? ((crossrefRes.value as { message?: Record<string, unknown> } | null)?.message ?? null)
      : null;

  const oaTitle = typeof oaData?.display_name === 'string' ? oaData.display_name : '';
  const crTitleArr = Array.isArray(crMsg?.title) ? crMsg.title : [];
  const title = stripHtml(oaTitle || (typeof crTitleArr[0] === 'string' ? crTitleArr[0] : ''));
  if (!title) return null;

  // Rebuild OpenAlex inverted abstract if present
  let abstractText = '';
  const invIndex = oaData?.abstract_inverted_index as Record<string, number[]> | undefined;
  if (invIndex && typeof invIndex === 'object') {
    const words: string[] = [];
    for (const [w, positions] of Object.entries(invIndex)) {
      for (const pos of positions) words[pos] = w;
    }
    abstractText = words.filter(Boolean).join(' ');
  } else if (typeof crMsg?.abstract === 'string') {
    abstractText = stripHtml(crMsg.abstract);
  }

  const oaAuthors = Array.isArray(oaData?.authorships)
    ? (oaData.authorships as Array<{ author?: { display_name?: string } }>)
        .map((a) => a.author?.display_name?.trim() || '')
        .filter(Boolean)
    : [];
  const crAuthors = Array.isArray(crMsg?.author)
    ? (crMsg.author as Array<{ given?: string; family?: string }>)
        .map((a) => [a.given, a.family].filter(Boolean).join(' ').trim())
        .filter(Boolean)
    : [];

  const authors = oaAuthors.length > 0 ? oaAuthors : crAuthors;
  const pubYear =
    typeof oaData?.publication_year === 'number'
      ? String(oaData.publication_year)
      : undefined;
  const pubDate = makeDateFromYear(pubYear);
  const uid = generateUID(title);
  const oaPdfUrl =
    ((oaData?.open_access as { oa_url?: string } | undefined)?.oa_url) ||
    ((oaData?.best_oa_location as { pdf_url?: string } | undefined)?.pdf_url);
  const crVenue = Array.isArray(crMsg?.['container-title']) ? crMsg['container-title'][0] : undefined;
  const oaVenue = (oaData?.primary_location as { source?: { display_name?: string } } | undefined)?.source?.display_name;

  return {
    id: `gs-doi-${uid}`,
    uid,
    title,
    description: abstractText,
    content: abstractText ? `<p>${abstractText}</p>` : '',
    formattedContent: abstractText ? `<p>${abstractText}</p>` : '',
    originalUrl: `https://doi.org/${cleanDoi}`,
    oaPdfUrl: typeof oaPdfUrl === 'string' ? oaPdfUrl : undefined,
    authors,
    students: [],
    type: 'cientifico',
    language: normalizeDetectedLang(typeof oaData?.language === 'string' ? oaData.language : undefined),
    status: 'published',
    views: 0,
    shares: 0,
    citation: '',
    createdAt: pubDate,
    lastModified: pubDate,
    timestamp: pubDate,
    sources: [],
    doi: cleanDoi,
    journal: oaVenue || (typeof crVenue === 'string' ? crVenue : 'Google Acadêmico / Crossref'),
    volume: typeof crMsg?.volume === 'string' ? crMsg.volume : undefined,
    issue: typeof crMsg?.issue === 'string' ? crMsg.issue : undefined,
    pages: typeof crMsg?.page === 'string' ? crMsg.page : undefined,
    citedByCount:
      typeof oaData?.cited_by_count === 'number'
        ? oaData.cited_by_count
        : typeof crMsg?.['is-referenced-by-count'] === 'number'
          ? crMsg['is-referenced-by-count']
          : 0,
    openAlexId: typeof oaData?.id === 'string' ? oaData.id : undefined,
    isExternal: false,
    sourceRepo: 'Google Acadêmico (DOI Verificado)',
  };
}

/**
 * Enriches a parsed article using Crossref / OpenAlex when DOI or title is available
 */
export async function enrichDetectedArticle(article: Article): Promise<Article> {
  if (article.doi) {
    const resolved = await resolveArticleByDoi(article.doi).catch(() => null);
    if (resolved) {
      return {
        ...article,
        description: article.description || resolved.description,
        content: article.content || resolved.content,
        formattedContent: article.formattedContent || resolved.formattedContent,
        oaPdfUrl: article.oaPdfUrl || resolved.oaPdfUrl,
        citedByCount: article.citedByCount ?? resolved.citedByCount,
        openAlexId: article.openAlexId || resolved.openAlexId,
        journal: article.journal || resolved.journal,
        volume: article.volume || resolved.volume,
        issue: article.issue || resolved.issue,
        pages: article.pages || resolved.pages,
      };
    }
  }

  const res = await searchGlobalScholarWorks({
    queryText: article.title,
    scope: 'title',
    page: 1,
    perPage: 1,
  }).catch(() => null);

  const match = res?.items?.[0];
  if (!match) return article;

  return {
    ...article,
    description: article.description || match.description,
    content: article.content || match.content,
    formattedContent: article.formattedContent || match.formattedContent,
    doi: article.doi || match.doi,
    oaPdfUrl: article.oaPdfUrl || match.oaPdfUrl,
    originalUrl: article.originalUrl || match.originalUrl,
    citedByCount: article.citedByCount ?? match.citedByCount,
    openAlexId: article.openAlexId || match.openAlexId,
    journal: article.journal || match.journal,
    keywords: article.keywords?.length ? article.keywords : match.keywords,
  };
}

function scrubRestrictedUrls(article: Article): Article {
  if (!isWikimediaRestrictionActive()) return article;
  const originalUrl =
    article.originalUrl && isWikimediaUrl(article.originalUrl) ? '' : article.originalUrl;
  const oaPdfUrl =
    article.oaPdfUrl && isWikimediaUrl(article.oaPdfUrl) ? undefined : article.oaPdfUrl;
  if (originalUrl === article.originalUrl && oaPdfUrl === article.oaPdfUrl) return article;
  return { ...article, originalUrl, oaPdfUrl };
}

/**
 * Main smart entry point: detects articles from Google Scholar URLs, publisher pages (citation_* tags),
 * BibTeX, RIS, CSV, DOIs, arXiv IDs, or pasted citation snippets, returning ready-to-import Articles.
 */
export async function detectGoogleScholarInput(rawInput: string): Promise<ScholarDetectionResult> {
  const trimmed = rawInput.trim();
  const kind = classifyScholarInput(trimmed);

  if (
    isWikimediaRestrictionActive() &&
    (kind === 'article-url' || kind === 'scholar-url') &&
    isWikimediaUrl(trimmed)
  ) {
    throw new Error(WIKIMEDIA_RESTRICTED_MESSAGE);
  }

  if (kind === 'bibtex') {
    const rawItems = parseBibtexEntries(trimmed).map(scrubRestrictedUrls);
    const { uniqueItems, internalDuplicatesRemoved } = deduplicateArticleBatch(rawItems);
    return {
      kind,
      summary:
        internalDuplicatesRemoved > 0
          ? `${uniqueItems.length} artigo(s) único(s) detectado(s) via BibTeX (${internalDuplicatesRemoved} duplicata(s) interna(s) filtrada(s)).`
          : `${uniqueItems.length} artigo(s) detectado(s) via BibTeX do Google Acadêmico.`,
      items: uniqueItems,
    };
  }

  if (kind === 'ris') {
    const rawItems = parseRisEntries(trimmed).map(scrubRestrictedUrls);
    const { uniqueItems, internalDuplicatesRemoved } = deduplicateArticleBatch(rawItems);
    return {
      kind,
      summary:
        internalDuplicatesRemoved > 0
          ? `${uniqueItems.length} artigo(s) único(s) detectado(s) via RIS (${internalDuplicatesRemoved} duplicata(s) interna(s) filtrada(s)).`
          : `${uniqueItems.length} artigo(s) detectado(s) via arquivo RIS / EndNote.`,
      items: uniqueItems,
    };
  }

  if (kind === 'csv') {
    const rawItems = parseScholarCsvEntries(trimmed).map(scrubRestrictedUrls);
    const { uniqueItems, internalDuplicatesRemoved } = deduplicateArticleBatch(rawItems);
    return {
      kind,
      summary:
        internalDuplicatesRemoved > 0
          ? `${uniqueItems.length} artigo(s) único(s) detectado(s) via CSV (${internalDuplicatesRemoved} duplicata(s) interna(s) filtrada(s)).`
          : `${uniqueItems.length} artigo(s) detectado(s) via planilha CSV do Google Acadêmico.`,
      items: uniqueItems,
    };
  }

  if (kind === 'doi') {
    const resolved = await resolveArticleByDoi(trimmed);
    return {
      kind,
      summary: resolved
        ? `Artigo detectado e enriquecido pelo DOI "${resolved.doi}".`
        : 'Não foi possível localizar metadados abertos para este DOI.',
      items: resolved ? [resolved] : [],
    };
  }

  if (kind === 'arxiv') {
    const m = ARXIV_REGEX.exec(trimmed);
    const arxivId = m?.[1] || trimmed;
    const res = await searchGlobalScholarWorks({
      queryText: arxivId,
      scope: 'all',
      page: 1,
      perPage: 5,
    });
    const normalized = res.items.map((it) => ({
      ...it,
      isExternal: false,
      sourceRepo: 'Google Acadêmico / arXiv',
    }));
    return {
      kind,
      summary: `${normalized.length} pre-print(s) arXiv detectado(s).`,
      items: normalized,
    };
  }

  if (kind === 'scholar-url' || kind === 'article-url') {
    // Check if URL directly carries an embedded DOI
    const embeddedDoi = DOI_REGEX.exec(decodeURIComponent(trimmed));
    if (embeddedDoi && kind === 'article-url') {
      const resolvedDoi = await resolveArticleByDoi(embeddedDoi[1]).catch(() => null);
      if (resolvedDoi) {
        return {
          kind,
          summary: `Artigo detectado via DOI extraído da URL (${resolvedDoi.doi}).`,
          items: [resolvedDoi],
        };
      }
    }

    // Call our server-side metadata detector (/api/scholar/detect-url)
    let serverRes: {
      finalUrl?: string;
      isScholarHost?: boolean;
      blockedByCaptcha?: boolean;
      extractedParams?: {
        query?: string;
        author?: string;
        cluster?: string;
        cites?: string;
        userId?: string;
        yearStart?: string;
        yearEnd?: string;
      };
      items?: Array<{
        title: string;
        description: string;
        authors: string[];
        journal?: string;
        doi?: string;
        pdfUrl?: string;
        originalUrl: string;
        year?: string;
        volume?: string;
        issue?: string;
        pages?: string;
        language?: string;
        keywords?: string[];
        citedByCount?: number;
        sourceKind: string;
      }>;
    } | null = null;

    if (await hasBackendProxy()) {
      try {
        const resp = await fetch(apiUrl('/api/scholar/detect-url'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: trimmed }),
        });
        if (resp.status === 403) {
          const errBody = (await resp.json().catch(() => null)) as { error?: string } | null;
          if (errBody?.error) {
            throw new Error(errBody.error);
          }
        }
        if (!isMissingBackendResponse(resp) && resp.ok) {
          serverRes = await resp.json();
        }
      } catch (err) {
        if (err instanceof Error && /wikimedia/i.test(err.message)) {
          throw err;
        }
        serverRes = null;
      }
    }

    if (serverRes?.items && serverRes.items.length > 0) {
      const converted: Article[] = serverRes.items
        .map((item) => {
          const uid = generateUID(item.title);
          const pubDate = makeDateFromYear(item.year);
          return {
            id: `gs-url-${uid}`,
            uid,
            title: item.title,
            description: item.description,
            content: item.description ? `<p>${item.description}</p>` : '',
            formattedContent: item.description ? `<p>${item.description}</p>` : '',
            originalUrl: item.originalUrl,
            oaPdfUrl: item.pdfUrl,
            authors: item.authors,
            students: [],
            type: 'cientifico' as const,
            language: normalizeDetectedLang(item.language),
            status: 'published' as const,
            views: 0,
            shares: 0,
            citation: '',
            createdAt: pubDate,
            lastModified: pubDate,
            timestamp: pubDate,
            sources: [],
            keywords: item.keywords,
            doi: item.doi,
            journal: item.journal || 'Google Acadêmico',
            volume: item.volume,
            issue: item.issue,
            pages: item.pages,
            citedByCount: item.citedByCount,
            isExternal: false,
            sourceRepo: item.sourceKind || 'Google Acadêmico',
          };
        })
        .map(scrubRestrictedUrls);

      return {
        kind,
        summary: `${converted.length} artigo(s) detectado(s) diretamente da página informada.`,
        items: converted,
      };
    }

    // Fallback when Google Scholar returns a search link or protects against scraping:
    // Use extracted URL query/author/year params across federated academic repositories.
    const p = serverRes?.extractedParams;
    const fallbackQuery = [p?.query, p?.author].filter(Boolean).join(' ').trim();
    if (fallbackQuery) {
      const settled = await Promise.allSettled([
        searchGlobalScholarWorks({
          queryText: fallbackQuery,
          scope: p?.author && !p?.query ? 'author' : 'all',
          yearStart: p?.yearStart,
          yearEnd: p?.yearEnd,
          page: 1,
          perPage: 10,
        }),
        searchCrossrefWorks({
          queryText: fallbackQuery,
          yearStart: p?.yearStart,
          yearEnd: p?.yearEnd,
          page: 1,
          perPage: 6,
        }),
      ]);

      const rawMerged = [];
      for (const out of settled) {
        if (out.status === 'fulfilled') {
          for (const it of out.value.items) {
            rawMerged.push({
              ...it,
              isExternal: false,
              sourceRepo: `Google Acadêmico (${it.sourceRepo || 'Federado'})`,
            });
          }
        }
      }

      const { uniqueItems } = deduplicateArticleBatch(rawMerged);

      return {
        kind,
        fallbackUsed: true,
        summary: `Parâmetros extraídos do link do Google Acadêmico ("${fallbackQuery}"): ${uniqueItems.length} obra(s) única(s) localizada(s).`,
        items: uniqueItems,
      };
    }

    return {
      kind,
      fallbackUsed: Boolean(serverRes?.blockedByCaptcha),
      summary: serverRes?.blockedByCaptcha
        ? 'O Google Acadêmico bloqueou a leitura direta deste link específico. Cole a citação BibTeX, o DOI ou o título do artigo para detecção imediata.'
        : 'Nenhum metadado estruturado encontrado nessa página. Tente colar o BibTeX, DOI ou título do artigo.',
      items: [],
    };
  }

  // Raw citation snippet or article title search across Google Scholar federated partners
  const cleanSearch = trimmed
    .replace(/\bhttps?:\/\/\S+/gi, ' ')
    .replace(/\[(?:PDF|HTML|BOOK|CITATION)\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);

  const [oaRes, crRes, epRes, doajRes] = await Promise.allSettled([
    searchGlobalScholarWorks({ queryText: cleanSearch, scope: 'all', page: 1, perPage: 8 }),
    searchCrossrefWorks({ queryText: cleanSearch, scope: 'all', page: 1, perPage: 5 }),
    searchEuropePmc({ queryText: cleanSearch, scope: 'all', page: 1, perPage: 4 }),
    searchDoajArticles({ queryText: cleanSearch, scope: 'all', page: 1, perPage: 4 }),
  ]);

  const rawMerged: Article[] = [];
  for (const outcome of [oaRes, crRes, epRes, doajRes]) {
    if (outcome.status === 'fulfilled') {
      for (const it of outcome.value.items) {
        rawMerged.push({
          ...it,
          isExternal: false,
          sourceRepo: `Google Acadêmico · ${it.sourceRepo || 'Indexado'}`,
        });
      }
    }
  }

  const { uniqueItems } = deduplicateArticleBatch(rawMerged);

  return {
    kind,
    summary:
      uniqueItems.length > 0
        ? `${uniqueItems.length} artigo(s) correspondente(s) detectado(s) para "${cleanSearch}".`
        : `Nenhum artigo localizado para "${cleanSearch}". Tente informar o DOI ou importar em BibTeX.`,
    items: uniqueItems,
  };
}
