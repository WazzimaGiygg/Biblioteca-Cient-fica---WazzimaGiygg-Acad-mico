import type { Article, SearchField } from '../types/academico';
import { stripHtml } from './formatters';

export interface ParsedScholarQuery {
  raw: string;
  cleanFreeText: string;
  mustTerms: string[];
  exactPhrases: string[];
  anyTerms: string[];
  excludeTerms: string[];
  authorTerms: string[];
  titleTerms: string[];
  sourceTerms: string[];
}

/**
 * Parses Google Scholar operators such as:
 * - "exact phrase"
 * - -excluded or -"excluded phrase"
 * - term1 OR term2
 * - author:"Name" / author:Name
 * - intitle:"Word" / intitle:Word
 * - source:"Journal" / source:Journal
 */
export function parseScholarQuery(rawInput: string): ParsedScholarQuery {
  const raw = rawInput.trim();
  const mustTerms: string[] = [];
  const exactPhrases: string[] = [];
  const anyTerms: string[] = [];
  const excludeTerms: string[] = [];
  const authorTerms: string[] = [];
  const titleTerms: string[] = [];
  const sourceTerms: string[] = [];

  if (!raw) {
    return {
      raw,
      cleanFreeText: '',
      mustTerms,
      exactPhrases,
      anyTerms,
      excludeTerms,
      authorTerms,
      titleTerms,
      sourceTerms,
    };
  }

  // Extract tokens preserving quoted segments and field prefixes
  const tokenRegex =
    /(?:-?(?:author|intitle|source):(?:"[^"]+"|[^\s]+))|(?:-?"[^"]+")|(?:[^\s]+)/gi;
  const rawTokens = raw.match(tokenRegex) || [];

  for (let i = 0; i < rawTokens.length; i += 1) {
    const token = rawTokens[i];
    const upper = token.toUpperCase();

    if (upper === 'OR') {
      const prev = mustTerms.pop();
      if (prev) anyTerms.push(prev);
      const next = rawTokens[i + 1];
      if (next && next.toUpperCase() !== 'OR') {
        anyTerms.push(next.replace(/^"|"$/g, '').toLowerCase());
        i += 1;
      }
      continue;
    }

    const lower = token.toLowerCase();

    if (lower.startsWith('author:')) {
      const val = token.slice(7).replace(/^"|"$/g, '').trim().toLowerCase();
      if (val) authorTerms.push(val);
      continue;
    }

    if (lower.startsWith('intitle:')) {
      const val = token.slice(8).replace(/^"|"$/g, '').trim().toLowerCase();
      if (val) titleTerms.push(val);
      continue;
    }

    if (lower.startsWith('source:')) {
      const val = token.slice(7).replace(/^"|"$/g, '').trim().toLowerCase();
      if (val) sourceTerms.push(val);
      continue;
    }

    if (token.startsWith('-') && token.length > 1) {
      const val = token.slice(1).replace(/^"|"$/g, '').trim().toLowerCase();
      if (val) excludeTerms.push(val);
      continue;
    }

    if (token.startsWith('"') && token.endsWith('"') && token.length > 2) {
      const phrase = token.slice(1, -1).trim().toLowerCase();
      if (phrase) exactPhrases.push(phrase);
      continue;
    }

    const clean = token.replace(/^"|"$/g, '').trim().toLowerCase();
    if (clean) mustTerms.push(clean);
  }

  const freeParts = [...exactPhrases.map((p) => `"${p}"`), ...mustTerms, ...anyTerms];
  const cleanFreeText = freeParts.join(' ').trim();

  return {
    raw,
    cleanFreeText,
    mustTerms,
    exactPhrases,
    anyTerms,
    excludeTerms,
    authorTerms,
    titleTerms,
    sourceTerms,
  };
}

export interface AdvancedQueryFields {
  allWords: string;
  exactPhrase: string;
  anyWords: string;
  withoutWords: string;
  occurrence: 'anywhere' | 'title';
  author: string;
  publication: string;
}

export function buildQueryFromAdvanced(fields: AdvancedQueryFields): {
  queryString: string;
  searchField: SearchField;
} {
  const parts: string[] = [];

  if (fields.allWords.trim()) {
    parts.push(fields.allWords.trim());
  }
  if (fields.exactPhrase.trim()) {
    parts.push(`"${fields.exactPhrase.trim()}"`);
  }
  if (fields.anyWords.trim()) {
    const words = fields.anyWords.trim().split(/\s+/).filter(Boolean);
    if (words.length === 1) {
      parts.push(words[0]);
    } else if (words.length > 1) {
      parts.push(words.join(' OR '));
    }
  }
  if (fields.withoutWords.trim()) {
    const excluded = fields.withoutWords
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => (w.startsWith('-') ? w : `-${w}`));
    parts.push(...excluded);
  }
  if (fields.author.trim()) {
    const val = fields.author.trim();
    parts.push(val.includes(' ') ? `author:"${val}"` : `author:${val}`);
  }
  if (fields.publication.trim()) {
    const val = fields.publication.trim();
    parts.push(val.includes(' ') ? `source:"${val}"` : `source:${val}`);
  }

  const hasOnlyAuthor =
    Boolean(fields.author.trim()) &&
    !fields.allWords.trim() &&
    !fields.exactPhrase.trim() &&
    !fields.anyWords.trim() &&
    !fields.withoutWords.trim() &&
    !fields.publication.trim() &&
    fields.occurrence !== 'title';

  return {
    queryString: parts.join(' '),
    searchField: fields.occurrence === 'title' ? 'title' : hasOnlyAuthor ? 'author' : 'all',
  };
}

