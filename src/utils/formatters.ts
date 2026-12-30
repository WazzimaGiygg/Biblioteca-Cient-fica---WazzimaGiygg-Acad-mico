import DOMPurify from 'dompurify';
import type { Article, Locale } from '../types/academico';
import { formatExternalUrl } from './linkUtils';
import {
  WIKIMEDIA_RESTRICTED_MESSAGE,
  isWikimediaRestrictionActive,
  isWikimediaUrl,
} from './contentProtection';

export function safeToDate(dateValue: unknown): Date | null {
  if (!dateValue) return null;
  if (dateValue instanceof Date && !Number.isNaN(dateValue.getTime())) {
    return dateValue;
  }
  if (
    typeof dateValue === 'object' &&
    dateValue !== null &&
    'toDate' in dateValue &&
    typeof (dateValue as { toDate: () => Date }).toDate === 'function'
  ) {
    const converted = (dateValue as { toDate: () => Date }).toDate();
    return Number.isNaN(converted.getTime()) ? null : converted;
  }
  if (
    typeof dateValue === 'object' &&
    dateValue !== null &&
    'seconds' in dateValue &&
    typeof (dateValue as { seconds: number }).seconds === 'number'
  ) {
    const converted = new Date((dateValue as { seconds: number }).seconds * 1000);
    return Number.isNaN(converted.getTime()) ? null : converted;
  }
  if (typeof dateValue === 'string' || typeof dateValue === 'number') {
    const converted = new Date(dateValue);
    return Number.isNaN(converted.getTime()) ? null : converted;
  }
  return null;
}

export function formatDate(date: unknown, locale: Locale = 'pt-BR'): string {
  if (!date) return locale === 'en-US' ? 'Unknown date' : locale === 'es-ES' ? 'Fecha desconocida' : 'Data desconhecida';
  const validDate = safeToDate(date);
  if (!validDate) return locale === 'en-US' ? 'Invalid date' : locale === 'es-ES' ? 'Fecha inválida' : 'Data inválida';
  return validDate.toLocaleDateString(locale);
}

export function getSafeYear(date: unknown): number {
  const validDate = safeToDate(date);
  if (!validDate) return new Date().getFullYear();
  return validDate.getFullYear();
}

export function getTimeAgo(date: unknown, locale: Locale = 'pt-BR'): string {
  const validDate = safeToDate(date);
  if (!validDate) return '';
  const seconds = Math.floor((Date.now() - validDate.getTime()) / 1000);
  if (seconds < 60) {
    return locale === 'en-US' ? 'now' : 'agora';
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

export function getInitials(name?: string | null): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}

export function stripHtml(html: string): string {
  if (!html) return '';
  const clean = DOMPurify.sanitize(html, { ALLOWED_TAGS: [] });
  return clean.replace(/\s+/g, ' ').trim();
}

export function sanitizeHtml(html: string): string {
  if (!html) return '';
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ['target', 'rel'],
  });
  if (typeof DOMParser === 'undefined') return clean;
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(clean, 'text/html');
    const anchors = doc.body.querySelectorAll('a[href]');
    anchors.forEach((a) => {
      const href = a.getAttribute('href');
      if (href && /^https?:\/\//i.test(href.trim())) {
        if (isWikimediaRestrictionActive() && isWikimediaUrl(href)) {
          a.removeAttribute('href');
          a.removeAttribute('target');
          a.setAttribute('aria-disabled', 'true');
          a.setAttribute('data-wikimedia-restricted', 'true');
          a.setAttribute('title', WIKIMEDIA_RESTRICTED_MESSAGE);
          a.classList.add('line-through', 'opacity-60', 'cursor-not-allowed');
          return;
        }
        a.setAttribute('href', formatExternalUrl(href));
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      }
    });
    return doc.body.innerHTML;
  } catch {
    return clean;
  }
}

export function getLanguageLabel(lang: string): string {
  if (lang === 'pt-BR') return 'Português';
  if (lang === 'en-US') return 'English';
  if (lang === 'es-ES') return 'Español';
  return lang || 'Português';
}

