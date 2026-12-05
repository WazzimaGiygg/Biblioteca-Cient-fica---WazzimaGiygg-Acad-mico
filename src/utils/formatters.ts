import DOMPurify from 'dompurify';
import type { Article, Locale } from '../types/academico';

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
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ['target', 'rel'],
  });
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
  const articleUrl = `${origin}/?uid=${encodeURIComponent(article.uid || article.id)}`;
  const journalName = 'WazzimaGiygg Acadêmico';

  const abntGenerated = `${formatAbntAuthors(rawAuthors)}. ${article.title}. ${journalName}, ${year}. Disponível em: ${articleUrl}. Acesso em: ${abntAccessDate}.`;
  const abnt =
    article.citation && article.citation.trim().length > 0
      ? article.citation.trim()
      : abntGenerated;

  const apa = `${formatApaAuthors(rawAuthors)} (${year}). ${article.title}. ${journalName}. ${articleUrl}`;

  const vancouver = `${formatVancouverAuthors(rawAuthors)}. ${article.title}. ${journalName} [Internet]. ${year} [citado em ${abntAccessDate}]. Disponível em: ${articleUrl}`;

  const mla = `${formatMlaChicagoAuthors(rawAuthors)}. "${article.title}." ${journalName}, ${year}, ${articleUrl}.`;

  const chicago = `${formatMlaChicagoAuthors(rawAuthors)}. "${article.title}." ${journalName}. Publicado em ${fullDateEn}. ${articleUrl}.`;

  const ieee = `[1] ${formatIeeeAuthors(rawAuthors)}, "${article.title}," ${journalName}, ${year}. [Online]. Available: ${articleUrl}`;

  const harvard = `${formatHarvardAuthors(rawAuthors)} (${year}) '${article.title}', ${journalName}. Disponível em: ${articleUrl} (Acesso em: ${accessDatePt}).`;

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
    `  url     = {${articleUrl}},`,
    `  urldate = {${now.toISOString().slice(0, 10)}},`,
    `  note    = {Acessado em ${accessDateEn}}`,
    `}`,
  ].join('\n');

  const risAuthors = (rawAuthors.length > 0 ? rawAuthors : ['Autor desconhecido'])
    .map((a) => `AU  - ${a}`)
    .join('\n');
  const ris = [
    'TY  - ELEC',
    risAuthors,
    `TI  - ${article.title}`,
    `T2  - ${journalName}`,
    `PY  - ${year}`,
    `DA  - ${pubDate.toISOString().slice(0, 10).replace(/-/g, '/')}`,
    `UR  - ${articleUrl}`,
    `Y2  - ${now.toISOString().slice(0, 10).replace(/-/g, '/')}`,
    article.description ? `AB  - ${article.description}` : null,
    'ER  - ',
  ]
    .filter(Boolean)
    .join('\n');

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


