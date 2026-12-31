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

export interface AuthorMatchOptions {
  exact?: boolean;
  keepDiacritics?: boolean;
  caseSensitive?: boolean;
  acceptReversed?: boolean;
}

/**
 * Normalizes an author name for comparison (collapses spaces, removes quotes and trailing punctuation,
 * optionally removes accents and lowercases).
 */
export function normalizeAuthorName(
  raw: string,
  options?: { keepDiacritics?: boolean; caseSensitive?: boolean },
): string {
  let clean = String(raw || '')
    .replace(/^author:\s*/i, '')
    .replace(/["'“”‘’]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.,;:\s]+$/g, '')
    .trim();
  if (!options?.keepDiacritics) {
    clean = clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  if (!options?.caseSensitive) {
    clean = clean.toLowerCase();
  }
  return clean;
}

function buildAuthorVariants(normalizedName: string, acceptReversed: boolean): string[] {
  const variants = new Set<string>();
  if (!normalizedName) return [];
  const noComma = normalizedName.replace(/,\s*/g, ' ').replace(/\s+/g, ' ').trim();
  variants.add(normalizedName);
  variants.add(noComma);

  if (acceptReversed) {
    if (normalizedName.includes(',')) {
      const [last, ...rest] = normalizedName.split(',');
      const first = rest.join(' ').replace(/\s+/g, ' ').trim();
      const lastClean = last.trim();
      if (first && lastClean) {
        variants.add(`${first} ${lastClean}`);
      }
    } else {
      const parts = noComma.split(' ').filter(Boolean);
      if (parts.length >= 2) {
        const last = parts[parts.length - 1];
        const first = parts.slice(0, -1).join(' ');
        variants.add(`${last} ${first}`);
        variants.add(`${last}, ${first}`);
      }
    }
  }
  return Array.from(variants);
}

/**
 * Checks whether an article's author list matches the requested author name.
 * When `exact` is true, requires a full-name match against at least one author entry
 * (never matching partial names like "João Silva" against "João Silva Santos").
 */
export function matchesAuthorName(
  authors: string[],
  queryAuthor: string,
  options?: AuthorMatchOptions,
): boolean {
  const normOpts = {
    keepDiacritics: Boolean(options?.keepDiacritics),
    caseSensitive: Boolean(options?.caseSensitive),
  };
  const qNorm = normalizeAuthorName(queryAuthor, normOpts);
  if (!qNorm) return true;

  const list = Array.isArray(authors) ? authors.filter(Boolean) : [];
  if (list.length === 0) return false;

  if (!options?.exact) {
    const qSimple = qNorm.replace(/,\s*/g, ' ').replace(/\s+/g, ' ').trim();
    return list.some((author) => {
      const aNorm = normalizeAuthorName(author, normOpts)
        .replace(/,\s*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return aNorm.includes(qSimple);
    });
  }

  const acceptReversed = options?.acceptReversed !== false;
  const queryVariants = new Set(buildAuthorVariants(qNorm, acceptReversed));

  return list.some((author) => {
    const aNorm = normalizeAuthorName(author, normOpts);
    if (!aNorm) return false;
    const authorVariants = buildAuthorVariants(aNorm, acceptReversed);
    return authorVariants.some((v) => queryVariants.has(v));
  });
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
  exactAuthor?: boolean;
  publication: string;
}

export function buildQueryFromAdvanced(fields: AdvancedQueryFields): {
  queryString: string;
  searchField: SearchField;
  exactAuthor: boolean;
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
    const val = fields.author.trim().replace(/^"|"$/g, '');
    parts.push(val.includes(' ') || fields.exactAuthor ? `author:"${val}"` : `author:${val}`);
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
    exactAuthor: Boolean(fields.exactAuthor && fields.author.trim()),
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
  authorOptions?: AuthorMatchOptions,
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

  const allArticleAuthors = [...article.authors, ...article.students];

  for (const authorTerm of parsed.authorTerms) {
    if (authorOptions?.exact) {
      if (!matchesAuthorName(allArticleAuthors, authorTerm, authorOptions)) return null;
    } else if (!authorsLower.includes(authorTerm)) {
      return null;
    }
  }

  for (const titleTerm of parsed.titleTerms) {
    if (!titleLower.includes(titleTerm)) return null;
  }

  for (const sourceTerm of parsed.sourceTerms) {
    if (!journalLower.includes(sourceTerm)) return null;
  }

  if (searchField === 'author' && authorOptions?.exact && parsed.cleanFreeText) {
    if (!matchesAuthorName(allArticleAuthors, parsed.raw, authorOptions)) return null;
  } else {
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