const TYPE_LABELS: Record<Locale, Record<string, string>> = {
  'pt-BR': {
    cientifico: 'Artigo Científico',
    revisao: 'Revisão Bibliográfica',
    noticia: 'Notícia',
    editorial: 'Editorial',
    opiniao: 'Opinião',
    entrevista: 'Entrevista',
    tutorial: 'Tutorial',
    monografia: 'Monografia',
    dissertacao: 'Dissertação',
    tese: 'Tese',
  },
  'en-US': {
    cientifico: 'Scientific Article',
    revisao: 'Literature Review',
    noticia: 'News',
    editorial: 'Editorial',
    opiniao: 'Opinion',
    entrevista: 'Interview',
    tutorial: 'Tutorial',
    monografia: 'Monograph',
    dissertacao: 'Dissertation',
    tese: 'Thesis',
  },
  'es-ES': {
    cientifico: 'Artículo Científico',
    revisao: 'Revisión Bibliográfica',
    noticia: 'Noticia',
    editorial: 'Editorial',
    opiniao: 'Opinión',
    entrevista: 'Entrevista',
    tutorial: 'Tutorial',
    monografia: 'Monografía',
    dissertacao: 'Disertación',
    tese: 'Tesis',
  },
};

export function getTypeLabel(type: string, locale: Locale = 'pt-BR'): string {
  return TYPE_LABELS[locale]?.[type] || TYPE_LABELS['pt-BR'][type] || type;
}

export function generateUID(title: string): string {
  const cleanTitle = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 40);
  const randomStr = Math.random().toString(36).substring(2, 8);
  const timestamp = Date.now().toString(36);
  return `${cleanTitle || 'artigo'}-${timestamp}-${randomStr}`;
}

export function extractPopularKeywords(articles: Article[], limitCount = 10): [string, number][] {
  const stopWords = new Set(['artigo', 'estudo', 'pesquisa', 'análise', 'sobre', 'entre', 'desde', 'para', 'article', 'study']);
  const keywordMap = new Map<string, number>();

  for (const article of articles) {
    const titleWords = article.title.toLowerCase().split(/\s+/);
    for (const raw of titleWords) {
      const word = raw.replace(/[^\p{L}\p{N}-]/gu, '');
      if (word.length > 4 && !stopWords.has(word)) {
        keywordMap.set(word, (keywordMap.get(word) || 0) + 1);
      }
    }
    if (article.description) {
      const descWords = article.description.toLowerCase().split(/\s+/);
      for (const raw of descWords) {
        const word = raw.replace(/[^\p{L}\p{N}-]/gu, '');
        if (word.length > 4 && !stopWords.has(word)) {
          keywordMap.set(word, (keywordMap.get(word) || 0) + 1);
        }
      }
    }
  }

  return Array.from(keywordMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limitCount);
}

export function extractArticleKeywords(text: string): string[] {
  if (!text) return [];
  const stopWords = new Set([
    'de', 'a', 'o', 'que', 'e', 'do', 'da', 'em', 'um', 'para', 'com', 'não',
    'uma', 'os', 'as', 'se', 'na', 'por', 'mais', 'como', 'mas', 'ao', 'ele',
    'das', 'dos', 'era', 'são', 'sua', 'the', 'and', 'for', 'with', 'from',
  ]);
  const words = text.toLowerCase().split(/\s+/);
  const filtered = words
    .map((w) => w.replace(/[^\p{L}\p{N}-]/gu, ''))
    .filter((w) => w.length > 5 && !stopWords.has(w));
  return Array.from(new Set(filtered)).slice(0, 10);
}

export interface ArticleCitations {
  abnt: string;
  apa: string;
  vancouver: string;
  mla: string;
  chicago: string;
  ieee: string;
  harvard: string;
  bibtex: string;
  ris: string;
  latex: string;
}

