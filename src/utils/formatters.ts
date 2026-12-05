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

export function buildCitations(article: Article, origin: string) {
  const year = getSafeYear(article.createdAt || article.lastModified);
  const authors = article.authors.length > 0 ? article.authors.join(', ') : 'Autor desconhecido';
  const articleUrl = `${origin}/?uid=${encodeURIComponent(article.uid)}`;
  const accessDate = new Date().toLocaleDateString('pt-BR');

  const abnt =
    article.citation && article.citation.trim().length > 0
      ? article.citation
      : `${authors}. ${article.title}. WZZM Academic. ${year}. Disponível em: ${articleUrl}. Acesso em: ${accessDate}.`;

  const apa = `${authors}. (${year}). ${article.title}. WZZM Academic. Disponível em: ${articleUrl}`;

  const vancouver = `${authors}. ${article.title}. WZZM Academic. ${year}; Disponível em: ${articleUrl}.`;

  return { abnt, apa, vancouver };
}