/**
 * Evaluates a Scholar query against a local or global article and returns a BM25-inspired relevance score.
 * Returns null if the article fails any required boolean/operator condition.
 */
export function scoreArticleWithScholarQuery(
  article: Article,
  parsed: ParsedScholarQuery,
  searchField: SearchField,
): number | null {
  const titleLower = article.title.toLowerCase();
  const authorsLower = [...article.authors, ...article.students].join(' ').toLowerCase();
  const abstractLower = article.description.toLowerCase();
  const journalLower = (article.journal || 'wazzimagiygg acadêmico').toLowerCase();
  const contentLower = stripHtml(article.content || article.formattedContent || '').toLowerCase();
  const keywordsLower = (article.keywords || []).join(' ').toLowerCase();

  const searchableByScope =
    searchField === 'title'
      ? titleLower
      : searchField === 'author'
        ? authorsLower
        : searchField === 'abstract'
          ? `${abstractLower} ${contentLower}`
          : `${titleLower} ${authorsLower} ${abstractLower} ${contentLower} ${keywordsLower} ${journalLower}`;

  const fullDocument = `${titleLower} ${authorsLower} ${abstractLower} ${contentLower} ${keywordsLower} ${journalLower}`;

  for (const excluded of parsed.excludeTerms) {
    if (fullDocument.includes(excluded)) return null;
  }

  for (const authorTerm of parsed.authorTerms) {
    if (!authorsLower.includes(authorTerm)) return null;
  }

  for (const titleTerm of parsed.titleTerms) {
    if (!titleLower.includes(titleTerm)) return null;
  }

  for (const sourceTerm of parsed.sourceTerms) {
    if (!journalLower.includes(sourceTerm)) return null;
  }

  for (const phrase of parsed.exactPhrases) {
    if (!searchableByScope.includes(phrase)) return null;
  }

  for (const term of parsed.mustTerms) {
    if (!searchableByScope.includes(term)) return null;
  }

  if (parsed.anyTerms.length > 0) {
    const hasAny = parsed.anyTerms.some((term) => searchableByScope.includes(term));
    if (!hasAny) return null;
  }

  // Relevance scoring weighted like Google Scholar: Title > Authors/Keywords > Abstract/Body + Citations/Views boost
  let score = 1;
  const allPositiveTerms = [
    ...parsed.exactPhrases,
    ...parsed.mustTerms,
    ...parsed.anyTerms,
    ...parsed.titleTerms,
  ];

  for (const term of allPositiveTerms) {
    if (titleLower.includes(term)) score += 12;
    if (keywordsLower.includes(term)) score += 6;
    if (authorsLower.includes(term)) score += 5;
    if (abstractLower.includes(term)) score += 4;
    if (contentLower.includes(term)) score += 2;
  }

  if (parsed.authorTerms.length > 0) score += 8;
  score += Math.log10((article.citedByCount || 0) + (article.views || 0) + 1) * 2.5;

  return score;
}

export function extractHighlightTerms(parsed: ParsedScholarQuery): string[] {
  return Array.from(
    new Set([
      ...parsed.exactPhrases,
      ...parsed.mustTerms,
      ...parsed.anyTerms,
      ...parsed.titleTerms,
      ...parsed.authorTerms,
    ]),
  ).filter((t) => t.length >= 2);
}