function escapeLatex(raw: string): string {
  return raw
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

function formatLatexPages(pages?: string): string {
  if (!pages) return '';
  return escapeLatex(pages.trim().replace(/\s*-\s*/g, '--'));
}

const ABNT_MONTHS = [
  'jan.', 'fev.', 'mar.', 'abr.', 'maio', 'jun.',
  'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.',
];

function splitAuthorName(raw: string): { firstNames: string[]; lastName: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.includes(',')) {
    const [last, rest] = trimmed.split(',').map((s) => s.trim());
    if (last && rest) {
      return { firstNames: rest.split(/\s+/).filter(Boolean), lastName: last };
    }
  }

  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return { firstNames: [], lastName: parts[0] };
  }
  const lastName = parts[parts.length - 1];
  const firstNames = parts.slice(0, -1);
  return { firstNames, lastName };
}

function formatAbntAuthors(authorsList: string[]): string {
  if (authorsList.length === 0) return 'AUTOR DESCONHECIDO';
  const formatted = authorsList.slice(0, 3).map((author) => {
    const parsed = splitAuthorName(author);
    if (!parsed) return author.toUpperCase();
    if (parsed.firstNames.length === 0) return parsed.lastName.toUpperCase();
    return `${parsed.lastName.toUpperCase()}, ${parsed.firstNames.join(' ')}`;
  });
  return authorsList.length > 3 ? `${formatted[0]} et al.` : formatted.join('; ');
}

function formatApaAuthors(authorsList: string[]): string {
  if (authorsList.length === 0) return 'Autor desconhecido';
  const formatted = authorsList.map((author) => {
    const parsed = splitAuthorName(author);
    if (!parsed) return author;
    if (parsed.firstNames.length === 0) return parsed.lastName;
    const initials = parsed.firstNames.map((n) => `${n[0].toUpperCase()}.`).join(' ');
    return `${parsed.lastName}, ${initials}`;
  });
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`;
  return `${formatted.slice(0, -1).join(', ')}, & ${formatted[formatted.length - 1]}`;
}

function formatVancouverAuthors(authorsList: string[]): string {
  if (authorsList.length === 0) return 'Autor desconhecido';
  const formatted = authorsList.slice(0, 6).map((author) => {
    const parsed = splitAuthorName(author);
    if (!parsed) return author;
    if (parsed.firstNames.length === 0) return parsed.lastName;
    const initials = parsed.firstNames.map((n) => n[0].toUpperCase()).join('');
    return `${parsed.lastName} ${initials}`;
  });
  return authorsList.length > 6
    ? `${formatted.join(', ')}, et al.`
    : formatted.join(', ');
}

function formatMlaChicagoAuthors(authorsList: string[]): string {
  if (authorsList.length === 0) return 'Autor desconhecido';
  const first = splitAuthorName(authorsList[0]);
  const firstFormatted = first
    ? first.firstNames.length > 0
      ? `${first.lastName}, ${first.firstNames.join(' ')}`
      : first.lastName
    : authorsList[0];

  if (authorsList.length === 1) return firstFormatted;
  if (authorsList.length === 2) return `${firstFormatted}, e ${authorsList[1]}`;
  return `${firstFormatted}, et al.`;
}

function formatIeeeAuthors(authorsList: string[]): string {
  if (authorsList.length === 0) return 'Autor desconhecido';
  const formatted = authorsList.map((author) => {
    const parsed = splitAuthorName(author);
    if (!parsed) return author;
    if (parsed.firstNames.length === 0) return parsed.lastName;
    const initials = parsed.firstNames.map((n) => `${n[0].toUpperCase()}.`).join(' ');
    return `${initials} ${parsed.lastName}`;
  });
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]} and ${formatted[1]}`;
  return `${formatted.slice(0, -1).join(', ')}, and ${formatted[formatted.length - 1]}`;
}

function formatHarvardAuthors(authorsList: string[]): string {
  if (authorsList.length === 0) return 'Autor desconhecido';
  const formatted = authorsList.map((author) => {
    const parsed = splitAuthorName(author);
    if (!parsed) return author;
    if (parsed.firstNames.length === 0) return parsed.lastName;
    const initials = parsed.firstNames.map((n) => `${n[0].toUpperCase()}.`).join('');
    return `${parsed.lastName}, ${initials}`;
  });
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]} e ${formatted[1]}`;
  return `${formatted[0]} et al.`;
}

export function buildCitations(article: Article, origin: string): ArticleCitations {
  const pubDate = safeToDate(article.lastModified || article.createdAt || article.timestamp) || new Date();
  const year = pubDate.getFullYear();
  const now = new Date();
  const abntAccessDate = `${now.getDate()} ${ABNT_MONTHS[now.getMonth()]} ${now.getFullYear()}`;
  const fullDateEn = pubDate.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const accessDateEn = now.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const accessDatePt = now.toLocaleDateString('pt-BR');

  const rawAuthors = article.authors.map((a) => a.trim()).filter(Boolean);
  const articleUrl = article.doi
    ? `https://doi.org/${article.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')}`
    : article.isExternal && article.originalUrl
      ? article.originalUrl
      : `${origin}/?uid=${encodeURIComponent(article.uid || article.id)}`;

  const journalName = article.journal?.trim() || 'WazzimaGiygg Acadêmico';
  const cleanDoi = article.doi ? article.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : '';
  const volIssue = [
    article.volume ? `v. ${article.volume}` : '',
    article.issue ? `n. ${article.issue}` : '',
    article.pages ? `p. ${article.pages}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  const venueSuffixAbnt = volIssue ? `${journalName}, ${volIssue}, ${year}` : `${journalName}, ${year}`;
  const doiSuffix = cleanDoi ? ` DOI: ${cleanDoi}.` : '';

  const abntGenerated = `${formatAbntAuthors(rawAuthors)}. ${article.title}. ${venueSuffixAbnt}.${doiSuffix} Disponível em: ${articleUrl}. Acesso em: ${abntAccessDate}.`;
  const abnt =
    article.citation && article.citation.trim().length > 0
      ? article.citation.trim()
      : abntGenerated;

  const apaVolumePart = article.volume
    ? `, ${article.volume}${article.issue ? `(${article.issue})` : ''}${article.pages ? `, ${article.pages}` : ''}`
    : '';
  const apa = `${formatApaAuthors(rawAuthors)} (${year}). ${article.title}. ${journalName}${apaVolumePart}. ${articleUrl}`;

  const vanVolPart = article.volume
    ? `;${article.volume}${article.issue ? `(${article.issue})` : ''}${article.pages ? `:${article.pages}` : ''}`
    : '';
  const vancouver = `${formatVancouverAuthors(rawAuthors)}. ${article.title}. ${journalName} [Internet]. ${year}${vanVolPart} [citado em ${abntAccessDate}]. Disponível em: ${articleUrl}`;

  const mlaParts = [
    journalName,
    article.volume ? `vol. ${article.volume}` : '',
    article.issue ? `no. ${article.issue}` : '',
    String(year),
    article.pages ? `pp. ${article.pages}` : '',
    articleUrl,
  ]
    .filter(Boolean)
    .join(', ');
  const mla = `${formatMlaChicagoAuthors(rawAuthors)}. "${article.title}." ${mlaParts}.`;

  const chicago = `${formatMlaChicagoAuthors(rawAuthors)}. "${article.title}." ${journalName}${article.volume ? ` ${article.volume}` : ''}${article.issue ? `, no. ${article.issue}` : ''} (${fullDateEn})${article.pages ? `: ${article.pages}` : ''}. ${articleUrl}.`;

  const ieee = `[1] ${formatIeeeAuthors(rawAuthors)}, "${article.title}," ${journalName}${article.volume ? `, vol. ${article.volume}` : ''}${article.issue ? `, no. ${article.issue}` : ''}${article.pages ? `, pp. ${article.pages}` : ''}, ${year}.${cleanDoi ? ` doi: ${cleanDoi}.` : ''} [Online]. Available: ${articleUrl}`;

  const harvard = `${formatHarvardAuthors(rawAuthors)} (${year}) '${article.title}', ${journalName}${apaVolumePart}. Disponível em: ${articleUrl} (Acesso em: ${accessDatePt}).`;

  const firstSurname =
    (rawAuthors[0] ? splitAuthorName(rawAuthors[0])?.lastName : 'wzzm')
      ?.toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '') || 'wzzm';
  const citeKey = `${firstSurname}${year}`;
  const bibAuthors = rawAuthors.length > 0 ? rawAuthors.join(' and ') : 'Autor desconhecido';
  const bibtex = [
    `@article{${citeKey},`,
    `  author  = {${bibAuthors}},`,
    `  title   = {${article.title}},`,
    `  journal = {${journalName}},`,
    `  year    = {${year}},`,
    article.volume ? `  volume  = {${article.volume}},` : null,
    article.issue ? `  number  = {${article.issue}},` : null,
    article.pages ? `  pages   = {${article.pages}},` : null,
    cleanDoi ? `  doi     = {${cleanDoi}},` : null,
    `  url     = {${articleUrl}},`,
    `  urldate = {${now.toISOString().slice(0, 10)}},`,
    `  note    = {Acessado em ${accessDateEn}}`,
    `}`,
  ]
    .filter(Boolean)
    .join('\n');

  const risAuthors = (rawAuthors.length > 0 ? rawAuthors : ['Autor desconhecido'])
    .map((a) => `AU  - ${a}`)
    .join('\n');
  const risPages = article.pages?.split('-');
  const ris = [
    cleanDoi || article.journal ? 'TY  - JOUR' : 'TY  - ELEC',
    risAuthors,
    `TI  - ${article.title}`,
    `T2  - ${journalName}`,
    `PY  - ${year}`,
    article.volume ? `VL  - ${article.volume}` : null,
    article.issue ? `IS  - ${article.issue}` : null,
    risPages?.[0] ? `SP  - ${risPages[0].trim()}` : null,
    risPages?.[1] ? `EP  - ${risPages[1].trim()}` : null,
    cleanDoi ? `DO  - ${cleanDoi}` : null,
    `DA  - ${pubDate.toISOString().slice(0, 10).replace(/-/g, '/')}`,
    `UR  - ${articleUrl}`,
    `Y2  - ${now.toISOString().slice(0, 10).replace(/-/g, '/')}`,
    article.description ? `AB  - ${article.description}` : null,
    'ER  - ',
  ]
    .filter(Boolean)
    .join('\n');

  const latexAuthors = escapeLatex(formatAbntAuthors(rawAuthors));
  const latexTitle = escapeLatex(article.title);
  const latexJournal = escapeLatex(journalName);
  const latexMetaParts = [
    article.volume ? `v. ${escapeLatex(article.volume)}` : '',
    article.issue ? `n. ${escapeLatex(article.issue)}` : '',
    article.pages ? `p. ${formatLatexPages(article.pages)}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  const latexVenue = latexMetaParts
    ? `\\textit{${latexJournal}}, ${latexMetaParts}, ${year}`
    : `\\textit{${latexJournal}}, ${year}`;
  const latexDoi = cleanDoi ? ` DOI: \\texttt{${escapeLatex(cleanDoi)}}.` : '';
  const latexSafeUrl = articleUrl.replace(/([%#])/g, '\\$1');
  const latex = [
    `% Uso no texto: \\cite{${citeKey}} (pacote url ou hyperref recomendado)`,
    `\\bibitem{${citeKey}}`,
    `${latexAuthors}. \\textbf{${latexTitle}}. ${latexVenue}.${latexDoi} Disponível em: \\url{${latexSafeUrl}}. Acesso em: ${abntAccessDate}.`,
  ].join('\n');

  return {
    abnt,
    apa,
    vancouver,
    mla,
    chicago,
    ieee,
    harvard,
    bibtex,
    ris,
    latex,
  };
}

export function downloadCitationFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function estimateReadingTime(htmlOrText: string): { words: number; minutes: number } {
  const plain = stripHtml(htmlOrText);
  if (!plain) return { words: 0, minutes: 1 };
  const words = plain.split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return { words, minutes };
}

export interface ArticleHeading {
  id: string;
  text: string;
  level: number;
}

export function extractHeadingsAndAnnotateHtml(safeHtml: string): {
  html: string;
  headings: ArticleHeading[];
} {
  if (!safeHtml || typeof DOMParser === 'undefined') {
    return { html: safeHtml, headings: [] };
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(safeHtml, 'text/html');
    const headingEls = Array.from(doc.body.querySelectorAll('h1, h2, h3'));
    const headings: ArticleHeading[] = [];
    const seen = new Set<string>();

    headingEls.forEach((el, index) => {
      const text = (el.textContent || '').trim();
      if (!text) return;
      const baseSlug = text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40);
      let id = baseSlug || `sec-${index + 1}`;
      let suffix = 2;
      while (seen.has(id)) {
        id = `${baseSlug || 'sec'}-${suffix}`;
        suffix += 1;
      }
      seen.add(id);
      el.setAttribute('id', id);
      headings.push({
        id,
        text,
        level: Number(el.tagName.replace('H', '')) || 2,
      });
    });

    return { html: doc.body.innerHTML, headings };
  } catch {
    return { html: safeHtml, headings: [] };
  }
}

export function findRelatedArticles(
  target: Article,
  pool: Article[],
  limitCount = 4,
): Article[] {
  const targetAuthors = new Set(target.authors.map((a) => a.trim().toLowerCase()).filter(Boolean));
  const targetKeywords = new Set([
    ...(target.keywords || []).map((k) => k.toLowerCase()),
    ...extractArticleKeywords(`${target.title} ${target.description}`),
  ]);

  const scored = pool
    .filter((candidate) => candidate.id !== target.id && candidate.status !== 'draft')
    .map((candidate) => {
      let score = 0;
      if (candidate.type === target.type) score += 2;
      if (candidate.language === target.language) score += 1;

      for (const author of candidate.authors) {
        if (targetAuthors.has(author.trim().toLowerCase())) {
          score += 5;
        }
      }

      const candKeywords = [
        ...(candidate.keywords || []).map((k) => k.toLowerCase()),
        ...extractArticleKeywords(`${candidate.title} ${candidate.description}`),
      ];
      for (const kw of candKeywords) {
        if (targetKeywords.has(kw)) {
          score += 3;
        }
      }

      return { article: candidate, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.article.views || 0) - (a.article.views || 0);
    });

  return scored.slice(0, limitCount).map((item) => item.article);
}

const SAVED_ARTICLES_KEY = 'academico_saved_articles';

export function getSavedArticleIds(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_ARTICLES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function setSavedArticleIds(ids: string[]): void {
  try {
    localStorage.setItem(SAVED_ARTICLES_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors
  }
}

export function buildBulkBibtex(articles: Article[], origin: string): string {
  return articles.map((a) => buildCitations(a, origin).bibtex).join('\n\n');
}

export function buildBulkRis(articles: Article[], origin: string): string {
  return articles.map((a) => buildCitations(a, origin).ris).join('\n\n');
}

export function buildBulkLatex(articles: Article[], origin: string): string {
  const usedKeys = new Map<string, number>();
  const entries = articles.map((a) => {
    const raw = buildCitations(a, origin).latex;
    const match = raw.match(/\\bibitem\{([^}]+)\}/);
    if (!match) return raw;
    const baseKey = match[1];
    const count = usedKeys.get(baseKey) || 0;
    usedKeys.set(baseKey, count + 1);
    if (count === 0) return raw;
    const uniqueKey = `${baseKey}_${count + 1}`;
    return raw
      .replace(`\\cite{${baseKey}}`, `\\cite{${uniqueKey}}`)
      .replace(`\\bibitem{${baseKey}}`, `\\bibitem{${uniqueKey}}`);
  });
  return [
    '% Bibliografia gerada pelo WazzimaGiygg Acadêmico (LaTeX)',
    '% Certifique-se de incluir \\usepackage{url} ou \\usepackage{hyperref} no preâmbulo',
    `\\begin{thebibliography}{${articles.length > 9 ? '99' : '9'}}`,
    '',
    entries.join('\n\n'),
    '',
    '\\end{thebibliography}',
  ].join('\n');
}


